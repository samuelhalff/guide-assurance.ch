/* Frontaliers France → Suisse : assurance maladie française (cotisation Urssaf) ou LAMal.
   Fonctions pures, testées par tests/frontaliers.test.mts. Sources vérifiées le 22.11.2026, revérifiées le 23.11.2026 :
   - Urssaf, « Travail en Suisse : déclarer vos revenus » (MAJ 24.09.2026) : 8 % × (revenus N−2 − 25 % du PASS), arrondis à l'euro,
     proratisation au nombre de jours, taxation d'office sur 5 PASS, majoration de 10 % en cas de déclaration tardive ;
   - calcul aligné sur le simulateur public Urssaf (betagouv/mon-entreprise, contextes/frontalier-suisse/domaine/cotisation.ts) ;
   - PASS 2026 : 48 060 € (arrêté du 22.12.2025, JO du 23.12.2025) ; PASS 2027 : 48 900 € (annonce BOSS du 16.10.2026, arrêté
     pas encore au JO le 23.11.2026) ; LFSS 2027 adoptée par le Sénat en 1re lecture le 18.11.2026, sans changement de
     l'art. L.380-3-1 CSS (taux 8 %, abattement 25 % du PASS), non promulguée le 23.11.2026 ;
   - déclaration individuelle (par frontalier), revenus du patrimoine compris (Cass. civ. 2e, 25.09.2025, n° 22-24.634) ;
   - OFSP, primes 2027 des résidents UE (Prämien_EU) ; art. 101a et 103, al. 7, OAMal (franchise de 300 CHF seulement). */
export const PASS: Record<number, number> = { 2018: 39732, 2024: 46368, 2025: 47100, 2026: 48060, 2027: 48900 };
export const TAUX: Record<number, number> = { 2018: 0.08, 2024: 0.08, 2025: 0.08, 2026: 0.08, 2027: 0.08 };
/* Ce qui n'est pas encore confirmé par un texte publié, à revérifier avant la mise en ligne */
export const PROVISOIRE: Record<number, string[]> = { 2027: ['taux 2027 non confirmé tant que la LFSS 2027 n’est pas votée', 'PASS 2027 annoncé, arrêté à paraître'] };
/* Date de la dernière vérification des chiffres provisoires (voir l'en-tête), affichée à côté du simulateur et du résultat. */
export const PROVISOIRE_VERIFIE_LE = "2026-11-23";

export type Cotisation = { base: number; abattement: number; taux: number; cotisation: number; annuelle: number; mensuelle: number; jours: number; provisoire: string[] };

/* Cotisation maladie annuelle d'un frontalier, en euros.
   assiette : salaires + autres revenus déclarés à l'Urssaf pour l'année N−2 (€) ; jours : jours d'affiliation dans l'année ;
   tardif : déclaration faite après une taxation d'office (+10 %) ; office : taxation d'office (5 PASS). */
export function cotisationFR(assiette: number, annee: number, o: { jours?: number; tardif?: boolean; office?: boolean } = {}): Cotisation {
  if (!PASS[annee]) throw new Error('Année non prise en charge : ' + annee);
  const base = o.office ? 5 * PASS[annee] : Math.round((assiette || 0) * (o.tardif ? 1.1 : 1));
  const abattement = Math.round(0.25 * PASS[annee]);
  const net = Math.max(0, base - abattement);
  const annuelle = Math.round(net * TAUX[annee]);
  /* Comme le simulateur Urssaf : cotisation annuelle arrondie, puis prorata de ce montant arrondi (365 ou 366 jours) */
  const jAn = (Date.UTC(annee + 1, 0, 1) - Date.UTC(annee, 0, 1)) / 864e5;
  const jours = o.jours && o.jours < jAn ? o.jours : jAn;
  return {
    base, abattement, taux: TAUX[annee],
    cotisation: jours === jAn ? annuelle : Math.round((annuelle * jours) / jAn),
    annuelle, mensuelle: Math.round(annuelle / 12), jours, provisoire: PROVISOIRE[annee] || [],
  };
}

export type Classe = 'enfant' | 'jeune' | 'adulte';
/* Classe d'âge LAMal pour l'année de prime : enfant jusqu'à 18 ans, jeune adulte de 19 à 25 ans, adulte dès 26 ans. */
export function classe(anneeNaissance: number, anneePrime: number): Classe {
  const age = anneePrime - anneeNaissance;
  return age <= 18 ? 'enfant' : age <= 25 ? 'jeune' : 'adulte';
}

type Prime = { avec: number; sans: number };
export type Assureur = { no: number; nom: string; adulte: Prime; jeune: Prime; enfant: Prime };
export type DonneesPrimes = { assureurs: Assureur[]; source?: string };
export type Personne = { classe: Classe; accident: boolean };
export type LigneLamal = { no: number; nom: string; mensuel: number; annuel: number };

/* Primes LAMal du foyer chez chaque assureur, en CHF par mois.
   Toute la famille doit être assurée chez le même assureur (option LAMal), d'où un total par assureur. */
export function lamalFoyer(data: DonneesPrimes, personnes: Personne[]) {
  const liste: LigneLamal[] = data.assureurs.map((a) => {
    let mensuel = 0;
    personnes.forEach((p) => { mensuel += a[p.classe][p.accident ? 'avec' : 'sans']; });
    mensuel = Math.round(mensuel * 100) / 100;
    return { no: a.no, nom: a.nom, mensuel, annuel: Math.round(mensuel * 12 * 100) / 100 };
  });
  liste.sort((x, y) => x.mensuel - y.mensuel || x.nom.localeCompare(y.nom, 'fr'));
  const m = liste.map((x) => x.mensuel), n = m.length;
  const med = n % 2 ? m[(n - 1) / 2] : (m[n / 2 - 1] + m[n / 2]) / 2;
  return { liste, min: m[0], mediane: Math.round(med * 100) / 100, max: m[n - 1] };
}

export type StatutConjoint = 'aucun' | 'sans' | 'france' | 'suisse';
export type Revenu = { naissance: number; assiette?: number; autres?: number; moinsDe8h?: boolean };
export type Foyer = {
  annee: number; tauxEurChf: number; frontalier: Revenu;
  conjoint?: { statut: StatutConjoint } & Partial<Revenu>; enfants?: number[];
};
/* hors : adulte dont l'affiliation dépend d'une situation que le simulateur ne calcule pas (à son compte, chômage, retraite). */
export type Role = 'frontalier' | 'proche' | 'france' | 'hors';
export type Membre = { qui: string; classe: Classe; role: Role; accident?: boolean; assiette?: number };

/* Foyer décrit personne par personne, comme dans le comparateur de primes.
   La première personne est le frontalier qui fait le choix ; les autres adultes ont une situation, les enfants seulement
   une année de naissance. revenu : revenus de l'année N−2 déclarés à l'Urssaf (€), pour les frontaliers seulement. */
export type Situation = 'suisse' | 'sans' | 'france' | 'autre';
export type PersonneFoyer = { naissance: number; enfant?: boolean; situation?: Situation; revenu?: number; moinsDe8h?: boolean };
export type FoyerPersonnes = { annee: number; tauxEurChf: number; personnes: PersonneFoyer[] };

/* Qualification du foyer (art. 32 du règlement CE 883/2004 ; OFSP ; CLEISS) :
   - le frontalier choisit son système ; ses proches SANS activité le suivent ;
   - adulte qui travaille en France : il relève du régime français, et les enfants y sont rattachés en priorité ;
   - autre adulte frontalier : il a son propre droit d'option ; le simulateur suppose la même option pour tous.
   Qui : « Vous », « Adulte N », « Enfant N » (numérotation par catégorie, traduite par l'interface). */
export function membresFoyer(ps: PersonneFoyer[], annee: number): Membre[] {
  const adultes = ps.filter((p, i) => i === 0 || !p.enfant);
  const franceAdulte = adultes.some((p, i) => i > 0 && p.situation === 'france');
  let na = 1, ne = 0;
  return ps.map((p, i) => {
    const cl = classe(p.naissance, annee);
    if (i > 0 && p.enfant) {
      ne++;
      return { qui: 'Enfant ' + ne, classe: cl, role: franceAdulte ? 'france' : 'proche', accident: true };
    }
    const qui = i === 0 ? 'Vous' : 'Adulte ' + ++na;
    const st: Situation = i === 0 ? 'suisse' : p.situation ?? 'sans';
    if (st === 'suisse') return { qui, classe: cl, role: 'frontalier', accident: !!p.moinsDe8h, assiette: Math.max(0, p.revenu || 0) };
    if (st === 'france') return { qui, classe: cl, role: 'france' };
    if (st === 'autre') return { qui, classe: cl, role: 'hors' };
    return { qui, classe: cl, role: 'proche', accident: true };
  });
}

/* Ancienne saisie (vous, conjoint, enfants), gardée pour les tests : traduite en personnes. */
export function foyer(f: Foyer): Membre[] {
  return membresFoyer(versPersonnes(f), f.annee).map((m) => (m.qui === 'Adulte 2' ? { ...m, qui: 'Votre conjoint' } : m));
}
function versPersonnes(f: Foyer): PersonneFoyer[] {
  const cj = f.conjoint || { statut: 'aucun' as const };
  const ps: PersonneFoyer[] = [{ naissance: f.frontalier.naissance, revenu: (f.frontalier.assiette || 0) + (f.frontalier.autres || 0), moinsDe8h: f.frontalier.moinsDe8h }];
  if (cj.statut !== 'aucun') ps.push({ naissance: cj.naissance!, situation: cj.statut, revenu: (cj.assiette || 0) + (cj.autres || 0), moinsDe8h: cj.moinsDe8h });
  (f.enfants || []).forEach((n) => ps.push({ naissance: n, enfant: true }));
  return ps;
}

/* Saisie complète exigée : chaque frontalier a un revenu donné (zéro compris, jamais un champ vide pris pour zéro)
   et le taux de change est un nombre positif. Sinon, aucun résultat : un revenu manquant peut inverser la comparaison. */
export function comparerFoyer(data: DonneesPrimes, f: FoyerPersonnes) {
  if (!(f.tauxEurChf > 0) || !Number.isFinite(f.tauxEurChf)) throw new Error('Taux de change manquant ou invalide');
  f.personnes.forEach((p, i) => {
    if (!Number.isInteger(p.naissance)) throw new Error('Année de naissance manquante : personne ' + (i + 1));
    const frontalier = i === 0 || (!p.enfant && (p.situation ?? 'sans') === 'suisse');
    if (frontalier && (p.revenu === undefined || !Number.isFinite(p.revenu))) throw new Error('Revenu manquant : personne ' + (i + 1));
  });
  return comparerMembres(data, membresFoyer(f.personnes, f.annee), f.annee, f.tauxEurChf);
}

/* ===== Saisie du simulateur (texte brut des champs) =====
   Un champ vide n'est jamais un zéro : « 0 » est un revenu nul déclaré, « » un revenu pas encore donné.
   Formats admis, et eux seuls : chiffres, groupes de milliers séparés par une espace ou une apostrophe (60 000, 60'000,
   60’000), puis une virgule ou un point et une ou deux décimales (30000,50 ; 30'000.50). Toute autre saisie (60.000,
   30000-50, 30 000 + 500, 1,234,567, CHF 55000) est refusée telle quelle, jamais réinterprétée. */
const RE_MONTANT = /^(?:\d{1,3}(?:[ \u00a0\u202f'\u2019]\d{3})+|\d+)(?:[.,](\d{1,2}))?$/;
/* La saisie est jugée entière, telle que tapée : jamais tronquée ni filtrée avant (une suite « + 500 » derrière un montant
   valide fait refuser le tout). */
export function lireMontant(s: string): number | null {
  const brut = String(s).trim();
  const m = RE_MONTANT.exec(brut);
  if (!m) return null;
  const v = parseFloat(brut.replace(/[ \u00a0\u202f'\u2019]/g, '').replace(',', '.'));
  return Number.isFinite(v) ? v : null;
}
/* Taux de change : francs pour un euro, règle propre (un chiffre, puis jusqu'à quatre décimales après une virgule ou un
   point : 0,93 ; 0.9351), bornes larges 0,5 à 2. */
export function lireTaux(s: string): number | null {
  const m = /^\d(?:[.,]\d{1,4})?$/.exec(String(s).trim());
  const v = m ? parseFloat(m[0].replace(',', '.')) : null;
  return v !== null && v >= 0.5 && v <= 2 ? v : null;
}
export type SaisiePersonne = { id: number; enfant: boolean; naissance: string; situation: Situation; revenu: string; moinsDe8h: boolean };
export type Manque = { id: number | null; champ: 'naissance' | 'revenu' | 'taux' };
/* Champs à compléter, dans l'ordre de l'écran, et le foyer prêt pour comparerFoyer quand il ne manque rien. */
export function validerSaisie(ps: SaisiePersonne[], tx: string, annee: number): { foyer: FoyerPersonnes | null; manques: Manque[] } {
  const manques: Manque[] = [];
  const personnes: PersonneFoyer[] = [];
  ps.forEach((p, i) => {
    const n = /^\d{4}$/.test(p.naissance) ? parseInt(p.naissance, 10) : NaN;
    if (!(n >= annee - 120 && n <= annee)) manques.push({ id: p.id, champ: 'naissance' });
    const frontalier = i === 0 || (!p.enfant && p.situation === 'suisse');
    const revenu = frontalier ? lireMontant(p.revenu) : null;
    if (frontalier && revenu === null) manques.push({ id: p.id, champ: 'revenu' });
    personnes.push({ naissance: n, enfant: i > 0 && p.enfant, situation: p.situation, ...(frontalier && revenu !== null ? { revenu } : {}), moinsDe8h: p.moinsDe8h });
  });
  const tauxEurChf = lireTaux(tx);
  if (tauxEurChf === null) manques.push({ id: null, champ: 'taux' });
  return { foyer: manques.length ? null : { annee, tauxEurChf: tauxEurChf!, personnes }, manques };
}
export function comparer(data: DonneesPrimes, f: Foyer) {
  return comparerMembres(data, foyer(f), f.annee, f.tauxEurChf);
}

function comparerMembres(data: DonneesPrimes, membres: Membre[], annee: number, tauxEurChf: number) {
  const assuresCH = membres.filter((p) => p.role === 'frontalier' || p.role === 'proche');
  const horsChoix = membres.filter((p) => p.role === 'france');
  const horsCalcul = membres.filter((p) => p.role === 'hors');
  const cotis = membres.filter((p) => p.role === 'frontalier').map((p) => cotisationFR(p.assiette!, annee));
  const lamal = lamalFoyer(data, assuresCH as Personne[]);
  const frEur = cotis.reduce((s, c) => s + c.cotisation, 0);
  const frChf = Math.round(frEur * tauxEurChf);
  return {
    membres, assuresCH, horsChoix, horsCalcul,
    france: { detail: cotis, eur: frEur, chf: frChf, mensuelEur: Math.round(frEur / 12) },
    lamal,
    ecart: { min: Math.round(lamal.min * 12) - frChf, mediane: Math.round(lamal.mediane * 12) - frChf },
  };
}
