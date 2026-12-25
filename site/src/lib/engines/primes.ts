/* Comparateur de primes LAMal 2027 : lecture des données par canton (public/data/primes-2027/<CANTON>.json,
   produites par data/scripts/build_comparateur_2027.py) et calcul de la liste triée. Aucun appel réseau ici :
   la page charge le fichier du canton, ce module ne fait que calculer. Montants des fichiers en centimes. */

export type Classe = "enfant" | "jeune" | "adulte";
export type TypeModele = "BASE" | "FLEX" | "PRAXIS" | "TEL_DIG" | "PHARM";
export type Filtre = "tous" | TypeModele;
export type Canton = "GE" | "VD" | "VS" | "FR" | "NE" | "JU" | "BE";

export const CANTONS: Canton[] = ["GE", "VD", "VS", "FR", "NE", "JU", "BE"];
export const TYPES: TypeModele[] = ["BASE", "PRAXIS", "TEL_DIG", "PHARM", "FLEX"];
export const ANNEE = 2027;

/* Franchises autorisées (art. 93 et 103 OAMal) : enfants 0 à 600 CHF, dès 19 ans 300 à 2500 CHF. */
export const FRANCHISES: Record<Classe, number[]> = {
  enfant: [0, 100, 200, 300, 400, 500, 600],
  jeune: [300, 500, 1000, 1500, 2000, 2500],
  adulte: [300, 500, 1000, 1500, 2000, 2500],
};
/* Quote-part maximale par an (art. 103 OAMal), la même chez tous les assureurs. */
export const QUOTE_PART_MAX: Record<Classe, number> = { enfant: 350, jeune: 700, adulte: 700 };

export type DonneesCanton = {
  canton: Canton;
  annee: number;
  source: string;
  regions: Record<string, { commune: string }>;
  assureurs: string[];
  produits: [number, string, TypeModele][];
  redistribution: Partial<Record<Classe, number>>;
  primes: Record<string, Partial<Record<Classe, Record<string, { a: (number | null)[]; s: (number | null)[] }>>>>;
};

/* NPA -> [canton, région, communes]. */
export type IndexNpa = Record<string, [string, number, string][]>;

export type Profil = { region: number; classe: Classe; franchise: number; accident: boolean; filtre?: Filtre };

export type Offre = {
  assureur: string;
  produit: string;
  type: TypeModele;
  mensuel: number; // CHF
  annuel: number; // CHF
  ecartMin: number; // CHF par an, par rapport à la première offre de la liste
  ecartMoyenne: number; // CHF par an, par rapport à la moyenne de la liste (négatif = en dessous)
};

export type Resultat = { offres: Offre[]; total: number; min: number; max: number; moyenne: number; redistribution: number };

/* Classe d'âge de l'année de prime : enfant jusqu'à 18 ans, jeune adulte de 19 à 25 ans, adulte dès 26 ans
   (art. 61 LAMal ; l'âge compte selon l'année de naissance). */
export function classe(naissance: number, annee = ANNEE): Classe {
  const age = annee - naissance;
  if (age <= 18) return "enfant";
  if (age <= 25) return "jeune";
  return "adulte";
}

/* Couverture accident par défaut (art. 8 LAMal) : seul un salarié assuré LAA (8 h par semaine chez le même employeur)
   peut la suspendre. Cochée d'office pour les enfants et dès 65 ans, laissée au choix entre les deux. */
export function accidentParDefaut(naissance: number, annee = ANNEE): boolean {
  const age = annee - naissance;
  return age <= 18 || age >= 65;
}

export function anneeValide(naissance: number, annee = ANNEE): boolean {
  return Number.isInteger(naissance) && naissance >= annee - 120 && naissance <= annee;
}

/* Régions possibles pour un NPA, limitées aux cantons couverts. */
export function regionsNpa(index: IndexNpa, npa: string): { canton: Canton; region: number; communes: string }[] {
  if (!/^\d{4}$/.test(npa)) return [];
  return (index[npa] ?? [])
    .filter(([c]) => (CANTONS as string[]).includes(c))
    .map(([c, r, communes]) => ({ canton: c as Canton, region: r, communes }));
}

const chf = (centimes: number) => Math.round(centimes) / 100;
const arr = (x: number) => Math.round(x * 100) / 100;

export function offres(d: DonneesCanton, p: Profil): Resultat {
  const ligne = d.primes[String(p.region)]?.[p.classe]?.[String(p.franchise)];
  const redistribution = chf(d.redistribution[p.classe] ?? 0);
  if (!ligne) return { offres: [], total: 0, min: 0, max: 0, moyenne: 0, redistribution };
  const v = p.accident ? ligne.a : ligne.s;
  const filtre = p.filtre ?? "tous";
  const brutes = v
    .map((c, i) => ({ c, i }))
    .filter((x): x is { c: number; i: number } => x.c !== null && (filtre === "tous" || d.produits[x.i][2] === filtre))
    .sort((a, b) => a.c - b.c || d.produits[a.i][1].localeCompare(d.produits[b.i][1]));
  if (!brutes.length) return { offres: [], total: 0, min: 0, max: 0, moyenne: 0, redistribution };
  const min = chf(brutes[0].c);
  const moyenne = chf(brutes.reduce((s, x) => s + x.c, 0) / brutes.length);
  const liste = brutes.map(({ c, i }) => {
    const [ia, produit, type] = d.produits[i];
    const mensuel = chf(c);
    return {
      assureur: d.assureurs[ia],
      produit,
      type,
      mensuel,
      annuel: arr(mensuel * 12),
      ecartMin: arr((mensuel - min) * 12),
      ecartMoyenne: arr((mensuel - moyenne) * 12),
    };
  });
  return { offres: liste, total: liste.length, min, max: liste[liste.length - 1].mensuel, moyenne: arr(moyenne), redistribution };
}

/* Même profil, toutes les franchises : primes annuelles de la liste (première et moyenne) et part maximale à charge
   (prime annuelle + franchise entière + quote-part maximale). Des faits, aucun choix proposé. */
export type LigneFranchise = { franchise: number; premiere: number; moyenne: number; maxACharge: number; nombre: number };
export function parFranchise(d: DonneesCanton, p: Omit<Profil, "franchise">): LigneFranchise[] {
  return FRANCHISES[p.classe].map((franchise) => {
    const r = offres(d, { ...p, franchise });
    const premiere = arr(r.min * 12);
    return { franchise, premiere, moyenne: arr(r.moyenne * 12), maxACharge: arr(premiere + franchise + QUOTE_PART_MAX[p.classe]), nombre: r.total };
  });
}

/* Recherche de lieu : « 1201 », « 1201 Genève », « Prilly » ou « 1008 Prilly ». Chaque suggestion est un NPA dans une
   région de prime ; un NPA à cheval sur deux régions donne deux suggestions. Ordre : nom de commune exact, puis début
   du nom, puis début d'un mot, puis le reste (« Vevey » donne 1800 Vevey avant Granges (Veveyse)). */
export type Suggestion = { npa: string; canton: Canton; region: number; communes: string; libelle: string };
const sansAccent = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/* Noms d'une entrée de l'index (« Bretigny-sur-Morrens · Cugy (VD) »), avec et sans la mention du canton. */
const nomsCommunes = (communes: string) =>
  communes.split(" · ").flatMap((c) => {
    const n = sansAccent(c.trim());
    const court = n.replace(/\s*\([a-z]{2}\)$/, "");
    return court === n ? [n] : [n, court];
  });
export function libelleLieu(npa: string, communes: string, canton: Canton) {
  return `${npa} ${communes} (${canton})`;
}
function rangTexte(communes: string, texte: string): number {
  const noms = nomsCommunes(communes);
  if (noms.includes(texte) || sansAccent(communes) === texte) return 0;
  if (noms.some((n) => n.startsWith(texte))) return 1;
  if (noms.some((n) => n.split(/[^a-z0-9]+/).some((m) => m && m.startsWith(texte)))) return 2;
  return sansAccent(communes).includes(texte) ? 3 : -1;
}
export function suggestions(index: IndexNpa, saisie: string, max = 8): Suggestion[] {
  const q = sansAccent(saisie.trim());
  if (q.length < 2) return [];
  const m = q.match(/^(\d{1,4})\s*(.*)$/);
  const chiffres = m ? m[1] : "";
  const texte = (m ? m[2] : q).replace(/\s*\((ge|vd|vs|fr|ne|ju|be)\)$/, "").trim();
  const out: (Suggestion & { rang: number; ordre: number })[] = [];
  for (const [npa, lieux] of Object.entries(index)) {
    if (chiffres && !npa.startsWith(chiffres)) continue;
    for (const [c, r, communes] of lieux) {
      if (!(CANTONS as string[]).includes(c)) continue;
      const rang = texte ? rangTexte(communes, texte) : npa === chiffres ? 0 : 1;
      if (rang < 0) continue;
      out.push({ npa, canton: c as Canton, region: r, communes, libelle: libelleLieu(npa, communes, c as Canton), rang, ordre: out.length });
    }
  }
  return out
    .sort((a, b) => a.rang - b.rang || a.ordre - b.ordre)
    .slice(0, max)
    .map(({ npa, canton, region, communes, libelle }) => ({ npa, canton, region, communes, libelle }));
}

/* ===== Lieu choisi : un NPA dans une région de prime ===== */
/* `npaDeduit` : lieu trouvé par un nom de commune ; `npa` n'est alors qu'un NPA de la région de prime (le premier de
   l'index), pas celui du visiteur : il sert au calcul, jamais à l'affichage ni à une demande (comparateur, préremplissage,
   lien de profil). */
export type Lieu = { npa: string; canton: Canton; region: number; communes: string; npaDeduit?: true };
/* NPA que le visiteur a lui-même donné (tapé ou choisi dans les suggestions), sinon undefined. */
export const npaDuVisiteur = (l: Pick<Lieu, "npa" | "npaDeduit"> | null | undefined): string | undefined => (l && !l.npaDeduit ? l.npa : undefined);
/* Clé d'une région de prime, telle qu'elle figure dans un lien de profil : « VD.2 ». */
export const cleRegion = (l: { canton: Canton; region: number }) => `${l.canton}.${l.region}`;
const RE_CLE = new RegExp(`^(${CANTONS.join("|")})\\.(\\d{1,2})$`);
export const cleValide = (v: unknown): v is string => typeof v === "string" && RE_CLE.test(v);

/* Résolution d'une saisie de lieu. « trouve » seulement si la région de prime est certaine : un NPA à cheval sur
   plusieurs régions donne « choisir » tant que le visiteur (ou la clé `cle`, lue d'un lien) n'a pas désigné la sienne.
   Jamais de première région choisie d'office. « incomplet » : un début de nom qui correspond à plusieurs lieux. */
export type Resolution =
  | { etat: "vide" }
  | { etat: "inconnu" }
  | { etat: "incomplet" }
  | { etat: "trouve"; lieu: Lieu }
  | { etat: "choisir"; choix: Lieu[] };

const versLieu = (npa: string, [c, r, communes]: [string, number, string]): Lieu => ({ npa, canton: c as Canton, region: r, communes });

/* Plusieurs lieux possibles : une entrée par région de prime (le premier NPA de chaque région). */
function parRegion(lieux: Lieu[]): Lieu[] {
  const vus = new Map<string, Lieu>();
  for (const l of lieux) if (!vus.has(cleRegion(l))) vus.set(cleRegion(l), l);
  return [...vus.values()];
}
function trancher(lieux: Lieu[], cle?: string | null, parNom = false): Resolution {
  const regions = parRegion(lieux).map((l): Lieu => (parNom ? { ...l, npaDeduit: true } : l));
  if (regions.length === 1) return { etat: "trouve", lieu: regions[0] };
  const choisi = cle ? regions.find((l) => cleRegion(l) === cle) : undefined;
  return choisi ? { etat: "trouve", lieu: choisi } : { etat: "choisir", choix: regions };
}

export function resoudreLieu(index: IndexNpa, saisie: string, cle?: string | null): Resolution {
  const s = saisie.trim();
  if (!s) return { etat: "vide" };
  const tete = s.match(/^(\d{4})\b\s*(.*)$/);
  if (tete) {
    const npa = tete[1];
    const lieux = regionsNpa(index, npa).map((l) => ({ ...l, npa }));
    if (!lieux.length) return { etat: "inconnu" };
    const reste = sansAccent(tete[2]).replace(/\s*\((ge|vd|vs|fr|ne|ju|be)\)$/, "").trim();
    if (reste) {
      /* « 1053 Cugy », ou le libellé complet d'une suggestion : la commune désigne la région. */
      const exactes = lieux.filter((l) => s === libelleLieu(l.npa, l.communes, l.canton) || rangTexte(l.communes, reste) === 0);
      if (exactes.length) return trancher(exactes, cle);
    }
    return trancher(lieux, cle);
  }
  const q = sansAccent(s).replace(/\s*\((ge|vd|vs|fr|ne|ju|be)\)$/, "").trim();
  if (q.length < 2) return { etat: "incomplet" };
  const exactes: Lieu[] = [];
  for (const [npa, lieux] of Object.entries(index))
    for (const x of lieux) if ((CANTONS as string[]).includes(x[0]) && rangTexte(x[2], q) === 0) exactes.push(versLieu(npa, x));
  if (exactes.length) return trancher(exactes, cle, true);
  const sg = suggestions(index, s, 2);
  if (!sg.length) return { etat: "inconnu" };
  return sg.length === 1 ? { etat: "trouve", lieu: { npa: sg[0].npa, canton: sg[0].canton, region: sg[0].region, communes: sg[0].communes, npaDeduit: true } } : { etat: "incomplet" };
}

/* ===== Profil dans l'adresse, après le # (jamais transmis au serveur) =====
   Format : #npa=1053&lieu=VD.2&p=1985.300.1,2015.0.1 (année.franchise.accident ; franchise et accident facultatifs).
   « lieu » porte la région de prime choisie pour un NPA à cheval sur plusieurs régions ; « q » une saisie de lieu
   que le formulaire d'entrée n'a pas pu trancher, reprise telle quelle dans le champ du comparateur. */
export const MAX_PERSONNES = 6;
export type PersonneLien = { naissance: string; franchise: number | null; accident: boolean | null };
export type ProfilLien = { npa?: string; cle?: string; q?: string; personnes: PersonneLien[] };

/* Lieu trouvé par un nom (npaDeduit) : le lien garde la saisie (q) et la région, jamais le NPA déduit. */
export function ecrireHashProfil(p: { lieu?: Pick<Lieu, "npa" | "canton" | "region" | "npaDeduit"> | null; npa?: string; q?: string; personnes: PersonneLien[] }): string {
  const npa = p.lieu ? npaDuVisiteur(p.lieu) : p.npa;
  const pers = p.personnes
    .slice(0, MAX_PERSONNES)
    .map((x) => (x.franchise === null ? x.naissance : x.accident === null ? `${x.naissance}.${x.franchise}` : `${x.naissance}.${x.franchise}.${x.accident ? 1 : 0}`));
  return [
    npa && `npa=${npa}`,
    p.lieu && `lieu=${cleRegion(p.lieu)}`,
    !npa && p.q && `q=${encodeURIComponent(p.q)}`,
    pers.length > 0 && `p=${pers.join(",")}`,
  ]
    .filter(Boolean)
    .join("&");
}

export function lireHashProfil(hash: string): ProfilLien {
  const h = new URLSearchParams(hash.replace(/^#/, ""));
  const out: ProfilLien = { personnes: [] };
  const npa = h.get("npa");
  if (npa && /^\d{4}$/.test(npa)) out.npa = npa;
  const cle = h.get("lieu");
  const q = h.get("q");
  if (!out.npa && q && q.length <= 80 && /^[^\p{Cc}<>]+$/u.test(q)) out.q = q.trim();
  if ((out.npa || out.q) && cleValide(cle)) out.cle = cle;
  out.personnes = (h.get("p") ?? "")
    .split(",")
    .filter(Boolean)
    .slice(0, MAX_PERSONNES)
    .map((x) => {
      const [a, f, acc] = x.split(".");
      if (!/^\d{4}$/.test(a ?? "")) return null;
      return { naissance: a, franchise: f !== undefined && /^\d{1,4}$/.test(f) ? +f : null, accident: acc === "1" ? true : acc === "0" ? false : null };
    })
    .filter((x): x is PersonneLien => Boolean(x));
  return out;
}

/* Formulaires d'entrée (accueil, pages santé) : lieu saisi + année → adresse du comparateur. La région n'est écrite
   que si elle est certaine ; un NPA ambigu part seul (le comparateur demande la commune), une saisie non tranchée
   part telle quelle (q). */
export function hashEntree(index: IndexNpa | null, saisieLieu: string, annee: number | null): string {
  const s = saisieLieu.trim();
  const personnes: PersonneLien[] = annee !== null ? [{ naissance: String(annee), franchise: FRANCHISES[classe(annee)][0], accident: null }] : [];
  const npaTete = s.match(/^(\d{4})\b/)?.[1];
  const r = index && s ? resoudreLieu(index, s) : null;
  if (r?.etat === "trouve") return ecrireHashProfil({ lieu: r.lieu, q: s, personnes });
  if (npaTete) return ecrireHashProfil({ npa: npaTete, personnes });
  return ecrireHashProfil({ q: s.length >= 2 ? s : undefined, personnes });
}

/* Foyer : une prime par personne, chez le même assureur et dans le même modèle. Une offre n'est retenue que si
   elle existe pour chaque personne du foyer. Montants mensuels en CHF ; `details` donne la prime de chacun. */
export type Personne = { classe: Classe; franchise: number; accident: boolean };
export type OffreFoyer = Offre & { details: number[] };
export type ResultatFoyer = { offres: OffreFoyer[]; total: number; min: number; max: number; moyenne: number; redistribution: number };

export function offresFoyer(d: DonneesCanton, region: number, personnes: Personne[], filtre: Filtre = "tous"): ResultatFoyer {
  const lignes = personnes.map((p) => {
    const l = d.primes[String(region)]?.[p.classe]?.[String(p.franchise)];
    return l ? (p.accident ? l.a : l.s) : null;
  });
  const redistribution = arr(personnes.reduce((s, p) => s + chf(d.redistribution[p.classe] ?? 0), 0));
  const vide = { offres: [], total: 0, min: 0, max: 0, moyenne: 0, redistribution };
  if (!personnes.length || lignes.some((l) => !l)) return vide;
  const brutes: { i: number; c: number; det: number[] }[] = [];
  d.produits.forEach((prod, i) => {
    if (filtre !== "tous" && prod[2] !== filtre) return;
    const det = lignes.map((l) => l![i]);
    if (det.some((c) => c === null)) return;
    brutes.push({ i, c: (det as number[]).reduce((s, c) => s + c, 0), det: det as number[] });
  });
  if (!brutes.length) return vide;
  brutes.sort((a, b) => a.c - b.c || d.produits[a.i][1].localeCompare(d.produits[b.i][1]));
  const min = chf(brutes[0].c);
  const moyenne = chf(brutes.reduce((s, x) => s + x.c, 0) / brutes.length);
  const offres = brutes.map(({ i, c, det }) => {
    const [ia, produit, type] = d.produits[i];
    const mensuel = chf(c);
    return {
      assureur: d.assureurs[ia], produit, type, mensuel,
      annuel: arr(mensuel * 12), ecartMin: arr((mensuel - min) * 12), ecartMoyenne: arr((mensuel - moyenne) * 12),
      details: det.map(chf),
    };
  });
  return { offres, total: offres.length, min, max: offres[offres.length - 1].mensuel, moyenne: arr(moyenne), redistribution };
}

/* Rang par la prime (classement avec ex æquo) : 1 + nombre d'offres à prime strictement plus basse. Une offre à égalité
   porte le même rang que les autres, dans la liste comme dans la phrase « Votre offre actuelle est au rang … ». */
export function rangsPrix(annuels: readonly number[]): number[] {
  return annuels.map((a) => 1 + annuels.filter((x) => x < a).length);
}
