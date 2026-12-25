#!/usr/bin/env python3
"""Tests de la veille de la statistique OFSP (kvstat.py : éditions illisibles, signature mémorisée après envoi seulement)
et des taux de libre passage annoncés pour plus tard (tauxlp.separer_annonces). Sans réseau : http_get, alert et le
dossier d'état sont remplacés.

  python3 infra/refresh/test_veilles.py
"""
from __future__ import annotations

import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as C  # noqa: E402
import kvstat as K  # noqa: E402
import tauxlp as L  # noqa: E402


def ligne(annee: int, etat: str = "vollständig", libelle: str = "Statistik der obligatorischen Krankenversicherung") -> str:
    return f"<li><a>{libelle} {annee} (Tabellen - XLSX (ZIP) - {etat}: 91 T.)</a> <span>3. Juli {annee + 1}</span></li>"


class Log:
    def __call__(self, *a):
        pass


class Editions(unittest.TestCase):
    def test_lues(self):
        page = ligne(2024) + ligne(2025, "unvollständig")
        ed = K.editions(page)
        self.assertEqual(sorted(ed), [2024, 2025])
        self.assertEqual(K.non_analysees(page, ed, 2024), [])

    def test_libelle_change_pour_la_seule_nouvelle_edition(self):
        page = ligne(2024) + "<li><a>Statistik der obligatorischen Krankenversicherung 2025 (Tabellen XLSX, 40 T.)</a></li>"
        ed = K.editions(page)
        self.assertEqual(sorted(ed), [2024])
        self.assertEqual(K.non_analysees(page, ed, 2024), [2025])

    def test_anciennes_mentions_ignorees(self):
        page = ligne(2024) + "<p>Statistik der obligatorischen Krankenversicherung 2010 (archives)</p>"
        self.assertEqual(K.non_analysees(page, K.editions(page), 2024), [])


class Signature(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.orig = (C.STATE, C.http_get, C.alert, C.DRY, K.EDITION_SITE, C.record_run)
        C.STATE = Path(self.tmp.name)
        C.DRY = False
        K.EDITION_SITE = 2024
        C.record_run = lambda *a, **k: None
        page = (ligne(2024) + ligne(2025, "unvollständig")).encode()
        C.http_get = lambda *a, **k: (200, page)
        self.a = SimpleNamespace(dry_run=False, simulate_change=False, simulate_parser_failure=False)

    def tearDown(self):
        C.STATE, C.http_get, C.alert, C.DRY, K.EDITION_SITE, C.record_run = self.orig
        self.tmp.cleanup()

    def test_echec_envoi_pas_de_signature(self):
        C.alert = lambda *a, **k: "erreur"
        K.run(Log(), self.a)
        self.assertIsNone(C.load_state(K.DS).get("derniere_alerte"))
        envois = []
        C.alert = lambda *a, **k: envois.append(1) or "envoye"
        K.run(Log(), self.a)
        self.assertEqual(len(envois), 1, "le passage suivant retente l'alerte")
        self.assertEqual(C.load_state(K.DS).get("derniere_alerte"), "2025:incomplete")

    def test_dedupe_memorise(self):
        C.alert = lambda *a, **k: "dedupe"
        K.run(Log(), self.a)
        self.assertEqual(C.load_state(K.DS).get("derniere_alerte"), "2025:incomplete")

    def test_edition_illisible_alerte(self):
        C.http_get = lambda *a, **k: (200, (ligne(2024) + "<li>Statistik der obligatorischen Krankenversicherung 2025 (neu)</li>").encode())
        alertes = []
        C.alert = lambda log, ds, kind, paragraphs, *a, **k: alertes.append(paragraphs[0]) or "envoye"
        self.assertEqual(K.run(Log(), self.a), 1)
        self.assertIn("2025", alertes[0])


class Annonces(unittest.TestCase):
    def test_taux_futur_non_applique(self):
        auj = dt.date(2026, 11, 25)
        ok = [{"id": "a", "taux": 0.5, "taux_valable_des": "2026-12-25"}, {"id": "b", "taux": 0.4, "taux_valable_des": "2026-11-25"}, {"id": "c", "taux": 0.3}]
        actuels, annonces = L.separer_annonces(ok, auj)
        self.assertEqual([r["id"] for r in actuels], ["b", "c"])
        self.assertEqual([r["id"] for r in annonces], ["a"])
        self.assertEqual([r["id"] for r in L.separer_annonces(ok, dt.date(2026, 12, 25))[1]], [], "appliqué à sa date d'effet")


class FraisConfirmes(unittest.TestCase):
    """frais3a.confirmer : une relecture identique avec tous les témoins avance les dates de lecture, jamais les frais."""

    def donnees(self):
        return {"verifie_le": "2026-11-23", "comptes": {"a": {"lu_le": "2026-11-23", "transfert_chf": 0}, "b": {"lu_le": "2026-12-02", "transfert_chf": 50}},
                "titres": [{"id": "t", "lu_le": "2026-11-23"}]}

    def test_compte_confirme(self):
        import frais3a as F
        d = self.donnees()
        self.assertTrue(F.confirmer(d, ["compte:a", "titres:t"], "2026-12-28"))
        self.assertEqual((d["comptes"]["a"]["lu_le"], d["titres"][0]["lu_le"]), ("2026-12-28", "2026-12-28"))
        self.assertEqual(d["comptes"]["b"]["lu_le"], "2026-12-02", "source non confirmée : date inchangée")
        self.assertEqual(d["verifie_le"], "2026-11-23", "tous les comptes ne sont pas confirmés")
        self.assertEqual(d["comptes"]["b"]["transfert_chf"], 50)

    def test_tous_confirmes(self):
        import frais3a as F
        d = self.donnees()
        self.assertTrue(F.confirmer(d, ["compte:a", "compte:b"], "2026-12-28"))
        self.assertEqual(d["verifie_le"], "2026-12-28")

    def test_empreinte_garde_les_montants(self):
        import frais3a as F
        self.assertNotEqual(F.empreinte("Transfert CHF 70.00"), F.empreinte("Transfert CHF 70.50"))
        self.assertEqual(F.empreinte("Etat au 12.03.2026 14:05, transfert 70.00"), F.empreinte("Etat au 01.04.2026 09:30, transfert 70.00"))

    def test_jamais_en_arriere(self):
        import frais3a as F
        d = self.donnees()
        self.assertFalse(F.confirmer(d, ["compte:b"], "2026-11-30"))
        self.assertEqual(d["comptes"]["b"]["lu_le"], "2026-12-02")

    def test_run_confirme_si_identique(self):
        """Deux passages : le premier mémorise l'empreinte, le second (page identique, témoins présents) date la lecture."""
        import frais3a as F
        tmp = tempfile.TemporaryDirectory()
        orig = (C.STATE, C.record_run, C.alert, C.publish, F.DATA, F.load_module, F.lire, C.now_zh)
        data = Path(tmp.name) / "frais.json"
        data.write_text(json.dumps({"verifie_le": "2026-11-23", "comptes": {"a": {"url": "https://x.ch/a", "temoins": ["Gratuite"], "lu_le": "2026-11-23"}}, "titres": []}))
        publies, controles = [], []
        try:
            C.STATE, F.DATA = Path(tmp.name), data
            C.record_run = lambda *a, **k: None
            C.alert = lambda *a, **k: "envoye"
            C.publish = lambda log, w, b, c: publies.append(w) or controles.append(c) or (True, "abc123")
            F.load_module = lambda: None
            F.lire = lambda T, url, t=(): "Tenue de compte Gratuite " + "x" * 2000
            C.now_zh = lambda: dt.datetime(2026, 12, 28, 6, 0)
            a = SimpleNamespace(dry_run=False, simulate_change=False, simulate_parser_failure=False)
            F.run(Log(), a)
            self.assertEqual(json.loads(data.read_text())["comptes"]["a"]["lu_le"], "2026-11-23", "premier passage : rien à comparer")
            F.run(Log(), a)
            d = json.loads(data.read_text())
            self.assertEqual((d["comptes"]["a"]["lu_le"], d["verifie_le"]), ("2026-12-28", "2026-12-28"))
            self.assertEqual(len(publies), 1)
            self.assertTrue(controles[0] and all(c["values"] for c in controles[0]), "vérification en ligne non vide")
            self.assertIn("28\\.12\\.2026", controles[0][0]["values"][0])
            F.lire = lambda T, url, t=(): "Tenue de compte Gratuite, transfert 5 CHF " + "x" * 2000
            C.now_zh = lambda: dt.datetime(2027, 1, 28, 6, 0)
            F.run(Log(), a)
            self.assertEqual(json.loads(data.read_text())["comptes"]["a"]["lu_le"], "2026-12-28", "page modifiée : date inchangée")
            C.now_zh = lambda: dt.datetime(2027, 2, 28, 6, 0)
            F.run(Log(), a)
            self.assertEqual(json.loads(data.read_text())["comptes"]["a"]["lu_le"], "2026-12-28", "page modifiée puis stable : jamais confirmée sans relevé manuel")
            d = json.loads(data.read_text()); d["comptes"]["a"].update(lu_le="2027-03-01", temoins=["5 CHF"]); data.write_text(json.dumps(d))
            C.now_zh = lambda: dt.datetime(2027, 3, 14, 6, 0)
            F.run(Log(), a)
            self.assertEqual(json.loads(data.read_text())["comptes"]["a"]["lu_le"], "2027-03-01", "lu_le avancé à la main sans revu_le : signalement maintenu")
            d = json.loads(data.read_text()); d["comptes"]["a"]["revu_le"] = "2027-01-28"; data.write_text(json.dumps(d))
            F.run(Log(), a)
            self.assertEqual(json.loads(data.read_text())["comptes"]["a"]["lu_le"], "2027-03-01", "revu_le du jour du signalement : maintenu (la page a pu changer après)")
            d = json.loads(data.read_text()); d["comptes"]["a"]["revu_le"] = "2027-03-01"; data.write_text(json.dumps(d))
            C.now_zh = lambda: dt.datetime(2027, 3, 28, 6, 0)
            F.run(Log(), a)
            self.assertEqual(json.loads(data.read_text())["comptes"]["a"]["lu_le"], "2027-03-28", "après relevé manuel : de nouveau confirmée")
            C.publish = lambda log, w, b, c: (False, "build en échec")
            C.now_zh = lambda: dt.datetime(2027, 4, 28, 6, 0)
            self.assertEqual(F.run(Log(), a), 1, "publication en échec : passage en échec")
        finally:
            C.STATE, C.record_run, C.alert, C.publish, F.DATA, F.load_module, F.lire, C.now_zh = orig
            tmp.cleanup()


class FraisLecture(unittest.TestCase):
    """frais3a.lire : un PDF est téléchargé et lu, jamais ouvert dans le navigateur sans tête."""

    def setUp(self):
        import frais3a as F
        self.F, self.T = F, F.load_module()
        self.saved = {k: getattr(self.T, k) for k in ("http_get", "render", "pdf_to_lines")}
        self.rendus = []
        self.T.render = lambda url, *a: self.rendus.append(url) or "<p>rendu Gratuite</p>"
        self.T.pdf_to_lines = lambda raw: ["Tenue de compte par mois Gratuite"]

    def tearDown(self):
        for k, v in self.saved.items():
            setattr(self.T, k, v)

    def test_pdf_lu_sans_navigateur(self):
        self.T.http_get = lambda url, *a: (b"%PDF-1.7 ...", url, "application/pdf")
        self.assertIn("Gratuite", self.F.lire(self.T, "https://x.ch/a/prix-fr.PDF", ["Gratuite"]))
        self.assertEqual(self.rendus, [])

    def test_pdf_refuse_pas_de_navigateur(self):
        def refus(url, *a):
            raise RuntimeError("HTTP 403")
        self.T.http_get = refus
        orig = self.T.subprocess.run
        self.T.subprocess.run = lambda *a, **k: SimpleNamespace(returncode=22, stdout=b"", stderr=b"403")
        try:
            with self.assertRaises(RuntimeError):
                self.F.lire(self.T, "https://x.ch/prix.pdf", ["Gratuite"])
        finally:
            self.T.subprocess.run = orig
        self.assertEqual(self.rendus, [])

    def test_pdf_attendu_page_html_recue(self):
        self.T.http_get = lambda url, *a: (b"<html><p>Access denied</p></html>", url, "text/html")
        with self.assertRaisesRegex(RuntimeError, "pas un PDF"):
            self.F.lire(self.T, "https://x.ch/prix.pdf", ["Gratuite"])

    def test_html_temoin_absent_navigateur_en_secours(self):
        self.T.http_get = lambda url, *a: (b"<p>page de controle</p>", url, "text/html")
        self.assertIn("Gratuite", self.F.lire(self.T, "https://x.ch/page", ["Gratuite"]))
        self.assertEqual(self.rendus, ["https://x.ch/page"])


if __name__ == "__main__":
    unittest.main(verbosity=1)
