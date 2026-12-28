#!/usr/bin/env python3
"""Vérifie après déploiement les vraies réponses HTTP, pas l'état d'indexation Google.

GET publics seulement, sans suivre les redirections, 4 requêtes simultanées maximum.
Aucun formulaire n'est soumis. Une erreur de transport est signalée comme telle.
"""
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from http.client import HTTPException
from pathlib import Path
import re
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from urllib.robotparser import RobotFileParser
import xml.etree.ElementTree as ET

SITE = "https://guide-assurance.ch"
NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
XHTML = "{http://www.w3.org/1999/xhtml}"
PROTEGEES = ("/demande/", "/en/request/", "/widget/taux-3a/")
INTERDIT = re.compile(r"(?<![\w-])(?:noindex|none)(?![\w-])", re.I)


def bloque(directive):
    # max-image-preview:none limite les images, pas l'indexation de la page.
    return INTERDIT.search(re.sub(r"\bmax-image-preview\s*:\s*none\b", "", directive, flags=re.I))


def autorise(texte, agent, url):
    """Groupes les plus spécifiques, règle de chemin la plus longue, Allow en cas d'égalité.
    Les URL publiques de ce site utilisent exclusivement des chemins ASCII simples.
    """
    groupes = []
    agents, regles = [], []
    for ligne in texte.splitlines():
        cle, sep, valeur = ligne.split("#", 1)[0].partition(":")
        if not sep:
            continue
        cle, valeur = cle.strip().lower(), valeur.strip()
        if cle == "user-agent":
            if regles:
                groupes.append((agents, regles))
                agents, regles = [], []
            agents.append(valeur.lower())
        elif cle in ("allow", "disallow") and agents:
            regles.append((cle, valeur))
    if agents:
        groupes.append((agents, regles))
    def specificite(noms):
        return max((0 if n == "*" else len(n) for n in noms
                    if n == "*" or (n and n in agent.lower())), default=-1)
    maxi = max((specificite(n) for n, _ in groupes), default=-1)
    if maxi < 0:
        return True
    chemin = urlsplit(url).path or "/"
    matches = []
    for noms, regles in groupes:
        if specificite(noms) != maxi:
            continue
        for cle, motif in regles:
            if not motif:
                continue
            fin = motif.endswith("$")
            base = motif[:-1] if fin else motif
            expression = re.escape(base).replace(r"\*", ".*") + ("$" if fin else "")
            if re.match(expression, chemin):
                matches.append((len(base.replace("*", "")), cle == "allow"))
    return max(matches, default=(0, True))[1]



def plan(xml):
    racine = ET.fromstring(xml)
    if racine.tag != NS + "urlset":
        raise ValueError("sitemap : urlset attendu")
    resultat = {}
    for item in racine.findall(NS + "url"):
        url = (item.findtext(NS + "loc") or "").strip()
        p = urlsplit(url)
        if p.scheme != "https" or p.netloc != "guide-assurance.ch" or not p.path.endswith("/") or p.query or p.fragment:
            raise ValueError(f"adresse invalide : {url}")
        if url in resultat:
            raise ValueError(f"adresse en double : {url}")
        liens = [(l.get("hreflang"), l.get("href")) for l in item.findall(XHTML + "link") if l.get("rel") == "alternate"]
        if len(dict(liens)) != len(liens):
            raise ValueError(f"hreflang en double : {url}")
        resultat[url] = ((item.findtext(NS + "lastmod") or "").strip(), dict(liens))
    if not resultat:
        raise ValueError("sitemap vide")
    return resultat


class Tete(HTMLParser):
    def __init__(self, html):
        super().__init__(convert_charrefs=True)
        self.dans_tete = False
        self.canonicals, self.alternates, self.robots = [], [], []
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "head":
            self.dans_tete = True
        if tag == "meta" and (a.get("name") or "").lower() in (
                "robots", "googlebot", "googlebot-news", "bingbot", "yandex", "gptbot", "oai-searchbot", "claudebot", "perplexitybot"):
            self.robots.append(a.get("content") or "")
        if tag == "link" and self.dans_tete:
            rel = (a.get("rel") or "").lower().split()
            if "canonical" in rel:
                self.canonicals.append(a.get("href"))
            if "alternate" in rel and a.get("hreflang"):
                self.alternates.append((a["hreflang"], a.get("href")))

    def handle_endtag(self, tag):
        if tag == "head":
            self.dans_tete = False


class SansRedirection(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def obtenir(url):
    """Réessai borné des seules erreurs réseau/temporaires, jamais les 301/404."""
    for i in range(2):
        try:
            req = Request(url, headers={"User-Agent": "GuideAssurance-DeploymentCheck/1.0", "Cache-Control": "no-cache"})
            with build_opener(SansRedirection()).open(req, timeout=15) as rep:
                if rep.status != 200 or rep.geturl() != url:
                    raise ValueError(f"HTTP {rep.status} ou URL différente")
                contenu = rep.read(4 * 1024 * 1024 + 1)
                if len(contenu) > 4 * 1024 * 1024:
                    raise ValueError("réponse > 4 Mio")
                return rep.headers, contenu
        except HTTPError as exc:
            if i or exc.code not in (429, 500, 502, 503, 504):
                raise ValueError(f"HTTP {exc.code}") from exc
        except (URLError, TimeoutError, OSError, HTTPException):
            if i:
                raise
        time.sleep(1)


def page(url, attendu, fetch=obtenir, privee=False):
    headers, contenu = fetch(url)
    if headers.get_content_type() != "text/html":
        raise ValueError("Content-Type différent de text/html")
    tete = Tete(contenu.decode("utf-8"))
    bloquee = any(bloque(c) for c in tete.robots + headers.get_all("X-Robots-Tag", []))
    if privee:
        if not bloquee:
            raise ValueError("noindex absent sur page non destinée à la recherche")
        return
    if bloquee:
        raise ValueError("noindex/none dans le HTML ou X-Robots-Tag")
    if tete.canonicals != [url]:
        raise ValueError(f"canonical différent : {tete.canonicals}")
    if len(dict(tete.alternates)) != len(tete.alternates) or dict(tete.alternates) != attendu[1]:
        raise ValueError("hreflang différent du sitemap")


def verifier(out, fetch=obtenir):
    attendu = plan((out / "sitemap.xml").read_bytes())
    _, reel = fetch(SITE + "/sitemap.xml")
    if plan(reel) != attendu:
        raise ValueError("sitemap servi différent du build (URL, lastmod ou hreflang)")
    _, reel = fetch(SITE + "/robots.txt")
    texte = reel.decode("utf-8")
    if texte.splitlines() != (out / "robots.txt").read_text().splitlines():
        raise ValueError("robots.txt servi différent du build")
    robots = RobotFileParser()
    robots.parse(texte.splitlines())
    if SITE + "/sitemap.xml" not in (robots.site_maps() or []):
        raise ValueError("sitemap absent de robots.txt")

    def controle(url):
        try:
            for agent in ("Googlebot", "Bingbot", "OAI-SearchBot", "ClaudeBot"):
                if not autorise(texte, agent, url):
                    raise ValueError(f"robots.txt interdit {agent}")
            page(url, attendu[url], fetch)
            return None
        except Exception as exc:
            return f"{url} : {exc}"

    with ThreadPoolExecutor(max_workers=4) as pool:
        erreurs = [e for e in pool.map(controle, sorted(attendu)) if e]
    for path in PROTEGEES:
        try:
            page(SITE + path, None, fetch, privee=True)
        except Exception as exc:
            erreurs.append(f"{path} : {exc}")
    if erreurs:
        raise ValueError("\n".join(erreurs))
    return len(attendu)


if __name__ == "__main__":
    try:
        n = verifier(Path(sys.argv[1]))
        print(f"Indexabilité en ligne : {n} URL publiques, robots.txt, sitemap et {len(PROTEGEES)} pages noindex contrôlés. Aucun obstacle détecté (hors état Google).")
    except Exception as exc:
        print(f"ÉCHEC contrôle d'indexabilité en ligne : {exc}", file=sys.stderr)
        sys.exit(1)
