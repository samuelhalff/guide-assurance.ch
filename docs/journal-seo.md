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
