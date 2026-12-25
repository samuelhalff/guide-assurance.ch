#!/usr/bin/env python3
"""Frais du 3e pilier (comptes 3a et solutions 3a en titres) : veille mensuelle, alerte seulement.

Les frais sont relevés à la main dans site/src/data/frais-3a.json, avec l'adresse de la page ou de la grille tarifaire
du fournisseur et des « témoins » (chiffres ou mots qui doivent rester sur la page). Aucun fournisseur ne publie ces
frais sous une forme lisible de façon fiable par un script (pages rédigées, PDF, modules JavaScript) : on ne les
réécrit donc jamais automatiquement. Chaque mois, le script relit chaque source (lecteur de data/scripts/taux_3a.py :
HTTP, PDF, navigateur sans tête en secours) et compare :
  1. l'empreinte SHA-256 du texte de la page (normalisé) à celle du passage précédent (state/frais3a.json) ;
  2. la présence de chaque témoin dans le texte.
Page modifiée, témoin disparu ou page illisible -> e-mail « données à vérifier ». Les frais ne sont jamais réécrits.
Seule écriture : une source relue identique au passage précédent (même empreinte) avec tous ses témoins, et jamais signalée
depuis sa dernière relecture manuelle, confirme les frais relevés ; une source signalée (page modifiée, témoin absent) ne
l'est plus que lorsqu'une personne a relu la page et inscrit la date de cette relecture dans « revu_le » (marqueur manuel,
jamais écrit par ce script) ; sa date de lecture (lu_le) passe au jour du passage, et la date commune verifie_le aussi quand tous les comptes
sont confirmés (confirmer). Le fichier est alors publié comme les autres relevés (tests, build, commit, déploiement).

  python3 infra/refresh/frais3a.py [--dry-run] [--simulate-change] [--simulate-parser-failure]
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as C  # noqa: E402
from taux3a import load_module  # noqa: E402

DS = "frais3a"
DATA = C.SITE / "src" / "data" / "frais-3a.json"
PAGE_MIN = 1500  # en dessous, une page qui n'a aucun témoin est tenue pour illisible (maintenance, blocage)


def sources(data: dict) -> list[dict]:
    out = [{"id": f"compte:{k}", "url": v["url"], "temoins": v.get("temoins") or []} for k, v in data["comptes"].items()]
    out += [{"id": f"titres:{t['id']}", "url": t["url"], "temoins": t.get("temoins") or []} for t in data["titres"]]
    return out


def manquants(temoins: list[str], texte: str) -> list[str]:
    return [w for w in temoins if w.lower() not in texte.lower()]


def lire(T, url: str, temoins: list[str] = ()) -> str:
    """Texte normalisé d'une page ou d'un PDF (mêmes fonctions que le relevé des taux 3a).

    PDF : téléchargé directement et lu avec PyMuPDF, jamais ouvert dans le navigateur sans tête (Chromium ne
    « charge » pas un PDF, il le télécharge : page.goto échoue). Page HTML : HTTP simple, navigateur sans tête en
    secours si HTTP est refusé ou si la page reçue est trop courte pour être la vraie (page de contrôle ou de
    blocage servie aux serveurs d'intégration continue). Une page complète à laquelle il manque un témoin n'est
    jamais remplacée par le rendu du navigateur : une version en cache pourrait masquer un vrai changement.
    """
    if T.is_pdf_url(url):
        raw, _ = T.get_pdf(url)
        return " ".join(T.pdf_to_lines(raw))
    try:
        raw, _, ctype = T.http_get(url)
    except RuntimeError:
        return " ".join(T.html_to_lines(T.render(url)))
    if raw.startswith(b"%PDF"):
        return " ".join(T.pdf_to_lines(raw))
    texte = " ".join(T.html_to_lines(T.decode(raw, ctype)))
    if manquants(temoins, texte) and len(texte) < PAGE_MIN:
        try:
            rendu = " ".join(T.html_to_lines(T.render(url)))
        except RuntimeError:
            return texte
        if len(manquants(temoins, rendu)) < len(manquants(temoins, texte)):
            return rendu
    return texte


def confirmer(data: dict, ids: list[str], jour: str) -> bool:
    """Frais confirmés par une relecture identique : lu_le de chaque source confirmée = jour (jamais en arrière) ;
    verifie_le = jour quand tous les comptes sont confirmés. Rend vrai si une date a changé. Les frais eux-mêmes
    ne sont jamais modifiés."""
    change = False
    for i in ids:
        genre, cle = i.split(":", 1)
        item = data["comptes"].get(cle) if genre == "compte" else next((t for t in data["titres"] if t["id"] == cle), None)
        if item is not None and str(item.get("lu_le", "")) < jour:
            item["lu_le"] = jour
            change = True
    comptes = {f"compte:{k}" for k in data["comptes"]}
    if comptes <= set(ids) and str(data.get("verifie_le", "")) < jour:
        data["verifie_le"] = jour
        change = True
    return change


def revu_le(data: dict, i: str) -> str:
    """Marqueur de relecture manuelle (« revu_le ») d'une source : seul à lever un signalement."""
    genre, cle = i.split(":", 1)
    item = data["comptes"].get(cle) if genre == "compte" else next((t for t in data["titres"] if t["id"] == cle), None)
    return str((item or {}).get("revu_le", ""))


def controles(jour: str) -> list[dict]:
    """Vérification en ligne après publication : la date de lecture écrite figure sur les pages des taux 3a (FR et EN)."""
    d = re.escape(".".join(reversed(jour.split("-"))))
    return [{"url": "/3e-pilier/taux-3a/", "out": "3e-pilier/taux-3a/index.html", "values": [d]},
            {"url": "/en/pillar-3a/interest-rates/", "out": "en/pillar-3a/interest-rates/index.html", "values": [d]}]


def dater(log: C.Log, a, data: dict, ids: list[str]) -> tuple[str, bool]:
    """Écrit et publie les dates des frais confirmés. Rend (phrase pour l'e-mail, publication réussie) ; phrase vide si
    rien n'a été écrit."""
    if not ids or a.simulate_change or a.simulate_parser_failure:
        return "", True
    jour = C.now_zh().date().isoformat()
    if not confirmer(data, ids, jour):
        return "", True
    if a.dry_run:
        log(f"[dry-run] {len(ids)} sources confirmées : dates de lecture au {jour} non écrites")
        return "", True
    backup = C.Backup([DATA])
    DATA.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    published, why = C.publish(log, [DATA], backup, controles(jour))
    log(f"dates de lecture des frais confirmés ({len(ids)} sources) : {why}")
    return f"Frais confirmés par relecture ({len(ids)} sources) : dates de lecture au {jour}, {'publiées' if published else 'non publiées'} ({why}).", published


def empreinte(texte: str) -> str:
    # Chiffres de date et d'heure retirés : un horodatage dans la page ne doit pas déclencher d'alerte.
    # Seuls les dates complètes (12.03.2026) et les heures (14:05) sont retirées : un montant (70.00, 70.50) reste.
    t = re.sub(r"\b\d{1,2}[./]\d{1,2}[./]\d{2,4}\b|\b\d{1,2}:\d{2}(:\d{2})?\b", "", texte.lower())
    return hashlib.sha256(re.sub(r"\s+", " ", t).strip().encode()).hexdigest()


def run(log: C.Log, a) -> int:
    T = load_module()
    data = json.loads(DATA.read_text())
    etat = C.load_state(DS)
    avant = (etat.get("empreintes") or {})
    # Sources signalées (page modifiée ou témoin absent) : jamais confirmées automatiquement tant que le relevé manuel
    # (« revu_le » du fichier, écrit à la main) n'est pas postérieur au jour du signalement. lu_le, que ce script avance,
    # ne lève jamais un signalement.
    a_verifier = {i: d for i, d in (etat.get("a_verifier") or {}).items() if revu_le(data, i) <= d}
    apres: dict[str, str] = {}
    changees, temoins, illisibles, confirmes = [], [], [], []
    for s in sources(data):
        url = s["url"]
        try:
            texte = lire(T, url, s["temoins"])
        except Exception as e:  # noqa: BLE001
            illisibles.append(f"{s['id']} ({url}) : {e}")
            continue
        if a.simulate_parser_failure and s is sources(data)[0]:
            texte = ""
            log("[simulation] première source illisible")
        if len(texte) < 200:
            illisibles.append(f"{s['id']} ({url}) : texte vide ou presque")
            continue
        absents = manquants(s["temoins"], texte)
        if absents and len(absents) == len(s["temoins"]) and len(texte) < PAGE_MIN:
            # Aucun témoin et page très courte : maintenance, blocage ou erreur, pas une modification des frais.
            illisibles.append(f"{s['id']} ({url}) : page de {len(texte)} caractères sans aucun témoin "
                              f"(maintenance ou blocage ?) : « {texte[:150]} »")
            log(f"  {s['id']} : page courte sans témoin ({len(texte)} car.)")
            continue
        h = empreinte(texte)
        if a.simulate_change and not changees:
            h = "0" * 64
            log(f"[simulation] page de {s['id']} modifiée")
        apres[url] = h
        if url in avant and avant[url] != h:
            changees.append(f"{s['id']} : <a href='{url}'>{url}</a>")
        if (url in avant and avant[url] != h) or absents:
            a_verifier.setdefault(s["id"], C.now_zh().date().isoformat())
        elif url in avant and s["id"] not in a_verifier:
            confirmes.append(s["id"])
        if absents:
            temoins.append(f"{s['id']} : « {' », « '.join(absents)} » introuvable sur <a href='{url}'>la page</a>"
                           f" (début du texte lu : « {texte[:120]} »)")
        log(f"  {s['id']} : {'nouvelle' if url not in avant else ('modifiée' if avant[url] != h else 'identique')}"
            + (f", témoins absents : {absents}" if absents else ""))

    # Les empreintes des pages lues sont gardées ; celles des pages illisibles restent celles du passage précédent.
    C.save_state(DS, empreintes={**avant, **apres}, a_verifier=a_verifier)
    n = len(sources(data))
    datees, publiees = dater(log, a, data, confirmes) if len(illisibles) <= n / 2 else ("", True)
    if len(illisibles) > n / 2:
        C.record_run(DS, "echec", f"{len(illisibles)} sources sur {n} illisibles", success=False)
        C.alert(log, DS, "données à vérifier", [f"Veille des frais 3a : {len(illisibles)} sources sur {n} illisibles.", "<br>".join(illisibles)], a.dry_run)
        return 1
    if changees or temoins or illisibles:
        p = [f"Veille des frais 3a (relevé manuel du {'.'.join(reversed(data['verifie_le'].split('-')))}, site/src/data/frais-3a.json)."]
        if temoins:
            p.append("Chiffres témoins absents, frais probablement modifiés :<br>" + "<br>".join(temoins))
        if changees:
            p.append("Pages modifiées depuis le dernier passage (à relire) :<br>" + "<br>".join(changees))
        if illisibles:
            p.append("Pages illisibles ce mois :<br>" + "<br>".join(illisibles))
        p.append("Aucun frais n'a été modifié sur le site : les frais passent par une mise à jour vérifiée du fichier de données.")
        if datees:
            p.append(datees)
        C.record_run(DS, "alerte", f"{len(temoins)} témoins absents, {len(changees)} pages modifiées, {len(illisibles)} illisibles", success=True)
        C.alert(log, DS, "données à vérifier", p, a.dry_run, dedupe_days=30)
        return 1
    if datees:
        C.record_run(DS, "publie" if publiees else "ecrit_non_publie", f"{n} sources identiques, témoins présents ; {datees}", success=True, published=publiees)
        if not publiees:
            C.alert(log, DS, "données à vérifier", ["Veille des frais 3a :", datees], False)
        return 0 if publiees else 1
    if (rc := C.retenter_publication_fin(log, DS, a.dry_run, "Dates de lecture des frais 3a")) is not None:
        return rc
    C.record_run(DS, "ok", f"{n} sources identiques, témoins présents", success=True)
    return 0


if __name__ == "__main__":
    sys.exit(C.run_main(DS, run, C.base_args(__doc__).parse_args()))
