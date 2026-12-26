import { abs } from "@/lib/site";
import { DATE_PAGE } from "@/lib/donnees";

/* Données structurées de l'accueil, reprises de mockups/v2/index.html (entités communes : organisation, éditeur, site). */
export const jsonLdAccueil = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": abs("/#organization"),
      "name": "Guide Assurance",
      "alternateName": "guide-assurance.ch",
      "url": abs("/"),
      "logo": {
        "@type": "ImageObject",
        "@id": abs("/#logo"),
        "url": abs("/logo-512.png"),
        "width": 512,
        "height": 512
      },
      "description": "Guide Assurance explique les assurances en Suisse romande à partir des données officielles et compare les primes LAMal sans recommander d'assureur.",
      "parentOrganization": {
        "@id": abs("/#west-bay-sa")
      },
      "publishingPrinciples": abs("/methodologie/"),
      "correctionsPolicy": abs("/methodologie/#corrections"),
      "ownershipFundingInfo": abs("/independance/"),
      "knowsLanguage": [
        "fr",
        "en"
      ],
      "areaServed": {
        "@type": "Country",
        "name": "Suisse"
      }
    },
    {
      "@type": "Organization",
      "@id": abs("/#west-bay-sa"),
      "name": "West Bay SA",
      "legalName": "West Bay SA",
      "identifier": {
        "@type": "PropertyValue",
        "propertyID": "CHE-UID",
        "value": "CHE-107.892.984"
      },
      "address": {
        "@type": "PostalAddress",
        "addressLocality": "Genthod",
        "addressRegion": "GE",
        "addressCountry": "CH"
      },
      "sameAs": [
        "https://www.zefix.ch/fr/search/entity/list/firm/3858"
      ]
    },
    {
      "@type": "WebSite",
      "@id": abs("/#website"),
      "url": abs("/"),
      "name": "Guide Assurance",
      "inLanguage": [
        "fr-CH",
        "en"
      ],
      "publisher": {
        "@id": abs("/#organization")
      }
    },
    {
      "@type": "WebPage",
      "@id": abs("/#webpage"),
      "url": abs("/"),
      "name": "Assurances en Suisse romande : guides 2027 | Guide Assurance",
      "description": "Des guides datés et des outils gratuits, fondés sur les données officielles, sur l’assurance maladie, les frontaliers, les nouveaux arrivants et le 3e pilier.",
      "inLanguage": "fr-CH",
      "isPartOf": {
        "@id": abs("/#website")
      },
      "about": {
        "@id": abs("/#organization")
      },
      "publisher": {
        "@id": abs("/#organization")
      },
      "dateModified": DATE_PAGE.accueil
    }
  ]
} as const;
