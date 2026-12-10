#!/usr/bin/env python3
"""Actualités : brouillons d'articles rédigés par un LLM, publiés seulement avec l'accord de Sam.

Chaque passage (cron quotidien, 07:30 Zurich) :
  1. relève les accords donnés dans l'admin des demandes (lien signé envoyé par e-mail) et publie les
     articles approuvés dont le texte n'a pas changé depuis l'e-mail ;
  2. cherche un déclencheur : nouvelles primes OFSP, variation des taux 3a au-delà du seuil, nouvelle
     décision de politique monétaire de la BNS (flux RSS officiel), rendez-vous mensuel, recherche Google sans page
     adaptée (data/seo-sujets.json, alimenté par le SEO mensuel scripts/seo/seo_mensuel.py ; une par semaine au plus) ;
  3. pour un déclencheur au plus par passage : rassemble les données du site et les pages officielles,
     fait rédiger FR + EN par le LLM, vérifie (site/scripts/verifier-actualite.mts : mots interdits, chiffres
     présents dans les sources, sources, longueur, typographie), jette le brouillon s'il échoue (alerte) ;
  4. sinon l'enregistre en status: draft, construit et déploie (pages d'aperçu non indexées seulement) et
     envoie à Sam l'aperçu, les sources et le lien d'accord.

En local, rien n'est publié sans accord. Accord manuel (Sam le dit en session) : actualites.py --approve <slug-fr>.

GitHub Actions (.github/workflows/actualites.yml), entièrement automatique (décision de Sam du 23.11.2026) :
un article qui passe tous les contrôles automatiques est écrit en status: published, testé, construit, committé sur
main et déployé (sitemap, flux et IndexNow suivent avec le déploiement). Un article qui échoue est jeté et une
alerte part. Ni pull request ni accord à donner.
Seuls les déclencheurs adossés à un chiffre officiel publient d'eux-mêmes (SUJETS_AUTO : primes, taux 3a, BNS). Le rendez-vous
mensuel et les sujets SEO ne partent plus (revue du 24.11.2026) : le vérificateur contrôle les chiffres, pas le raisonnement
juridique d'un sujet libre. Ils restent disponibles en essai avec --only (--only mensuel --mois 12 : thème et sources d'un
autre mois, par exemple le versement 3a de fin d'année préparé en novembre).
Clé du LLM : la même que l'assistant des demandes (secrets AZURE_OPENAI_*), ou ANTHROPIC_API_KEY.
Absente : alerte « clé manquante », passage en échec.
"""
from __future__ import annotations

import base64
import datetime as dt
import hashlib
import hmac
import html
import json
import os
import re
import subprocess
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as C  # noqa: E402

DS = "actualites"
CONTENT = {"fr": C.SITE / "content" / "fr" / "actualites", "en": C.SITE / "content" / "en" / "actualites"}
BASE = {"fr": "/actualites/", "en": "/en/news/"}
APERCU = {"fr": "/apercu/", "en": "/en/preview/"}
APERCU_OUT = {"fr": "apercu", "en": "en/preview"}
ENV_FILE = C.HERE / ".env.actualites"
SNB_RSS = "https://www.snb.ch/public/rss/fr/mopo"
SEUIL_3A = 0.05  # point de pourcentage : variation d'un taux de base qui déclenche un article
VALIDITE_JOURS = 14  # durée de validité du lien d'accord
MODELE_ANTHROPIC = "claude-opus-5-5"

# Pages officielles relues pour chaque sujet (le LLM ne voit que ces textes et les données du site).
SOURCES = {
    "primes": [
        "https://www.bag.admin.ch/fr/newnsb/BfuGvedj0OOX",
        "https://www.bag.admin.ch/fr/assurance-maladie-comparaison-des-primes",
        "https://www.priminfo.admin.ch/fr/zahlen-und-fakten/praemiengenehmigung",
    ],
    # Fedlex (OPP 3) ne rend qu'un message « activez JavaScript » : la page n'apportait rien au dossier et ne pouvait
    # pas compter comme source lue. Pages officielles lisibles à la place (OFAS, État de Genève, décisions de la BNS).
    "taux3a": [
        "https://www.bsv.admin.ch/fr/le-troisieme-pilier",
        "https://www.ge.ch/taux-donnees-fiscales/deduction-cotisations-au-3e-pilier",
        "https://www.snb.ch/fr/the-snb/mandates-goals/monetary-policy/decisions",
    ],
    # Le communiqué de la décision (lien du flux RSS) est ajouté au moment du déclenchement. Seul, il ne fait qu'une
    # source officielle et le contrôle en exige 2 : la page des décisions de la BNS et celle de l'OFAS sur le 3e pilier
    # (lisibles sans JavaScript, contrairement à Fedlex) complètent le dossier.
    "bns": [
        "https://www.snb.ch/fr/the-snb/mandates-goals/monetary-policy/decisions",
        "https://www.bsv.admin.ch/fr/le-troisieme-pilier",
    ],
    # Fedlex (LAMal) ne rend qu'un message « activez JavaScript » : pages de l'OFSP et de Priminfo à la place, lisibles
    # sans JavaScript ; SOURCES_MENSUEL_MOIS ajoute la page propre au thème du mois.
    "mensuel": [
        "https://www.bag.admin.ch/fr/assurance-maladie-lessentiel-en-bref",
        "https://www.priminfo.admin.ch/fr/versicherungen/grundversicherung",
        "https://www.priminfo.admin.ch/fr/versicherungen/infos",
    ],
    "seo": [],  # les sources des pages du site les plus proches de la requête sont ajoutées (dossier())
}
# Rendez-vous mensuel consacré au 3a (janvier, août, décembre) : pages officielles lisibles sans JavaScript qui portent
# les montants maximaux (OFAS, État de Genève), la règle « versements effectués dans l'année » (État de Genève) et les
# rachats 3a (FAQ de l'OFAS). Données : taux 3a du site, économie d'impôt par commune (faits_derives).
MOIS_3A = {1, 8, 12}
MOIS_3A_SEUL = {8, 12}  # janvier mêle 3a et assurance de base : il garde aussi le dossier mensuel ordinaire
SOURCES_MENSUEL_3A = [
    "https://www.bsv.admin.ch/fr/le-troisieme-pilier",
    "https://www.ge.ch/taux-donnees-fiscales/deduction-cotisations-au-3e-pilier",
    "https://faq.bsv.admin.ch/fr/prevoyance-professionnelle-et-3e-pilier/rachats-dans-le-pilier-3a/quel-est-le-montant-maximal-dun",
    "https://faq.bsv.admin.ch/fr/3e-pilier/rachats-dans-le-pilier-3a/quelle-est-lecheance-pour-effectuer-un-rachat",
]
SOURCES_MENSUEL_MOIS = {  # page officielle propre au thème du mois (MENSUEL), en plus des pages du dossier mensuel
    3: ["https://www.priminfo.admin.ch/fr/versicherungen/verbilligung"],
    4: ["https://www.bag.admin.ch/fr/assurance-maladie-assurances-impliquant-un-choix-limite-des-fournisseurs-de-prestations"],
    5: ["https://www.bag.admin.ch/fr/assurance-maladie-assures-domicilies-en-suisse"],
    6: ["https://www.bag.admin.ch/fr/assurance-maladie-assurances-complementaires",
        "https://www.priminfo.admin.ch/fr/versicherungen/zusatzversicherungen"],
    7: ["https://www.bag.admin.ch/fr/assurance-maladie-comparaison-des-primes"],
    9: ["https://www.bag.admin.ch/fr/assurance-maladie-comparaison-des-primes"],
    10: ["https://www.priminfo.admin.ch/fr/sparen/grundversicherung"],
    11: ["https://www.priminfo.admin.ch/fr/sparen/grundversicherung"],
}
DONNEES_MENSUEL_3A = ["site/src/data/taux-3a.json", "site/src/data/taux-3a-historique.json"]
COMMUNES_3A = C.ROOT / "data" / "csv" / "economie-impot-3a-communes-2026.csv"
DONNEES = {
    "primes": ["site/src/data/barometre.json", "site/src/data/primes-2027-resume.json"],
    "taux3a": ["site/src/data/taux-3a.json", "site/src/data/taux-3a-historique.json"],
    "bns": ["site/src/data/taux-3a.json", "site/src/data/taux-3a-historique.json"],
    "mensuel": ["site/src/data/barometre.json", "site/src/data/taux-3a.json"],
    "seo": [],
}
SEO_SUJETS = C.ROOT / "data" / "seo-sujets.json"  # écrit par scripts/seo/seo_mensuel.py (SEO mensuel)
SEO_INTERVALLE_JOURS = 7  # un article tiré des recherches Google par semaine au plus
MENSUEL = {  # sujet du rendez-vous mensuel, selon le mois
    1: "les nouveautés de l'assurance de base au 1er janvier et le versement 3a de la nouvelle année",
    2: "la franchise : comment elle se combine avec la quote-part sur une année",
    3: "les réductions de primes cantonales en Suisse romande : à qui elles s'adressent",
    4: "les modèles alternatifs (médecin de famille, télémédecine, réseau) et leurs règles",
    5: "l'assurance accident : quand elle est couverte par l'employeur (LAA) et quand l'inclure dans la LAMal",
    6: "les complémentaires et les questions de santé : ce que prévoit la loi sur le contrat d'assurance",
    7: "le calendrier des primes : dépôt des assureurs fin juillet, approbation OFSP, annonce fin septembre",
    8: "le 3e pilier : plafonds de l'année et rachat des années manquantes",
    9: "les primes de l'année suivante : ce que l'annonce de l'OFSP change pour un ménage",
    10: "changer d'assureur : délais de résiliation de l'assurance de base",
    11: "le dernier jour ouvrable de novembre : résilier l'assurance de base à temps",
    12: ("le versement 3a avant le 31 décembre : montants maximaux de l'année (OFAS), déduction des seuls versements "
         "effectués dans l'année, premiers rachats 3a, économie d'impôt ; outils taux3a, historique3a et impot3a ; "
         "les personnes sans caisse de pension sont dites « à son compte » ou « sans caisse de pension », jamais "
         "« indépendantes » (mot refusé par le vérificateur)"),
}


# ------------------------------------------------------------------ configuration
def lire_env() -> dict:
    e = {}
    if ENV_FILE.exists():
        for ligne in ENV_FILE.read_text().splitlines():
            m = re.match(r"\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$", ligne)
            if m and not ligne.lstrip().startswith("#"):
                e[m.group(1)] = m.group(2).strip().strip('"').strip("'")
    for k in ("ANTHROPIC_API_KEY", "AZURE_OPENAI_ENDPOINT", "AZURE_OPENAI_API_KEY", "AZURE_OPENAI_DEPLOYMENT",
              "AZURE_OPENAI_API_VERSION", "ACTUALITES_APPROBATION_CLE", "LEADS_URL"):
        if os.environ.get(k):
            e[k] = os.environ[k]
    return e


def cle_apercu() -> str:
    f = C.SITE / ".env.local"
    if f.exists():
        m = re.search(r"^ACTUALITES_APERCU_CLE=(.+)$", f.read_text(), re.M)
        if m:
            return m.group(1).strip()
    return ""


def jeton_apercu(cle: str, locale: str, slug: str = "") -> str:
    """Identique à jetonApercu() de site/src/lib/actualites-core.ts."""
    return hmac.new(cle.encode(), f"apercu|{locale}|{slug}".encode(), hashlib.sha256).hexdigest()[:32]


def b64u(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).decode().rstrip("=")


def cle_approbation(env: dict) -> bytes | None:
    v = env.get("ACTUALITES_APPROBATION_CLE", "")
    try:
        k = base64.b64decode(v) if v else b""
    except Exception:  # noqa: BLE001
        return None
    return k if len(k) >= 32 else None


def jeton_approbation(k: bytes, slug: str, empreinte_: str, titre: str, maintenant: dt.datetime) -> str:
    """Vérifié par leads/src/server/actualites/jeton.ts (même format)."""
    exp = int((maintenant + dt.timedelta(days=VALIDITE_JOURS)).timestamp())
    corps = b64u(json.dumps({"slug": slug, "hash": empreinte_, "titre": titre[:200], "exp": exp},
                            ensure_ascii=False, separators=(",", ":")).encode())
    sig = b64u(hmac.new(k, f"approuver|{corps}".encode(), hashlib.sha256).digest())
    return f"{corps}.{sig}"


# ------------------------------------------------------------------ articles
def fm(texte: str) -> tuple[dict, str]:
    """Front matter minimal (clés de premier niveau seulement) et corps."""
    m = re.match(r"^---\n(.*?)\n---\n(.*)$", texte, re.S)
    if not m:
        return {}, texte
    d = {}
    for ligne in m.group(1).splitlines():
        mm = re.match(r"^([A-Za-z]+):\s*(.*)$", ligne)
        if mm:
            d[mm.group(1)] = mm.group(2).strip().strip('"')
    return d, m.group(2)


def paire(slug_fr: str) -> tuple[Path, Path | None]:
    fr = CONTENT["fr"] / f"{slug_fr}.md"
    en = None
    for p in CONTENT["en"].glob("*.md"):
        if fm(p.read_text(encoding="utf-8"))[0].get("fr") == slug_fr:
            en = p
    return fr, en


def empreinte(fr: Path, en: Path | None) -> str:
    h = hashlib.sha256(fr.read_bytes() + b"\n--\n" + (en.read_bytes() if en else b""))
    return h.hexdigest()[:32]


def brouillons() -> list[str]:
    if C.CI:  # publication automatique : rien n'attend d'accord
        return []
    return sorted(p.stem for p in CONTENT["fr"].glob("*.md")
                  if fm(p.read_text(encoding="utf-8"))[0].get("status") == "draft")


def passer_en_publie(p: Path, jour: str) -> None:
    t = p.read_text(encoding="utf-8")
    t = re.sub(r"^status:\s*draft\s*$", "status: published", t, count=1, flags=re.M)
    t = re.sub(r"^datePublished:.*$", f"datePublished: {jour}", t, count=1, flags=re.M)
    t = re.sub(r"^dateModified:.*$", f"dateModified: {jour}", t, count=1, flags=re.M)
    p.write_text(t, encoding="utf-8")


def yq(s: str) -> str:
    return json.dumps(s, ensure_ascii=False)  # chaîne YAML entre guillemets doubles (JSON est du YAML valide)


def ecrire_article(d: dict, locale: str, jour: str, slug_fr: str | None, status: str = "draft") -> str:
    lignes = ["---", f"title: {yq(d['title'])}", f"description: {yq(d['description'])}",
              f"datePublished: {jour}", f"dateModified: {jour}", f"status: {status}"]
    if locale == "en" and slug_fr:
        lignes.append(f"fr: {slug_fr}")
    outils = [o for o in d.get("outils", []) if re.fullmatch(r"[a-z0-9]+", str(o))]
    if outils:
        lignes.append("outils: [" + ", ".join(outils) + "]")
    lignes.append("sources:")
    for s in d["sources"]:
        lignes.append(f"  - {{ label: {yq(s['label'])}, url: {yq(s['url'])} }}")
    lignes.append("faq:")
    for f in d["faq"]:
        lignes.append(f"  - q: {yq(f['q'])}")
        lignes.append(f"    a: {yq(f['a'])}")
    lignes.append("---")
    return "\n".join(lignes) + "\n\n" + d["markdown"].strip() + "\n"


# ------------------------------------------------------------------ déclencheurs
def sha_fichiers(paths: list[str]) -> str:
    h = hashlib.sha256()
    for p in paths:
        f = C.ROOT / p
        h.update(f.read_bytes() if f.exists() else b"")
    return h.hexdigest()


def taux_3a_dernier() -> dict[str, float]:
    f = C.SITE / "src" / "data" / "taux-3a-historique.json"
    rel = json.loads(f.read_text(encoding="utf-8"))["releves"]
    return {c["id"]: c["taux"] for c in rel[-1]["comptes"]} if rel else {}


def rss_bns(log: C.Log) -> list[dict]:
    code, body = C.http_get(SNB_RSS, timeout=30)
    if code != 200:
        raise RuntimeError(f"flux BNS : HTTP {code}")
    items = []
    for it in ET.fromstring(body).iter("item"):
        items.append({"titre": (it.findtext("title") or "").strip(), "lien": (it.findtext("link") or "").strip(),
                      "date": (it.findtext("pubDate") or "").strip()})
    log(f"flux BNS : {len(items)} élément(s)")
    return items


SUJETS_AUTO = {"primes", "taux3a", "bns"}
CLES_ETAT = {"primes_sha": "primes", "taux3a_ref": "taux3a", "bns_vus": "bns", "mensuel": "mensuel"}  # clé d'état → sujet


def declencheurs(log: C.Log, st: dict, a) -> tuple[list[dict], dict]:
    """Retourne (déclencheurs, mise à jour de l'état). Premier passage : l'état est initialisé sans déclencher."""
    maj, out = {}, []
    premier = "primes_sha" not in st
    sha = sha_fichiers(DONNEES["primes"])
    if st.get("primes_sha") != sha and not premier:
        out.append({"sujet": "primes", "raison": "nouvelles données de primes (OFSP) dans le site"})
    maj["primes_sha"] = sha

    taux = taux_3a_dernier()
    ref = st.get("taux3a_ref") or taux
    ecarts = {k: (ref.get(k), v) for k, v in taux.items() if ref.get(k) is not None and abs(v - ref[k]) >= SEUIL_3A - 1e-9}
    if ecarts and not premier:
        out.append({"sujet": "taux3a", "raison": f"{len(ecarts)} taux 3a ont varié d'au moins {SEUIL_3A} point",
                    "detail": {k: {"avant": x, "apres": y} for k, (x, y) in ecarts.items()}})
        maj["taux3a_ref"] = taux
    elif premier:
        maj["taux3a_ref"] = taux

    try:
        items = rss_bns(log)
        vus = set(st.get("bns_vus", []))
        nouveaux = [i for i in items if i["lien"] and i["lien"] not in vus
                    and re.search(r"politique mon[ée]taire|taux directeur|examen", i["titre"], re.I)]
        if nouveaux and not premier:
            n = nouveaux[0]
            out.append({"sujet": "bns", "raison": f"nouvelle décision de la BNS : {n['titre']}", "lien": n["lien"]})
        maj["bns_vus"] = sorted(vus | {i["lien"] for i in items if i["lien"]})[-200:]
    except Exception as e:  # noqa: BLE001
        log(f"flux BNS illisible : {e}")

    mois = C.now_zh().strftime("%Y-%m")
    if st.get("mensuel") != mois and not premier:
        out.append({"sujet": "mensuel", "raison": "rendez-vous mensuel", "theme": MENSUEL[C.now_zh().month],
                    "mois": C.now_zh().month})
    if st.get("mensuel") != mois:
        maj["mensuel"] = mois
    s = sujet_seo(st, force=a.only == "seo")
    if s and not premier:
        out.append({"sujet": "seo", "raison": f"recherche Google sans page adaptée : « {s['requete']} »",
                    "theme": s.get("angle") or s["requete"], "requete": s["requete"]})
    if a.only == "seo":
        return [d for d in out if d["sujet"] == "seo"], maj
    if not a.only:
        out = [d for d in out if d["sujet"] in SUJETS_AUTO]
    if a.only:
        mois_force = getattr(a, "mois", None) or C.now_zh().month
        out = [d for d in out if d["sujet"] == a.only] or [{"sujet": a.only, "raison": "forcé (--only)",
                                                               "theme": MENSUEL[mois_force], "mois": mois_force}]
        if a.only == "mensuel" and getattr(a, "mois", None):  # --mois : thème d'un autre mois (préparer une échéance)
            for d in out:
                d.update(theme=MENSUEL[a.mois], mois=a.mois)
    return out, maj


def sujet_seo(st: dict, force: bool = False) -> dict | None:
    """Prochaine requête de data/seo-sujets.json pas encore essayée, au plus une par semaine."""
    if not SEO_SUJETS.exists():
        return None
    der = st.get("seo_dernier")
    if der and not force and (C.now_zh().date() - dt.date.fromisoformat(der)).days < SEO_INTERVALLE_JOURS:
        return None
    essayes = set(st.get("seo_essayes", []))
    for s in json.loads(SEO_SUJETS.read_text(encoding="utf-8")).get("sujets", []):
        if s.get("statut", "en attente") == "en attente" and s["requete"] not in essayes:
            return s
    return None


def pages_proches(requete: str, n: int = 2) -> list[Path]:
    """Pages du guide (site/content/fr) dont le titre, la description et les intertitres recoupent le plus la requête."""
    def jetons(t: str) -> set[str]:
        import unicodedata
        t = unicodedata.normalize("NFKD", t.lower()).encode("ascii", "ignore").decode()
        return {w[:6] for w in re.findall(r"[a-z0-9]+", t) if len(w) > 2}
    q = jetons(requete)
    notes = []
    for f in (C.SITE / "content" / "fr").glob("*.md"):
        if f.stem in ("confidentialite", "mentions-legales", "independance"):
            continue
        t = f.read_text(encoding="utf-8")
        tete = "\n".join(ln for ln in t.splitlines() if re.match(r"(title|description|h1):|#{2,3} ", ln))
        notes.append((len(q & jetons(tete)) * 3 + len(q & jetons(t)), f))
    notes.sort(key=lambda x: -x[0])
    return [f for sc, f in notes[:n] if sc > 0]


# ------------------------------------------------------------------ sources
def texte_page(url: str) -> str:
    code, body = C.http_get(url, timeout=45)
    if code != 200 or not body:
        raise RuntimeError(f"HTTP {code}")
    if body[:4] == b"%PDF":
        raise RuntimeError("PDF non lu (texte seulement)")
    t = body.decode("utf-8", "replace")
    t = re.sub(r"(?is)<(script|style|nav|header|footer|svg)[^>]*>.*?</\1>", " ", t)
    t = re.sub(r"(?s)<[^>]+>", " ", t)
    t = html.unescape(re.sub(r"[ \t\r\f\v]+", " ", t))
    return re.sub(r"\n\s*\n+", "\n", t).strip()[:30000]


def est_3a(d: dict, seul: bool = False) -> bool:
    return d["sujet"] == "mensuel" and d.get("mois") in (MOIS_3A_SEUL if seul else MOIS_3A)


def dossier_mensuel(d: dict, cle: str) -> list[str]:
    """Sources (cle « sources ») ou données (« donnees ») du dossier, selon le sujet et le mois du rendez-vous."""
    base = list((SOURCES if cle == "sources" else DONNEES)[d["sujet"]])
    if cle == "sources" and d["sujet"] == "mensuel":
        base = list(dict.fromkeys(base + SOURCES_MENSUEL_MOIS.get(d.get("mois") or 0, [])))
    if not est_3a(d):
        return base
    trois_a = SOURCES_MENSUEL_3A if cle == "sources" else DONNEES_MENSUEL_3A
    return list(dict.fromkeys(trois_a + ([] if est_3a(d, seul=True) else list(base))))


def faits_communes_3a() -> list[str]:
    """Économie d'impôt 2026 par commune (data/csv, mêmes moteurs que le site) : plus faible et plus forte, par canton."""
    if not COMMUNES_3A.exists():
        return []
    import csv
    rows = list(csv.DictReader(COMMUNES_3A.open(encoding="utf-8")))
    if not rows:
        return []
    r0 = rows[0]
    lignes = [f"économie d'impôt 3a {r0['annee_fiscale']} (calcul Guide Assurance, personne seule sans enfant, revenu imposable "
              f"{r0['revenu_imposable_chf']} CHF, versement {r0['versement_3a_chf']} CHF) : {len(rows)} communes, de "
              f"{min(float(r['economie_chf']) for r in rows):.2f} à {max(float(r['economie_chf']) for r in rows):.2f} CHF"]
    for c in dict.fromkeys(r["canton"] for r in rows):
        e = sorted((float(r["economie_chf"]), r["commune"]) for r in rows if r["canton"] == c)
        lignes.append(f"{c} : {len(e)} communes, économie de {e[0][0]:.2f} CHF ({e[0][1]}) à {e[-1][0]:.2f} CHF ({e[-1][1]})")
    return lignes


def faits_derives(sujet: str, d: dict | None = None) -> str:
    """Nombres dérivés calculés ici (le LLM ne calcule pas, il reprend) : écarts en francs, par an, médianes."""
    lignes = []
    trois_a = bool(d) and est_3a(d)
    if trois_a:
        lignes += faits_communes_3a()
    if sujet == "primes" or (sujet == "mensuel" and not (d and est_3a(d, seul=True))):
        b = json.loads((C.SITE / "src" / "data" / "barometre.json").read_text(encoding="utf-8"))
        rows = [("CH", b["national"])] + [(c["code"], c["officiel"]) for c in b["cantons"]]
        for code, o in rows:
            x, y = o["adulte_prec"], o["adulte"]
            lignes.append(f"{code} prime moyenne adulte : {x:.2f} -> {y:.2f} CHF/mois, +{y - x:.2f} CHF/mois, "
                          f"+{(y - x) * 12:.2f} CHF/an, +{o['variation_pct']} %")
        for c in b["cantons"]:
            for r in c["regions"]:
                for pr in r["profils"]:
                    if pr["cle"] != "adulte_300":
                        continue
                    for k in ("tous", "standard"):
                        t = pr[k]
                        lignes.append(f"{c['code']} région {r['region']} ({r['commune']}), adulte franchise 300 avec accident, "
                                      f"{'toutes offres' if k == 'tous' else 'modèle standard'} : n {t['n']}, min {t['min']:.2f}, "
                                      f"médiane {t['med']:.2f}, max {t['max']:.2f}, écart {(t['max'] - t['min']) / t['min'] * 100:.1f} %, "
                                      f"écart annuel {(t['max'] - t['min']) * 12:.2f} CHF")
    if sujet in ("taux3a", "bns", "mensuel"):
        t = sorted(taux_3a_dernier().values())
        if t:
            med = t[len(t) // 2] if len(t) % 2 else (t[len(t) // 2 - 1] + t[len(t) // 2]) / 2
            lignes.append(f"taux 3a : {len(t)} banques, min {t[0]:.2f} %, médiane {med:.2f} %, max {t[-1]:.2f} %")
            for r in (t[0], med, t[-1]):
                for m in ((7258, 7373) if trois_a else (7373,)):
                    lignes.append(f"intérêts d'une année sur {m} CHF à {r:.2f} % : {m * r / 100:.2f} CHF")
    return "\n".join(lignes)


def dossier(log: C.Log, d: dict) -> tuple[str, list[dict]]:
    """Texte des sources (données du site + pages officielles) et liste des pages effectivement lues."""
    parts, lues = [], []
    sources_seo = []
    if d["sujet"] == "seo":
        for f in pages_proches(d["requete"]):
            t = f.read_text(encoding="utf-8")
            parts.append(f"### Page du site : {f.relative_to(C.ROOT)}\n{t[:30000]}")
            sources_seo += re.findall(r'url:\s*"(https://[^"]+)"', t)
    for p in dossier_mensuel(d, "donnees"):
        f = C.ROOT / p
        if f.exists():
            parts.append(f"### Données du site : {p}\n{f.read_text(encoding='utf-8')[:40000]}")
    urls = dossier_mensuel(d, "sources") + ([d["lien"]] if d.get("lien") else []) + list(dict.fromkeys(sources_seo))[:5]
    for u in urls:
        try:
            t = texte_page(u)
            parts.append(f"### Page officielle : {u}\n{t}")
            lues.append({"url": u, "octets": len(t)})
        except Exception as e:  # noqa: BLE001
            log(f"source illisible {u} : {e}")
    der = faits_derives(d["sujet"], d)
    if der:
        parts.append("### Nombres dérivés (calculés par le script à partir des données ci-dessus)\n" + der)
    return "\n\n".join(parts), lues


# ------------------------------------------------------------------ LLM
REGLES = """Tu rédiges un article d'actualité pour guide-assurance.ch, un site d'information neutre sur l'assurance en Suisse romande.
Règles absolues :
- N'utilise QUE les faits et les nombres présents dans le DOSSIER fourni. Aucun nombre qui n'y figure pas tel quel (sauf années et petits entiers). Si un chiffre manque, écris sans lui.
- Ne nomme aucune entreprise : aucun assureur, aucune banque, aucun courtier, aucun comparateur. Jamais le nom du courtier partenaire, jamais « West Bay ».
- Aucune recommandation, aucun superlatif commercial (meilleur, moins cher, idéal, garanti), jamais « indépendant », jamais « gratuit », jamais « tous les assureurs », rien sur des commissions, la rémunération ou les données personnelles.
- En anglais aussi : jamais cheapest, best, ideal, guarantee ni guaranteed, independent, free of charge, all insurers ni all the insurers, recommend ni recommended, you must.
- Ces mots sont refusés même au sens juridique ou neutre : « garantie », « recommandé » (seule exception : « envoi recommandé », en anglais « registered mail »), « tous les assureurs ». Écris « chaque assureur » / « each insurer », « l'assureur est tenu d'accepter » / « the insurer is required to accept ».
- Ton neutre et factuel, pas d'injonction (pas de « il faut », « vous devez »).
- Structure : une réponse directe en 2 à 4 phrases avant le premier intertitre ; des intertitres H2 (« ## ») qui sont tous des questions terminées par « ? » (en anglais aussi) ; pas de H1 ; phrases complètes, pas de style télégraphique « Étiquette : valeur ».
- Français de Suisse : espace fine insécable U+202F avant ; : ! ? et à l'intérieur des guillemets « » ; pas de tiret long ni demi-cadratin ; pas de tournure « pas X mais Y ».
- Longueur du champ markdown (impératif, contrôlé automatiquement, en dessous l'article est jeté) : 750 à 900 mots en français ; l'anglais est une adaptation (pas une traduction mot à mot) de 650 à 800 mots. Pour y arriver, dans chaque langue : exactement 6 intertitres « ## » et, sous chacun, exactement 3 paragraphes de 45 à 60 mots chacun (pas de listes à puces). Compte les mots avant de répondre : un texte trop court est jeté.
- Anglais : aucune espace fine ni insécable, ponctuation anglaise collée au mot (« word: », jamais « word : »), guillemets droits ou “ ”.
- FAQ : 4 questions, réponses de 40 à 110 mots, cohérentes avec le corps.
- Sources : 3 à 6, chacune une URL https exacte tirée du DOSSIER (pages officielles), au moins 2 officielles (admin.ch, fedlex, finma.ch, snb.ch, sites cantonaux).
- title : 60 caractères au plus, espaces compris (contrôlé ; viser 45 à 55) ; description de 130 à 155 caractères.
- outils : choisis parmi comparateur, lettre, rappels, barometre, chiffres, regions, taux3a, historique3a, impot3a, simulateur.
Réponds uniquement par un objet JSON : {"fr": ART, "en": ART} avec ART = {"slug": "mots-en-minuscules-avec-tirets", "title": "...", "description": "...", "outils": [...], "sources": [{"label": "...", "url": "https://..."}], "faq": [{"q": "...", "a": "..."}], "markdown": "..."}."""


def appel_llm(env: dict, systeme: str, utilisateur: str, log: C.Log) -> str:
    if env.get("ANTHROPIC_API_KEY"):
        # API Messages en HTTP brut : les scripts infra/refresh n'utilisent que la bibliothèque standard de Python
        # (python3 système lancé par cron, sans environnement virtuel).
        corps = {
            "model": MODELE_ANTHROPIC, "max_tokens": 16000, "system": systeme,
            "thinking": {"type": "adaptive"}, "output_config": {"effort": "high"},
            "fallbacks": "default",
            "messages": [{"role": "user", "content": utilisateur}],
        }
        req = urllib.request.Request("https://api.anthropic.com/v1/messages", data=json.dumps(corps).encode(), method="POST",
                                     headers={"x-api-key": env["ANTHROPIC_API_KEY"], "anthropic-version": "2026-10-21",
                                              "anthropic-beta": "server-side-fallback-2026-07-01",
                                              "content-type": "application/json"})
        with urllib.request.urlopen(req, timeout=900) as r:
            rep = json.loads(r.read())
        if rep.get("stop_reason") == "refusal":
            raise RuntimeError("le modèle a refusé la demande")
        if rep.get("stop_reason") == "max_tokens":
            raise RuntimeError("réponse tronquée (max_tokens)")
        log(f"LLM Anthropic {rep.get('model')} : {rep.get('usage', {})}")
        return "".join(b.get("text", "") for b in rep.get("content", []) if b.get("type") == "text")
    if env.get("AZURE_OPENAI_ENDPOINT") and env.get("AZURE_OPENAI_API_KEY"):
        dep = env.get("AZURE_OPENAI_DEPLOYMENT", "gpt-4.1")
        url = (env["AZURE_OPENAI_ENDPOINT"].rstrip("/") + f"/openai/deployments/{urllib.parse.quote(dep)}"
               "/chat/completions?api-version=" + urllib.parse.quote(env.get("AZURE_OPENAI_API_VERSION") or "2025-01-01-preview"))
        corps = {"messages": [{"role": "system", "content": systeme}, {"role": "user", "content": utilisateur}],
                 "response_format": {"type": "json_object"}, "max_tokens": 12000, "temperature": 0.3}
        req = urllib.request.Request(url, data=json.dumps(corps).encode(), method="POST",
                                     headers={"api-key": env["AZURE_OPENAI_API_KEY"], "content-type": "application/json"})
        with urllib.request.urlopen(req, timeout=600) as r:
            rep = json.loads(r.read())
        log(f"LLM Azure {dep} : {rep.get('usage', {})}")
        return rep["choices"][0]["message"]["content"]
    raise RuntimeError("aucun LLM configuré (ANTHROPIC_API_KEY ou AZURE_OPENAI_* dans infra/refresh/.env.actualites)")


def extraire_json(t: str) -> dict:
    m = re.search(r"\{.*\}", t, re.S)
    if not m:
        raise ValueError("pas d'objet JSON dans la réponse")
    return json.loads(m.group(0))


# ------------------------------------------------------------------ vérification
def noms_interdits() -> list[str]:
    n = set()
    for f in (C.SITE / "public" / "data" / "primes-2027").glob("[A-Z][A-Z].json"):
        n.update(json.loads(f.read_text(encoding="utf-8")).get("assureurs", []))
    for c in json.loads((C.SITE / "src" / "data" / "taux-3a.json").read_text(encoding="utf-8"))["comptes"]:
        n.add(c.get("banque") or c["id"])
    return sorted(n)


def verifier(fichier: Path, locale: str, corpus: Path, noms: Path) -> list[str]:
    r = subprocess.run(["node", "--no-warnings", "scripts/verifier-actualite.mts", str(fichier), "--locale", locale,
                        "--corpus", str(corpus), "--noms", str(noms)], cwd=C.SITE, capture_output=True, text=True, timeout=120)
    try:
        d = json.loads(r.stdout)
    except json.JSONDecodeError:
        return [f"vérificateur illisible : {r.stderr[-300:]}"]
    return [f"{e['regle']} : {e['detail']}" for e in d.get("echecs", [])]


# ------------------------------------------------------------------ e-mails
def lien(chemin: str) -> str:
    return f'<a href="{C.LIVE}{chemin}">{C.LIVE}{chemin}</a>'


def mail_brouillon(log, a, slug_fr: str, slug_en: str, art: dict, raison: str, lues: list[dict], env: dict, why: str):
    cle = cle_apercu()
    p = [f"Un brouillon d'article attend votre accord. Déclencheur : {html.escape(raison)}.",
         f"<b>{html.escape(art['fr']['title'])}</b><br>{html.escape(art['fr']['description'])}"]
    if cle:
        p.append("Aperçu (pages non indexées, lien privé) :<br>Français : "
                 + lien(f"{APERCU['fr']}{jeton_apercu(cle, 'fr', slug_fr)}/")
                 + "<br>Anglais : " + lien(f"{APERCU['en']}{jeton_apercu(cle, 'en', slug_en)}/")
                 + "<br>Tous les brouillons : " + lien(f"{APERCU['fr']}{jeton_apercu(cle, 'index')}/"))
    p.append("Sources citées :<br>" + "<br>".join(f"{html.escape(s['label'])} : {html.escape(s['url'])}" for s in art["fr"]["sources"]))
    p.append("Pages officielles relues par le script : " + (", ".join(html.escape(x["url"]) for x in lues) or "aucune (données du site seulement)"))
    k = cle_approbation(env)
    if k and env.get("LEADS_URL"):
        fr, en = paire(slug_fr)
        j = jeton_approbation(k, slug_fr, empreinte(fr, en), art["fr"]["title"], C.now_zh())
        url = env["LEADS_URL"].rstrip("/") + "/admin/actualites/approuver?jeton=" + j
        p.append(f'Pour publier cet article (français et anglais) : <a href="{html.escape(url)}">donner mon accord</a>. '
                 f"Le lien vaut {VALIDITE_JOURS} jours ; une confirmation est demandée après la connexion. "
                 "Si le texte est modifié entre-temps, l'accord ne vaut plus.")
    else:
        p.append(f"Pour publier, dites-le simplement à Claude en session (« publie l'article {slug_fr} »).")
    p.append(why)
    C.alert(log, DS, "brouillon à relire", p, a.dry_run, dedupe_days=0)


# ------------------------------------------------------------------ accords
def accords_leads(env: dict, log: C.Log) -> list[dict]:
    k = cle_approbation(env)
    if not (k and env.get("LEADS_URL")):
        return []
    bearer = b64u(hmac.new(k, b"poll", hashlib.sha256).digest())
    code, body = C.http_get(env["LEADS_URL"].rstrip("/") + "/api/actualites/approbations", timeout=30,
                            headers={"Authorization": f"Bearer {bearer}", "Accept": "application/json"})
    if code != 200:
        log(f"relevé des accords : HTTP {code}")
        return []
    return json.loads(body).get("approbations", [])


def publier_accords(log: C.Log, a, accords: list[dict], manuel: bool = False) -> int:
    jour = C.now_zh().date().isoformat()
    a_publier = []
    for acc in accords:
        fr, en = paire(acc["slug"])
        if not fr.exists() or fm(fr.read_text(encoding="utf-8"))[0].get("status") != "draft":
            continue
        if not manuel and acc.get("hash") != empreinte(fr, en):
            log(f"accord pour {acc['slug']} ignoré : le texte a changé depuis l'e-mail")
            C.alert(log, DS, "brouillon à relire", [f"Votre accord pour « {acc['slug']} » n'a pas été appliqué : le texte a été modifié après l'envoi de l'e-mail. Un nouveau lien suivra au prochain envoi."], a.dry_run)
            continue
        a_publier.append((acc["slug"], fr, en))
    if not a_publier:
        return 0
    if a.dry_run:
        log("[dry-run] publierait : " + ", ".join(s for s, *_ in a_publier))
        return 0
    backup = C.Backup([p for _, fr, en in a_publier for p in (fr, en) if p])
    ecrits = []
    for slug, fr, en in a_publier:
        for p in (fr, en):
            if p:
                passer_en_publie(p, jour)
                ecrits.append(p)
    checks = [{"url": f"{BASE['fr']}{s}/", "out": f"actualites/{s}/index.html", "values": [re.escape(s)]} for s, *_ in a_publier]
    published, why = C.publish(log, ecrits, backup, checks)
    if not published:
        backup.restore()  # les articles redeviennent des brouillons ; l'accord reste valable au passage suivant
    log(why)
    C.record_run(DS, "publie" if published else "ecrit_non_publie", why, success=published, published=published)
    C.alert(log, DS, "article publié" if published else "données à vérifier",
            ["Article(s) approuvé(s) : " + ", ".join(lien(f"{BASE['fr']}{s}/") for s, *_ in a_publier), why], False)
    return len(a_publier) if published else 0


# ------------------------------------------------------------------ passage
def rediger(log: C.Log, a, d: dict, env: dict) -> int:
    corpus, lues = dossier(log, d)
    if len(lues) == 0 and d["sujet"] != "taux3a":
        C.alert(log, DS, "données à vérifier", [f"Déclencheur « {d['raison']} » : aucune page officielle n'a pu être lue. Aucun brouillon rédigé."], a.dry_run)
        return 1
    consigne = (f"Sujet : {d['raison']}." + (f" Thème : {d['theme']}." if d.get("theme") else "")
                + (f" Détail : {json.dumps(d.get('detail'), ensure_ascii=False)}." if d.get("detail") else "")
                + f" Date du jour : {C.now_zh().date().isoformat()}.\n\nDOSSIER :\n{corpus}")
    jour = C.now_zh().date().isoformat()
    echecs: list[str] = []
    for essai in (1, 2):  # un second essai, avec la liste des contrôles échoués, si le premier ne passe pas
        if a.fake_llm:
            brut = Path(a.fake_llm).read_text(encoding="utf-8")
        elif essai == 1:
            brut = appel_llm(env, REGLES, consigne, log)
        else:
            brut = appel_llm(env, REGLES, consigne + "\n\nTA RÉPONSE PRÉCÉDENTE :\n" + json.dumps(art, ensure_ascii=False)
                             + "\n\nELLE A ÉCHOUÉ AUX CONTRÔLES AUTOMATIQUES SUIVANTS :\n- " + "\n- ".join(echecs)
                             + "\n\nCorrige tous ces points sans enfreindre les autres règles. Texte trop court : ajoute des "
                             "paragraphes complets de 45 à 60 mots sous les intertitres jusqu'à dépasser 780 mots en français "
                             "et 680 en anglais (garde tout ce qui est juste). Titre trop long : 55 caractères au plus. "
                             "Intertitre sans question : reformule-le en question terminée par « ? ». "
                             "Mot interdit « indépendant » (aussi au sens d'activité lucrative) : écris « à son compte » ou "
                             "« sans caisse de pension ». « il faut » : tournure neutre (« le versement doit parvenir… »). "
                             "« tous les assureurs » / « all insurers » : « chaque assureur » / « each insurer ». "
                             "« garantie » / « guarantee » : « l'assureur est tenu de » / « is required to ». "
                             "« recommandé » / « recommended » : supprime la recommandation ; courrier : « envoi recommandé » / « registered mail ». "
                             "Renvoie l'objet JSON complet.", log)
        art = nettoyer_en(extraire_json(brut))
        r = verifier_brouillon(log, d, art, jour, corpus)
        if isinstance(r, int):
            return r
        echecs = r
        if not echecs:
            break
        log(f"essai {essai} rejeté : " + " | ".join(echecs))
    if echecs:
        C.record_run(DS, "invalide", "; ".join(echecs)[:300], success=False)
        C.alert(log, DS, "brouillon rejeté",
                [f"Déclencheur : {html.escape(d['raison'])}. Le brouillon « {html.escape(art['fr'].get('title', ''))} » "
                 "a échoué deux fois aux contrôles automatiques et a été jeté :", "<br>".join(html.escape(e) for e in echecs[:25]),
                 "Rien n'a été enregistré ni publié."], a.dry_run)
        return 1
    return suite_brouillon(log, a, d, art, jour, corpus, lues, env)


def slugs(art: dict, jour: str) -> tuple[str, str]:
    slug_fr = re.sub(r"[^a-z0-9-]", "", art["fr"]["slug"].lower())[:80].strip("-")
    slug_en = re.sub(r"[^a-z0-9-]", "", art["en"]["slug"].lower())[:80].strip("-")
    if not slug_fr or not slug_en or (CONTENT["fr"] / f"{slug_fr}.md").exists() or (CONTENT["en"] / f"{slug_en}.md").exists():
        slug_fr, slug_en = f"{slug_fr or 'actualite'}-{jour}", f"{slug_en or 'news'}-{jour}"
    return slug_fr, slug_en


def nettoyer_en(art: dict) -> dict:
    """Anglais : pas d'espace fine (U+202F) ni insécable ; ponctuation collée au mot ; tirets longs et demi-cadratins
    remplacés (intervalle chiffré : trait d'union ; incise : virgule), le contrôle typographique les refuse."""
    def n(x):
        if isinstance(x, str):
            x = re.sub(r"(?<=\d)\s*[–—]\s*(?=\d)", "-", x)
            x = re.sub(r"\s*[–—]\s*", ", ", x)
            # « lettre recommandée » se dit registered letter ; recommended letter est un calque (et un mot refusé).
            x = re.sub(r"\b([Rr])ecommended (letter|mail|post|delivery)", lambda m: ("R" if m[1] == "R" else "r") + "egistered " + m[2], x)
            x = re.sub(r"\bby recommended\b", "by registered", x)
            x = re.sub(r"[\u202f\u00a0]+([;:!?])", r"\1", x)
            return x.replace("\u202f", " ").replace("\u00a0", " ")
        if isinstance(x, list):
            return [n(i) for i in x]
        if isinstance(x, dict):
            return {k: n(v) for k, v in x.items()}
        return x
    if isinstance(art.get("en"), dict):
        art["en"] = n(art["en"])
    return art


def verifier_brouillon(log: C.Log, d: dict, art: dict, jour: str, corpus: str) -> list[str] | int:
    slug_fr, slug_en = slugs(art, jour)
    with tempfile.TemporaryDirectory() as tmp:
        t = Path(tmp)
        (t / "fr").mkdir()
        (t / "en").mkdir()
        f_fr, f_en = t / "fr" / f"{slug_fr}.md", t / "en" / f"{slug_en}.md"
        f_fr.write_text(ecrire_article(art["fr"], "fr", jour, None), encoding="utf-8")
        f_en.write_text(ecrire_article(art["en"], "en", jour, slug_fr), encoding="utf-8")
        (t / "corpus.txt").write_text(corpus, encoding="utf-8")
        (t / "noms.json").write_text(json.dumps(noms_interdits(), ensure_ascii=False), encoding="utf-8")
        return [f"FR, {e}" for e in verifier(f_fr, "fr", t / "corpus.txt", t / "noms.json")] + \
               [f"EN, {e}" for e in verifier(f_en, "en", t / "corpus.txt", t / "noms.json")]


def suite_brouillon(log: C.Log, a, d: dict, art: dict, jour: str, corpus: str, lues, env: dict) -> int:
    slug_fr, slug_en = slugs(art, jour)
    with tempfile.TemporaryDirectory() as tmp:
        t = Path(tmp)
        (t / "fr").mkdir()
        (t / "en").mkdir()
        f_fr, f_en = t / "fr" / f"{slug_fr}.md", t / "en" / f"{slug_en}.md"
        f_fr.write_text(ecrire_article(art["fr"], "fr", jour, None), encoding="utf-8")
        f_en.write_text(ecrire_article(art["en"], "en", jour, slug_fr), encoding="utf-8")
        if a.dry_run:
            log(f"[dry-run] brouillon valide : {slug_fr} / {slug_en} (non enregistré)")
            return 0
        if C.CI:
            return publier_direct(log, a, d, art, jour, slug_fr, slug_en)
        dest_fr, dest_en = CONTENT["fr"] / f_fr.name, CONTENT["en"] / f_en.name
        dest_fr.write_text(f_fr.read_text(encoding="utf-8"), encoding="utf-8")
        dest_en.write_text(f_en.read_text(encoding="utf-8"), encoding="utf-8")
    log(f"brouillon écrit : {dest_fr.relative_to(C.ROOT)}, {dest_en.relative_to(C.ROOT)}")
    cle = cle_apercu()
    checks = [{"url": f"{APERCU['fr']}{jeton_apercu(cle, 'fr', slug_fr)}/",
               "out": f"{APERCU_OUT['fr']}/{jeton_apercu(cle, 'fr', slug_fr)}/index.html", "values": ["noindex"]}] if cle else []
    backup = C.Backup([])  # un brouillon reste écrit même si le déploiement échoue : il ne s'affiche que dans l'aperçu
    published, why = C.publish(log, [dest_fr, dest_en], backup, checks)
    why = ("Aperçu en ligne." if published else why.replace("Publié", "Aperçu déployé"))
    C.record_run(DS, "alerte", f"brouillon {slug_fr} en attente d'accord", success=True)
    mail_brouillon(log, a, slug_fr, slug_en, art, d["raison"], lues, env, why)
    return 0


def publier_direct(log: C.Log, a, d: dict, art: dict, jour: str, slug_fr: str, slug_en: str) -> int:
    """GitHub Actions : l'article vérifié est écrit en status: published, puis testé, construit, committé sur main,
    déployé et vérifié en ligne (common.publish). Échec : articles retirés, alerte."""
    dest_fr, dest_en = CONTENT["fr"] / f"{slug_fr}.md", CONTENT["en"] / f"{slug_en}.md"
    if d["sujet"] == "seo" and SEO_SUJETS.exists():  # committé avec l'article (common.commit_push ajoute data/)
        js = json.loads(SEO_SUJETS.read_text(encoding="utf-8"))
        for s in js.get("sujets", []):
            if s["requete"] == d["requete"]:
                s.update(statut="publie", article=f"{BASE['fr']}{slug_fr}/")
        SEO_SUJETS.write_text(json.dumps(js, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    for p, texte in ((dest_fr, ecrire_article(art["fr"], "fr", jour, None, "published")),
                     (dest_en, ecrire_article(art["en"], "en", jour, slug_fr, "published"))):
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(texte, encoding="utf-8")
    log(f"article écrit : {dest_fr.relative_to(C.ROOT)}, {dest_en.relative_to(C.ROOT)}")
    checks = [{"url": f"{BASE['fr']}{slug_fr}/", "out": f"actualites/{slug_fr}/index.html", "values": [re.escape(slug_fr)]},
              {"url": f"{BASE['en']}{slug_en}/", "out": f"en/news/{slug_en}/index.html", "values": [re.escape(slug_en)]}]
    published, why = C.publish(log, [dest_fr, dest_en], C.Backup([]), checks)
    log(why)
    if not published:
        if subprocess.run(["git", "cat-file", "-e", f"HEAD:{dest_fr.relative_to(C.ROOT)}"], cwd=C.ROOT,
                          capture_output=True).returncode != 0:  # pas committé : on retire l'article
            dest_fr.unlink(missing_ok=True)
            dest_en.unlink(missing_ok=True)
        C.record_run(DS, "echec", why[:300], success=False)
        C.alert(log, DS, "article non publié",
                [f"Déclencheur : {html.escape(d['raison'])}. L'article « {html.escape(art['fr']['title'])} » a passé les contrôles "
                 "automatiques, mais sa publication a échoué :", html.escape(why)], a.dry_run)
        return 1
    C.record_run(DS, "publie", f"{slug_fr} publié", success=True, published=True)
    f = os.environ.get("GITHUB_STEP_SUMMARY")
    if f:
        with open(f, "a", encoding="utf-8") as fh:
            fh.write(f"### Actualité publiée\n\n{art['fr']['title']}\n\n{C.LIVE}{BASE['fr']}{slug_fr}/ ; {C.LIVE}{BASE['en']}{slug_en}/\n")
    return 0


def run(log: C.Log, a) -> int:
    env = lire_env()
    if a.approve:
        fr, en = paire(a.approve)
        if not fr.exists():
            log(f"--approve : {fr} introuvable")
            return 1
        return 0 if publier_accords(log, a, [{"slug": a.approve}], manuel=True) else 1
    try:
        publier_accords(log, a, accords_leads(env, log))
    except Exception as e:  # noqa: BLE001
        log(f"relevé des accords impossible : {e}")
    st = C.load_state(DS)
    trig, maj = declencheurs(log, st, a)
    # L'état n'avance que pour le déclencheur traité : un second déclencheur du même passage (taux 3a et BNS le même
    # jour) reste dû au passage suivant. Un essai --only n'écrit jamais l'état.
    attente = len(brouillons()) >= 3 and not a.only and bool(trig)
    reportes = {d["sujet"] for d in (trig if attente else trig[1:])}
    maj = {k: v for k, v in maj.items() if CLES_ETAT.get(k) not in reportes}
    # La clé du déclencheur traité n'est écrite qu'une fois son brouillon réussi (un brouillon rejeté se retente au
    # passage suivant). Les autres clés (rien à rédiger, déclencheur reporté déjà retiré plus haut) s'écrivent tout de suite.
    traite = trig[0]["sujet"] if trig and not attente else None
    maj_apres = {k: v for k, v in maj.items() if traite and CLES_ETAT.get(k) == traite}
    maj = {k: v for k, v in maj.items() if k not in maj_apres}
    if not a.dry_run and not a.only:
        C.save_state(DS, **maj)
    if not trig:
        C.record_run(DS, "ok", "aucun déclencheur", success=True)
        log("aucun déclencheur")
        return 0
    if attente:
        log(f"{len(brouillons())} brouillons attendent déjà un accord : pas de nouveau brouillon")
        C.record_run(DS, "ok", "brouillons en attente", success=True)
        return 0
    d = trig[0]  # un brouillon au plus par passage
    if d["sujet"] == "seo" and not a.dry_run and not a.only:  # une requête n'est essayée qu'une fois, publiée ou non
        C.save_state(DS, seo_dernier=C.now_zh().date().isoformat(),
                     seo_essayes=(st.get("seo_essayes", []) + [d["requete"]])[-500:])
    log(f"déclencheur : {d['raison']}" + (f" (autres : {', '.join(x['sujet'] for x in trig[1:])})" if trig[1:] else ""))
    if not (env.get("ANTHROPIC_API_KEY") or env.get("AZURE_OPENAI_API_KEY")) and not a.fake_llm:
        C.alert(log, DS, "clé manquante", [f"Déclencheur « {html.escape(d['raison'])} », mais aucune clé de LLM n'est configurée "
                                           "(secret GitHub Actions ANTHROPIC_API_KEY, ou AZURE_OPENAI_ENDPOINT et AZURE_OPENAI_API_KEY). Aucun brouillon rédigé."], a.dry_run)
        return 1
    rc = rediger(log, a, d, env)
    if rc == 0 and maj_apres and not a.dry_run and not a.only:
        C.save_state(DS, **maj_apres)
    return rc


if __name__ == "__main__":
    ap = C.base_args(__doc__)
    ap.add_argument("--approve", metavar="SLUG_FR", help="publie ce brouillon (FR et sa version EN) : accord donné par Sam en session")
    ap.add_argument("--only", choices=["primes", "taux3a", "bns", "mensuel", "seo"], help="force ce déclencheur (essai)")
    ap.add_argument("--mois", type=int, choices=range(1, 13), metavar="1-12",
                    help="avec --only mensuel : thème (et sources) du rendez-vous de ce mois, pour préparer une échéance")
    ap.add_argument("--fake-llm", metavar="FICHIER_JSON", help="réponse LLM lue dans ce fichier (essai sans appel d'API)")
    sys.exit(C.run_main(DS, run, ap.parse_args()))
