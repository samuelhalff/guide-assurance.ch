# Journal SEO

## 26.11.2026

Site lancé le 22.11 : peu de données, les décisions portent sur la découverte des pages et la fiabilité des publications.

| Changement | Commit | Motif |
|---|---|---|
| « Outils liés » des pages 3e pilier, assurance maladie et primes (FR/EN) : historique des taux 3a, économie d'impôt par commune, baromètre, primes par région, chiffres clés. Accueil : taux de libre passage et actualités. | `17a8d44` | Pages à données encore inconnues de Google : elles sont désormais liées depuis les piliers. Ce sont aussi les pages les plus citables. |
| Actualité « Versement 3a : montants maximaux et déduction fiscale 2026 » (FR/EN), produite par le pipeline (option `--mois`, sources OFAS et État de Genève), corrigée après vérification : plafond de 36 288 CHF réservé aux personnes sans caisse de pension, versement crédité au plus tard le 31.12, relevé de taux daté. | `331544e`, `a3a2b85`, `176bc69` | Échéance du 31 décembre ; le texte généré contenait des erreurs factuelles. |
| `_refresh.yml` : `DRY_RUN=false` remplacé par `REFRESH_DRY_RUN`. | `176bc69` | `deploy-site.sh` prenait toute valeur non vide pour un essai : depuis le 24.11, les publications automatiques étaient committées sans être déployées. |
| 36 pages vues en `noindex` par Google le 22.11 : aucun changement. | — | Vues avant le lancement ; toutes en `index, follow` aujourd'hui, sitemap resoumis. |

Mesure : aucune page du sitemap en noindex périmé, indexation des pages à données, pages d'entrée et canaux dans PostHog.
# 29 novembre 2026 — Données structurées des jeux de données

Search Console confirme sur les comparateurs FR et EN une description absente dans le `Dataset` source OFSP, un auteur non résolu pour notre jeu et des champs auteur/éditeur incomplets dans la source. L’inspection du 29 novembre porte sur les explorations Google du 28 novembre ; ce sont des défauts vérifiés, pas une hypothèse de classement.

Correction : description et auteur explicites de la source, type `Organization` reconnu pour l’OFSP, et définition des organisations dans chaque graphe de page qui les référence. Même défaut corrigé dans la source des primes UE/AELE. Aucun chiffre, offre ou contenu éditorial modifié. Les droits des sources restent ceux déjà documentés ; aucune licence inventée pour supprimer un avertissement facultatif.

Un contrôle du HTML généré examine tous les `Dataset`, y compris ceux imbriqués : nom, description de 50 à 5 000 caractères, auteur nommé et résolu dans la page, et éditeur valide s’il existe. Il reproduit 68 défauts sur le HTML antérieur, puis les deux sources incomplètes des pages UE/AELE au premier rebuild. La disparition des alertes Google reste à confirmer après une exploration postérieure à la mise en ligne.

L’inspection complète des 136 URLs signale aussi un type invalide pour `includedInDataCatalog` sur dix pages du baromètre déjà explorées. La référence pointait vers notre `WebSite`, pas un `DataCatalog`. Cette déclaration facultative incorrecte est retirée ; les auteurs, sources, descriptions et liens des jeux restent présents. Le contrôle HTML reproduit le défaut sur les quatorze pages FR/EN du baromètre et le bloque désormais.

## 22.12.2026

| Changement | Commit | Motif |
|---|---|---|
| Page LAA entreprise (FR/EN), section « Ce que cette page ne couvre pas » : un paragraphe sur la solvabilité des employeurs, avec le chiffre OFS des faillites d’entreprises 2025 (communiqué du 21.05.2026, ajouté aux sources) et un lien contextuel vers l’étude de Justeo sur le secteur fiduciaire suisse, présenté sans mention de l’éditeur (décision Sam du 22.12.2026). `updated` inchangé : le fond LAA n’a pas changé. | (cette PR) | Lien éditorial unique par langue, ancre descriptive ; à mesurer sur 4 à 6 semaines. |

## 25.12.2026 — Revue visiteurs v2, modifications locales FR et EN

Objectif principal du parcours LAMal : permettre la comparaison libre, puis faciliter une demande de rappel éclairée pour les personnes qui habitent en Suisse. Les trois revues initiales donnent 7,9/10. Aucun nouveau score mesuré.

| Page source | Action ou ancre | Cible | Position |
|---|---|---|---|
| Accueil | Profil des offres visible, source des contrats de protection juridique, dates de résiliation avant l’exemple LCA | Comparatif de garanties et lettre | Non relevée |
| Accueil | Estimer mon subside et ma prime nette | Subsides, puis rappel facultatif sous les primes cantonales | Non relevée |
| Comparateur | Estimer mon subside et ma prime nette, demander un rappel | Subsides et formulaire court, distinct du rappel avec profil | Non relevée |
| Subsides | Accès aux six cantons, rappel après estimation uniquement | Barèmes ou information pour le Valais | Non relevée |
| Guide frontalier | Source à côté des 13 assureurs, description raccourcie | Rapport OFSP lu le 24.11.2026 | Non relevée |
| Simulateur frontalier | Réserve française avant les champs, confidentialité dépliable et sources communes au HTML et au JSON-LD | Rapport OFSP, données ouvertes et bases légales | Non relevée |
| Taux 3a | Navigation par produit, description et renvoi de la FAQ aux frais | Comptes et titres | Non relevée |
| Actualités | Comparer les primes et consulter les taux 3a | Comparateur et taux 3a | Non relevée |
| Demande | Conditions dès le premier écran, exploration des formulaires publics pour lecture de noindex | Formulaires FR et EN | Non relevée |

Les guides et les comparatifs concernés gardent leurs appels dans le contenu pour éviter les superpositions. Le menu et l’assistant chargent leur panneau à la demande. Les exemples restent près du calcul ou des résultats pour laisser les premiers champs accessibles. Questions et consentements partagés inchangés. Aucune publication. Après mise en ligne, suivre les demandes sur quatre à six semaines.

## 25.12.2026 — Revue visiteurs v2, série after4, FR et EN

Les trois rapports fournis donnent 8,2, 8,1 et 8,1 sur 10, soit une médiane de 8,1 avant ces retouches. Aucun nouveau score. Objectif du parcours santé : comparer librement, puis permettre aux résidents suisses de choisir le niveau de détail d’une demande de rappel.

| Page source | Action ou ancre | Cible | Position |
|---|---|---|---|
| Accueil | Demander un rappel en 3 étapes ou utiliser le formulaire court | Demande et rappel, FR et EN | Non relevée |
| Accueil | Échéance 3a près des situations, revenu imposable, légendes et dates des primes, explications des outils repliables | Circulaire 18a et outils existants | Non relevée |
| Comparateur | Fourchette issue des sept régions de référence, choix du parcours de rappel, chargement du formulaire intégré avec les résultats | Demande et rappel | Non relevée |
| Subsides | Source de la prime par défaut, limites filtrables à Genève et Neuchâtel, date du constat valaisan dans la FAQ | Tableau OFSP relevé le 22.11.2026 | Non relevée |
| Subsides | Rappel facultatif après les barèmes, en complément de l’appel après calcul | Demande, sans revenu ni résultat | Non relevée |
| Guides santé et frontaliers | Séparer dans les données structurées la transmission de la demande et le rappel du courtier | Service d’information | Non relevée |
| Simulateur frontalier | Droit d’option avant saisie, composition du foyer, accès au résultat, source du plafond annuel | Arrêté français du 18.11.2026, art. 1, JORF du 28.11.2026 | Non relevée |
| Guide 3a | Date, fourchette et taux repris issus du relevé hebdomadaire | Comparaison des taux 3a | Non relevée |
| Taux 3a | Effectif réel à la médiane, distinction entre gratuité et prix inconnu, détails repliables, tri des offres incomplètes dans llms.txt | Documents des fournisseurs | Non relevée |
| Méthodologie FR et EN | Plafond 2027 publié et hypothèses de calcul de la cotisation | [Arrêté du 18 novembre 2026, art. 1](https://www.legifrance.gouv.fr/jorf/article_jo/JORFARTI000055159299) | Non relevée |
| Outils et chiffres FR et EN | Décompte des comptes sous la médiane, à la médiane et au-dessus, partagé avec la FAQ | Dernier relevé des taux 3a | Non relevée |

Le plafond français 2027 est publié. L’application en 2027 du taux et de la déduction décrits par l’Urssaf pour 2026 reste une hypothèse. Le montant du simulateur reste inchangé. Aucun nouveau chiffre de performance, aucune publication. Après mise en ligne, suivre les demandes sur quatre à six semaines.

## 26.12.2026 — Frontaliers et observatoire des primes, FR et EN

Travail local, non publié. Le guide précise le droit d’option, le terme « CMU » et la PUMa, le formulaire S1 et le rôle de l’OVAM. Le simulateur illustre cinq foyers avec son propre moteur. Les hypothèses françaises 2027 restent signalées comme provisoires. Les titres et H1 des pages existantes sont conservés pendant la période d’observation de six semaines.

| Page source, FR et équivalent EN | Ancre ou action | Cible FR et équivalent EN | Position |
|---|---|---|---|
| Guide frontaliers | Cinq exemples de foyers | /donnees/#frontaliers | Non relevée |
| Simulateur frontalier | Télécharger les exemples et consulter les sources | /donnees/#frontaliers | Non relevée |
| Primes UE/AELE | Écarts avec et sans accidents et médianes par pays | /donnees/#primes-ue | Non relevée |
| Baromètres Genève et Vaud | Voir les exemples de primes pour les frontaliers | /donnees/#frontaliers | Non relevée |
| Observatoire /donnees/ et /en/data/ | Méthodes, sources et fichiers CSV et JSON | Sept jeux de données, dont quatre séries existantes | Nouvelle page |

Le catalogue décrit les simulations, les primes par pays et par canton, les régions de primes, les économies fiscales par commune, l’historique et les archives des taux 3a. Les exports précisent la couverture partielle de Berne et distinguent les taux vérifiés des valeurs reprises. Les montants 3a sont arrondis au franc dans le texte et conservés au centime dans les tableaux détaillés. Les contrôles portent sur les fichiers servis, les médianes et la cohérence entre tableaux, descriptions et FAQ.

Après publication, vérifier l’indexation puis comparer les requêtes hors marque, les citations avec lien et les visites vers le simulateur après quatre à six semaines. Aucune prise de contact externe.

### Dernière passe du 26.12.2026

| Page source, FR et EN | Ancre ou action | Cible | Position |
|---|---|---|---|
| Outils et chiffres, pied de page | Données et méthodes de calcul | /donnees/ et /en/data/ | Nouvelle page |
| Guide frontaliers | Faire valider son choix et envoyer le formulaire | CLEISS, SAM et OVAM | Non relevée |
| Simulateur | Cinq exemples sans saisie et démarches | Exemples sur la page, guide frontaliers | Non relevée |
| Observatoire | Comparer les coûts de son foyer | Simulateur et sources des sept séries | Nouvelle page |

Le guide traite la démarche administrative. Le simulateur compare les coûts selon la composition du foyer. Les dates de référence des séries sont distinctes de la mise à jour éditoriale. Contrôler les téléchargements à chaque déploiement.

## 28.12.2026 — Assurance choses (FR/EN) et clarté du rappel LAMal

Une seule page éditoriale rafraîchie : /entreprises/assurance-choses/ et sa traduction /en/business/property-insurance/. Signal GSC initial : requête « assurance choses entreprise », 5 impressions, position moyenne 13 (19–25 décembre). Échantillon trop faible pour inférer un effet. Titre, H1, URL et maillage conservés.

Le bloc de rappel distingue les pièces utiles pour obtenir une offre des informations nécessaires à la prise de contact. La FAQ de sous-assurance précise le prorata et la possibilité d'une convention contraire (art. 51a al. 2 LCA). La résiliation après sinistre est précisée pour le dommage partiel (art. 42 al. 1 LCA) ; l'ECA Vaud confirme la couverture incendie et éléments naturels. Sources ajoutées. Pas de nouvelle affirmation sur le Jura bernois sans vérification.

Correctif transversal de transparence : le bloc du comparateur LAMal indique que le filtre de modèle et la caisse actuelle ne sont pas transmis. Contrat de demande, données transmises, règles de résidence et consentements inchangés. Les événements navigateur ne prouvent pas à eux seuls la réception d'une demande côté serveur.

Suivi à 4–6 semaines : impressions, clics et demandes réelles, sans extrapoler de cet échantillon. Aucune action externe.

Correction fonctionnelle complémentaire : si Turnstile échoue au chargement, le visiteur peut relancer la vérification sans perdre ses saisies. Les jetons restent obligatoires ; aucune demande fictive envoyée. L'incidence de ce défaut en production n'est pas mesurée.

## 28.12.2026 — Indexabilité réelle et assistant

Relevé de départ (Search Console à 06:19 UTC) : 95/140 URLs indexées ; les 35 anciennes exclusions noindex ont toutes leur dernier crawl au 22.11, 7 URLs inconnues et 3 découvertes non indexées. Aucun décalage canonical. Les contrôles locaux couvrent le HTML ; le contrôle de déploiement vérifie désormais sur toutes les URLs publiques le statut HTTP 200 direct, les directives robots du HTML et du proxy, canonical et hreflang, ainsi que l'identité du sitemap et robots.txt avec le build. Les formulaires et widgets échantillonnés doivent toujours rester noindex. Ce contrôle ne mesure pas l'indexation Google.

Maillage ciblé, une page existante FR/EN déjà indexée (primes par région) : liens contextuels vers les six baromètres cantonaux, dont Genève et Neuchâtel (inconnus de Google en FR). Les liens distinguent les statistiques des offres par région de l'évolution annuelle de la prime moyenne cantonale. Pas de nouveau titre, URL, contenu chiffré ni date de fraîcheur artificielle.

L'assistant conserve la question en attente de vérification, refuse d'envoyer sans jeton configuré/session et écarte les réponses incomplètes ; les messages ne passent pas au courtier, le sujet de rappel déduit est affiché avant l'envoi. La politique de confidentialité FR/EN a été alignée. Pas de modification des règles de résidence ni du contrat privé. Vérification du trafic et des demandes à 4–6 semaines, sans attribuer causalement un mouvement de position au seul maillage.
