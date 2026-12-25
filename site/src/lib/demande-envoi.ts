/* Envoi d'une demande (formulaire complet, formulaire court, bloc « Recevoir des offres ») : les contrôles côté navigateur
   reprennent le validateur du contrat (shared/demande/schema.ts, inchangé) au lieu de règles recopiées. Une demande que
   le serveur refuserait n'est pas envoyée, et un envoi trop rapide pour le contrat (MIN_ELAPSED_MS, sinon 202 silencieux
   sans enregistrement) attend la fin du délai au lieu d'être perdu. */
import { demandeSchema, MIN_ELAPSED_MS, type Demande } from "@shared/demande/schema";
import { lireProfilPrime, type ProfilPrime } from "@shared/demande/details";
import { refusResidence } from "./eligibilite-rappel.ts";

/* Seul envoi vers /api/demande (formulaire complet, formulaire court, bloc d'offres, assistant). `habiteSuisse` : la
   confirmation donnée par le visiteur dans ce parcours ; sans elle, aucune résidence ni sujet sous condition ne part
   (refusResidence, eligibilite-rappel.ts) et rien n'est envoyé. */
export async function envoyerDemande(corps: Demande, confirmation: { habiteSuisse: boolean }, envoi: typeof fetch = fetch): Promise<Response | { refus: "residence" }> {
  const refus = refusResidence(corps, confirmation);
  if (refus) return { refus };
  return envoi("/api/demande", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corps) });
}

const contact = demandeSchema.shape.contact.shape;
const residence = demandeSchema.shape.residence.unwrap().shape;

/* Champs isolés, avec les règles exactes du contrat. */
export const emailValide = (v: string) => contact.email.safeParse(v.trim()).success;
export const anneeNaissanceValide = (v: number) => residence.birthYear.safeParse(v).success;
/* NPA suisse : quatre chiffres (contrat) et pas de zéro initial (les NPA vont de 1000 à 9999). */
export const npaValide = (v: string) => residence.npa.safeParse(v).success && !v.startsWith("0");

/* Chemins des champs refusés par le contrat (« contact.email », « residence.birthYear », « details.comparateur »…). */
export function erreursContrat(d: Demande): string[] {
  const r = demandeSchema.safeParse(d);
  return r.success ? [] : [...new Set(r.error.issues.map((i) => i.path.map(String).join(".")))];
}

/* Millisecondes à attendre avant l'envoi pour respecter le délai minimal du contrat (avec une marge). */
export const MARGE_ENVOI_MS = 250;
export const attenteAvantEnvoi = (ouvertA: number, maintenant = Date.now()) => Math.max(0, MIN_ELAPSED_MS + MARGE_ENVOI_MS - (maintenant - ouvertA));
export async function patienterAvantEnvoi(ouvertA: number) {
  const ms = attenteAvantEnvoi(ouvertA);
  if (ms > 0) await new Promise((r) => setTimeout(r, ms));
}
export const dureeOuverture = (ouvertA: number, maintenant = Date.now()) => Math.min(Math.max(0, maintenant - ouvertA), 86_400_000);

/* Profil du comparateur : seules les personnes que le contrat accepte (année de naissance passée ou en cours) partent avec
   la demande ; les autres (enfant à naître l'an prochain, simulé dans le comparateur) sont signalées, jamais envoyées. */
export function profilsTransmissibles(personnes: ProfilPrime[], maintenant = new Date()): { transmis: ProfilPrime[]; exclus: ProfilPrime[] } {
  const ok = (p: ProfilPrime) => lireProfilPrime(`${p.annee}.${p.franchise}.${p.accident ? 1 : 0}`, maintenant) !== null;
  return { transmis: personnes.filter(ok), exclus: personnes.filter((p) => !ok(p)) };
}

/* Premier champ invalide visible et utilisable : un groupe signalé (.groupe-invalide ou [aria-invalid] sur un groupe)
   donne son premier élément focalisable (le bouton radio de base-ui, pas l'<input> natif masqué qu'il double). */
const FOCALISABLE = ["input", "select", "textarea", "button", "[role=radio]", "[role=checkbox]", "[tabindex]"]
  .map((s) => `${s}:not([type=hidden]):not([tabindex='-1']):not([aria-hidden='true']):not([disabled])`)
  .join(", ");
export function focaliserPremierInvalide(racine: ParentNode | null | undefined) {
  if (!racine) return;
  const affiche = (el: HTMLElement) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden" && !el.closest("[aria-hidden='true'], [inert]");
  for (const el of racine.querySelectorAll<HTMLElement>("[aria-invalid='true'], .groupe-invalide")) {
    const cible = [el, ...el.querySelectorAll<HTMLElement>(FOCALISABLE)].find((x) => x.matches(FOCALISABLE) && affiche(x));
    if (cible) {
      cible.focus();
      return;
    }
  }
}
