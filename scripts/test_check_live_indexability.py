import unittest
from email.message import Message
from pathlib import Path
from tempfile import TemporaryDirectory
from check_live_indexability import SITE, PROTEGEES, page, verifier, plan, autorise

URL = SITE + "/"
PLAN = f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>{URL}</loc><lastmod>2026-12-28</lastmod></url></urlset>'
ROBOTS = f"User-agent: *\nAllow: /\nSitemap: {SITE}/sitemap.xml\n"
HTML = f'<html><head><link rel="canonical" href="{URL}"></head></html>'


def reponse(html, directive=None, content_type="text/html"):
    h = Message()
    h.add_header("Content-Type", content_type)
    if directive:
        h.add_header("X-Robots-Tag", directive)
    return h, html.encode()


class TestIndexabilite(unittest.TestCase):
    def test_page(self):
        for html, directive in ((HTML, "googlebot: noindex"), (HTML, "none"), (HTML.replace("</head>", '<meta name="googlebot" content="none"></head>'), None), (HTML.replace(URL, SITE + "/autre/"), None)):
            with self.subTest(html=html, directive=directive), self.assertRaises(ValueError):
                page(URL, ("", {}), lambda _: reponse(html, directive))
        page(URL, ("", {}), lambda _: reponse(HTML))
        for directive in ("max-image-preview:none", "googlebot: max-image-preview: none"):
            page(URL, ("", {}), lambda _: reponse(HTML, directive))
        with self.assertRaises(ValueError):
            page(URL, ("", {}), lambda _: reponse(HTML, "googlebot:noindex, max-image-preview:none"))
        page(URL, None, lambda _: reponse(HTML, "noindex"), privee=True)
        with self.assertRaises(ValueError):
            page(URL, None, lambda _: reponse(HTML), privee=True)

    def test_robots(self):
        r = "User-agent: *\nAllow: /\nDisallow: /3e-pilier/\nAllow: /3e-pilier/public/\nDisallow: /*private/$\n"
        self.assertFalse(autorise(r, "Googlebot", SITE + "/3e-pilier/"))
        self.assertTrue(autorise(r, "Googlebot", SITE + "/3e-pilier/public/"))
        self.assertFalse(autorise(r, "Googlebot", SITE + "/a/private/"))
        self.assertTrue(autorise(r, "Googlebot", SITE + "/a/private/extra/"))
        self.assertTrue(autorise(r + "Allow: /3e-pilier/\n", "Googlebot", SITE + "/3e-pilier/"))
        self.assertTrue(autorise(r + "User-agent: Googlebot\nAllow: /\n", "Googlebot", SITE + "/3e-pilier/"))
        self.assertFalse(autorise(r + "User-agent: Googlebot\nDisallow: /\n", "Googlebot", SITE + "/"))
        self.assertFalse(autorise(r + "User-agent: Googlebot\nAllow: /\nUser-agent: Googlebot\nDisallow: /3e-pilier/\n", "Googlebot", SITE + "/3e-pilier/"))

    def test_sitemap(self):
        with self.assertRaises(ValueError):
            plan(PLAN.replace("</urlset>", "<url><loc>" + URL + "</loc></url></urlset>"))

    def test_verifier(self):
        with TemporaryDirectory() as d:
            out = Path(d)
            (out / "sitemap.xml").write_text(PLAN)
            (out / "robots.txt").write_text(ROBOTS)
            def fetch(url):
                if url.endswith("/sitemap.xml"):
                    return reponse(PLAN)
                if url.endswith("/robots.txt"):
                    return reponse(ROBOTS)
                if any(url == SITE + p for p in PROTEGEES):
                    return reponse(HTML, "noindex")
                return reponse(HTML)
            self.assertEqual(verifier(out, fetch), 1)
            with self.assertRaisesRegex(ValueError, "robots.txt servi différent"):
                verifier(out, lambda u: reponse(ROBOTS.replace("Allow", "Disallow")) if u.endswith("robots.txt") else fetch(u))
            with self.assertRaisesRegex(ValueError, "sitemap servi différent"):
                verifier(out, lambda u: reponse(PLAN.replace("2026-12-28", "2026-12-27")) if u.endswith("sitemap.xml") else fetch(u))
            with self.assertRaisesRegex(ValueError, "noindex"):
                verifier(out, lambda u: reponse(HTML, "noindex") if u == URL else fetch(u))


if __name__ == "__main__":
    unittest.main()
