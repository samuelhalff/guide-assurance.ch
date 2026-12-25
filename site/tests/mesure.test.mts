// node tests/mesure.test.mts : consentement par défaut (script du <head>), persistance PostHog, source IA, UTM (src/lib/mesure-regles.ts)
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import * as M from '../src/lib/mesure-regles.ts';
let n = 0, ko = 0;
function eq(nom: string, got: unknown, exp: unknown) { n++; if (JSON.stringify(got) !== JSON.stringify(exp)) { ko++; console.log('ÉCHEC', nom, '\n  obtenu ', got, '\n  attendu', exp); } }

/* Exécute le script du <head> dans un bac à sable et rend le dataLayer. */
function executer(opts: { choix?: string | null; referent?: string; search?: string; dejaVu?: boolean; refusAvantChargement?: boolean; refusMemoire?: boolean; accesInterdit?: boolean; stockageKo?: boolean; charger?: boolean } = {}) {
  const local = new Map<string, string>(opts.choix ? [['ga-consentement', opts.choix]] : []);
  const session = new Map<string, string>(opts.dejaVu ? [['ga-ia-vu', '1']] : []);
  const stockage = (m: Map<string, string>) => ({
    getItem: (k: string) => { if (opts.stockageKo) throw new Error('SecurityError'); return m.get(k) ?? null; },
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
  });
  const ecoute: (() => void)[] = [];
  const envois: string[] = [];
  const capture: ((e: unknown) => void)[] = [];
  const ctx: Record<string, unknown> = {
    localStorage: stockage(local), sessionStorage: stockage(session), URLSearchParams, URL, Response,
    location: { search: opts.search ?? '', href: 'https://guide-assurance.ch/' },
    navigator: { sendBeacon: (url: string | URL) => { envois.push(String(url)); return true; } },
    fetch: async (url: string | URL | Request) => { envois.push(url instanceof Request ? url.url : String(url)); return new Response(); },
    document: { referrer: opts.referent ?? '', readyState: 'loading', createElement: () => ({}), head: { appendChild: (e: { src?: string }) => scripts.push(String(e.src)) } },
    addEventListener: (type: string, f: () => void, options: unknown) => {
      if (type === 'load') ecoute.push(f);
      if (type === 'click' && options === true) capture.push(f);
    },
    setTimeout: (f: () => void) => f(),
  };
  const scripts: string[] = [];
  ctx.window = ctx;
  if (opts.accesInterdit) Object.defineProperty(ctx, 'localStorage', { get() { throw new Error('SecurityError'); } });
  vm.runInNewContext(M.scriptAmorce('GTM-TEST', 'ga-consentement'), ctx);
  /* Refus donné entre l'affichage et le chargement différé de GTM. */
  if (opts.refusAvantChargement) local.set('ga-consentement', 'non');
  /* Refus en mémoire seulement (stockage refusé, navigation privée) : ecrireChoix pose window.__refusGoogle. */
  if (opts.refusMemoire) ctx.__refusGoogle = true;
  if (opts.charger) for (const f of ecoute) f();
  return { ctx, capture, envois, scripts, dl: (ctx.dataLayer as unknown[]).map((a) => (a && typeof a === 'object' && 'length' in (a as object) ? Array.from(a as ArrayLike<unknown>) : a)), session };
}
const consent = (dl: unknown[], type: string) => dl.filter((a) => Array.isArray(a) && a[0] === 'consent' && a[1] === type).map((a) => (a as unknown[])[2] as Record<string, unknown>);

eq('script vide sans GTM', M.scriptAmorce('', 'x'), '');
/* Refus (défaut prudent) : aucune requête Google, pas même les pings sans cookie du Consent Mode. */
eq('sans choix : GTM chargé', executer({ charger: true }).scripts.filter((u) => /googletagmanager\.com/.test(u)).length, 1);
eq('accord : GTM chargé', executer({ choix: 'oui', charger: true }).scripts.filter((u) => /googletagmanager\.com/.test(u)).length, 1);
eq('refus enregistré : GTM jamais chargé', executer({ choix: 'non', charger: true }).scripts, []);
eq('refus avant le chargement différé : GTM jamais chargé', executer({ refusAvantChargement: true, charger: true }).scripts, []);
eq('accès à localStorage interdit : le refus en mémoire empêche le chargement', executer({ accesInterdit: true, refusMemoire: true, charger: true }).scripts, []);
eq('refus en mémoire, stockage refusé : GTM jamais chargé', executer({ stockageKo: true, refusMemoire: true, charger: true }).scripts, []);
eq('GTM en téléchargement : présent', M.gtmPresent({ querySelector: () => ({}) }, {}), true);
eq('GTM exécuté : présent', M.gtmPresent({ querySelector: () => null }, { google_tag_manager: {} }), true);
eq('GTM jamais demandé : absent', M.gtmPresent({ querySelector: () => null }, {}), false);
/* Refus : rechargement seulement si le refus est enregistré ; sinon coupure sur place (un rechargement perdrait le refus
   en mémoire et redemanderait GTM : démontré ci-dessous dans un navigateur simulé). */
eq('refus enregistré, GTM présent : rechargement', M.actionRefus(true, true), 'recharger');
eq('refus non enregistré, GTM présent : coupure, jamais de rechargement', M.actionRefus(true, false), 'couper');
eq('refus sans GTM : rien', M.actionRefus(false, false), 'rien');
eq('navigateur simulé, stockage refusé : la page rechargée redemanderait GTM', executer({ stockageKo: true, charger: true }).scripts.filter((u) => /googletagmanager\.com/.test(u)).length, 1);
{
  /* GA4 garde les transports à son démarrage et vide sa file au départ de la page. */
  await import('./support/resolution.mjs');
  const idAvant = process.env.NEXT_PUBLIC_GTM_ID;
  process.env.NEXT_PUBLIC_GTM_ID = 'GTM-TEST';
  const { ecrireChoix, lireChoix, marquerLead, mesurerLead } = await import('../src/lib/analytics.ts');
  if (idAvant === undefined) delete process.env.NEXT_PUBLIC_GTM_ID;
  else process.env.NEXT_PUBLIC_GTM_ID = idAvant;
  const { PORTES } = await import('../../shared/demande/portes-cles.ts');
  const { ctx, capture, envois } = executer({ charger: true });
  const collect = 'https://region1.google-analytics.com/g/collect';
  const beacon = (ctx.navigator as Navigator).sendBeacon;
  const envoyer = ctx.fetch as typeof fetch;
  ctx.google_tag_manager = { 'G-TEST': {} };
  beacon(collect);
  eq('avant refus : mesure active', envois, [collect]);
  for (const f of capture) f({ target: { closest: (s: string) => s === '[data-refus-google]' } });
  beacon(collect);
  eq('clic en capture : Google déjà bloqué avant React', envois, [collect]);
  let rechargements = 0;
  (ctx.location as Location).reload = () => {
    rechargements++;
    eq('GA4 désactivé avant le rechargement', ctx['ga-disable-G-TEST'], true);
    beacon(new URL(collect), 'en=LCP');
    void envoyer(new Request(collect, { method: 'POST', body: 'en=user_engagement', keepalive: true }));
  };
  const cles = ['window', 'document', 'localStorage', 'sessionStorage'];
  const avant = Object.getOwnPropertyDescriptors(globalThis);
  try {
    for (const k of cles) Object.defineProperty(globalThis, k, { value: ctx[k], configurable: true });
    eq('le refus en mémoire est pris en compte avant écriture', lireChoix(), 'non');
    ecrireChoix('non');
  } finally {
    for (const k of cles) {
      if (avant[k]) Object.defineProperty(globalThis, k, avant[k]);
      else Reflect.deleteProperty(globalThis, k);
    }
  }
  for (const porte of ['sante', 'rappel']) {
    const page = executer().ctx;
    try {
      for (const k of cles) Object.defineProperty(globalThis, k, { value: page[k], configurable: true });
      const leads = () => (page.dataLayer as {event?: string}[]).filter(e => e.event === 'generate_lead');
      marquerLead(porte);
      mesurerLead(PORTES);
      mesurerLead(PORTES);
      eq(porte + ' : une seule conversion après confirmation', leads(), [{event: 'generate_lead', porte}]);
      marquerLead(porte);
      page.__refusGoogle = true;
      mesurerLead(PORTES);
      page.__refusGoogle = false;
      mesurerLead(PORTES);
      eq(porte + ' : aucune conversion différée après refus', leads().length, 1);
    } finally {
      for (const k of cles) {
        if (avant[k]) Object.defineProperty(globalThis, k, avant[k]);
        else Reflect.deleteProperty(globalThis, k);
      }
    }
  }
  eq('refus enregistré avec GTM : un rechargement', rechargements, 1);
  await envoyer('https://www.googletagmanager.com/gtm.js');
  await envoyer('https://region1.analytics.google.com/g/collect');
  beacon('https://eu.i.posthog.com/e/');
  await envoyer('/api/test?url=' + collect);
  eq('aucun envoi Google à la sortie, PostHog et le site restent actifs', envois, [collect, 'https://eu.i.posthog.com/e/', '/api/test?url=' + collect]);
}
{
  /* Balise GA4 enregistrée après l'initialisation du conteneur : la surveillance lui pose ga-disable. */
  const w: Record<string, unknown> = { google_tag_manager: { 'GTM-TEST': {} }, dataLayer: [] as unknown[] };
  let tic: (() => void) | null = null;
  M.couperGoogle(w);
  M.surveillerGoogle(w, (f) => { tic = f; });
  (w.google_tag_manager as Record<string, unknown>)['G-TARD42'] = {};
  eq('GA4 tardif : pas encore coupé avant le passage', w['ga-disable-G-TARD42'], undefined);
  (tic as unknown as () => void)();
  eq('GA4 tardif : coupé au passage suivant', w['ga-disable-G-TARD42'], true);
}
{
  const src = readFileSync(new URL('../src/lib/analytics.ts', import.meta.url), 'utf8');
  eq('ecrireChoix : enregistrement vérifié par relecture', /persiste = localStorage\.getItem\(CLE\) === c/.test(src), true);
  eq('ecrireChoix : rechargement décidé par actionRefus seul', (src.match(/location\.reload\(\)/g) ?? []).length, 2);
}
{
  /* Le refus coupe Google avant tout : aucune commande « consent update » n'est envoyée à Google au moment du refus. */
  const src = readFileSync(new URL('../src/lib/analytics.ts', import.meta.url), 'utf8');
  const corps = src.slice(src.indexOf('export function ecrireChoix'), src.indexOf('let modeSite'));
  eq('refus : pas de consent update vers Google', /gtag\?\.\("consent", "update", (?:c === "oui" \? ACCORDE : )?REFUSE/.test(corps), false);
  eq('refus : marqueur de conversion consommé avant le test du choix', src.indexOf('sessionStorage.removeItem(CLE_LEAD)') < src.indexOf('if (lireChoix() === "non") return;'), true);
}
{
  const w: Record<string, unknown> = { google_tag_manager: { 'GTM-TEST': {}, 'G-ABC123': {} }, dataLayer: [] as unknown[], gtag: () => 1 };
  eq('refus après chargement : GA4 désactivé par identifiant', M.couperGoogle(w), ['G-ABC123']);
  eq('refus après chargement : drapeau ga-disable', w['ga-disable-G-ABC123'], true);
  (w.dataLayer as { push: (x: unknown) => unknown }).push({ event: 'scroll' });
  (w.gtag as (...a: unknown[]) => unknown)('event', 'scroll');
  eq('refus après chargement : rien n’entre plus dans le dataLayer', (w.dataLayer as unknown[]).length, 0);
}
{
  const { dl } = executer();
  const d = consent(dl, 'default');
  eq('un seul défaut : tout accordé partout, personnalisation comprise, sans région', d, [M.ACCORDE]);
  eq('aucun update sans choix', consent(dl, 'update').length, 0);
  eq('ads_data_redaction', dl.some((a) => Array.isArray(a) && a[0] === 'set' && a[1] === 'ads_data_redaction' && a[2] === true), true);
  eq('gtm.js pas encore injecté (attend load)', dl.some((a) => (a as Record<string, unknown>)?.event === 'gtm.js'), false);
}
{
  const r = M.consentementsParDefaut(M.EEE_RU);
  eq('opt-in régional rétablissable : défaut refusé limité aux régions, avant le général', [r.length, r[0].analytics_storage, r[0].ad_personalization, r[0].wait_for_update, (r[0].region as string[]).includes('FR'), (r[0].region as string[]).includes('CH'), r[1]], [2, 'denied', 'denied', 500, true, false, M.ACCORDE]);
}
eq('choix oui : update tout accordé', consent(executer({ choix: 'oui' }).dl, 'update'), [M.ACCORDE]);
eq('choix non : update tout refusé', consent(executer({ choix: 'non' }).dl, 'update'), [M.REFUSE]);
eq('choix invalide : aucun update', consent(executer({ choix: 'peut-être' }).dl, 'update').length, 0);
{
  const { dl, session } = executer({ referent: 'https://chatgpt.com/' });
  eq('IA : propriété utilisateur', dl.some((a) => Array.isArray(a) && a[0] === 'set' && a[1] === 'user_properties' && (a[2] as Record<string, unknown>).ai_source === 'chatgpt'), true);
  eq('IA : paramètre d’événement', dl.some((a) => Array.isArray(a) && a[0] === 'set' && (a[1] as Record<string, unknown>)?.ai_source === 'chatgpt'), true);
  eq('IA : marque de session posée', session.get('ga-ia-vu'), '1');
  eq('IA : seulement à la première page', executer({ referent: 'https://chatgpt.com/', dejaVu: true }).dl.some((a) => Array.isArray(a) && a[1] === 'user_properties'), false);
  eq('IA : utm_source', executer({ search: '?utm_source=perplexity' }).dl.some((a) => Array.isArray(a) && a[1] === 'user_properties' && (a[2] as Record<string, unknown>).ai_source === 'perplexity'), true);
  eq('pas d’IA depuis Google', executer({ referent: 'https://www.google.com/' }).dl.some((a) => Array.isArray(a) && a[1] === 'user_properties'), false);
}

/* Persistance PostHog et enregistrement */
eq('sans choix : persistant (ignorer le bandeau vaut acceptation)', M.persistantParDefaut(null), true);
eq('accepté : persistant', M.persistantParDefaut('oui'), true);
eq('refusé : mémoire', M.persistantParDefaut('non'), false);
eq('replay : guide', M.replayAutorise('/assurance-maladie/'), true);
eq('replay : accueil', M.replayAutorise('/'), true);
eq('replay : demande-envoyee autorisée', M.replayAutorise('/demande-envoyee/'), true);
eq('replay : /demande/ exclu', M.replayAutorise('/demande/'), false);
eq('replay : /demande/rappel/ exclu', M.replayAutorise('/demande/rappel/'), false);
eq('replay : /en/request/call-back/ exclu', M.replayAutorise('/en/request/call-back/'), false);

/* Source IA */
const ia: [string, string | null, string | null][] = [
  ['https://chatgpt.com/', null, 'chatgpt'], ['https://chat.openai.com/c/1', null, 'chatgpt'], ['https://www.perplexity.ai/search?q=x', null, 'perplexity'],
  ['https://claude.ai/chat/1', null, 'claude'], ['https://copilot.microsoft.com/', null, 'copilot'], ['https://gemini.google.com/app', null, 'gemini'],
  ['https://chat.deepseek.com/', null, 'deepseek'], ['https://chat.mistral.ai/', null, 'mistral'],
  ['https://www.google.com/', null, null], ['https://www.bing.com/', null, null], ['', null, null], ['pas une adresse', null, null],
  ['', 'chatgpt.com', 'chatgpt'], ['', 'ChatGPT', 'chatgpt'], ['', 'newsletter', null], ['https://notclaude.ai.example.com/', null, null],
  ['https://evilchatgpt.com/', null, null],
];
for (const [r, u, exp] of ia) eq(`sourceIA(${r || '∅'}, ${u})`, M.sourceIA(r, u), exp);

/* UTM et téléchargements */
eq('utm', M.utmDepuis('?utm_source=x&utm_medium=y&autre=z'), { utm_source: 'x', utm_medium: 'y' });
eq('sans utm', M.utmDepuis('?q=1'), null);
eq('utm tronqué à 100', M.utmDepuis('?utm_campaign=' + 'a'.repeat(300))?.utm_campaign.length, 100);
eq('pdf', M.extensionTelechargement('/kit-rh/guide-assurance-kit-rh-fr.pdf'), 'pdf');
eq('csv', M.extensionTelechargement('/data/primes-2027-regions.csv'), 'csv');
eq('page', M.extensionTelechargement('/assurance-maladie/'), null);

/* Canal d'acquisition au premier contact */
const H = 'guide-assurance.ch';
const canaux: [string, string, string][] = [
  ['https://www.google.com/', '', 'google'], ['https://www.google.ch/', '', 'google'], ['android-app://com.google.android.googlequicksearchbox/', '', 'google'],
  ['https://www.bing.com/search?q=x', '', 'bing'], ['https://duckduckgo.com/', '', 'autre_recherche'], ['https://www.ecosia.org/', '', 'autre_recherche'], ['https://search.brave.com/', '', 'autre_recherche'],
  ['https://chatgpt.com/', '', 'ia'], ['', '?utm_source=chatgpt.com', 'ia'], ['https://www.perplexity.ai/', '', 'ia'], ['https://gemini.google.com/app', '', 'ia'],
  ['https://copilot.microsoft.com/', '', 'ia'], ['https://claude.ai/', '', 'ia'],
  ['https://www.facebook.com/', '', 'reseau_social'], ['https://t.co/abc', '', 'reseau_social'], ['https://www.linkedin.com/', '', 'reseau_social'], ['', '?utm_source=linkedin&utm_medium=social', 'reseau_social'],
  ['https://www.comparis.ch/forum', '', 'referent'], ['', '?utm_source=newsletter&utm_medium=email', 'referent'],
  ['', '', 'direct'], ['https://guide-assurance.ch/assurance-maladie/', '', 'direct'], ['https://www.guide-assurance.ch/', '', 'direct'], ['pas une adresse', '', 'direct'],
  ['https://www.google.com/', '?gclid=abc', 'payant'], ['', '?utm_source=google&utm_medium=cpc', 'payant'], ['https://www.bing.com/', '?msclkid=1', 'payant'], ['', '?gbraid=x', 'payant'],
  ['', '?utm_source=google&utm_medium=organic', 'google'],
];
for (const [r, q, exp] of canaux) eq(`canal(${r || '∅'}, ${q || '∅'})`, M.canalAcquisition(r, q, H), exp);
eq('attribution complète (IA par utm)', M.attributionDepuis('', '?utm_source=chatgpt.com&utm_medium=referral', '/assurance-maladie/', H),
  { canal: 'ia', page_arrivee: '/assurance-maladie/', utm_source: 'chatgpt.com', utm_medium: 'referral', ai_source: 'chatgpt' });
eq('attribution complète (google)', M.attributionDepuis('https://www.google.ch/', '', '/', H), { canal: 'google', page_arrivee: '/', referent_domaine: 'google.ch' });
eq('attribution : chemin seul tronqué, jamais la requête', M.attributionDepuis('', '?q=secret', '/' + 'a'.repeat(300), H).page_arrivee.length, 100);
eq('attribution : référent du site ignoré', M.attributionDepuis('https://guide-assurance.ch/x/', '', '/y/', H).referent_domaine, undefined);
/* Lecture : clés connues seulement, rien d'autre ne passe (pas de valeur saisie possible). */
eq('attributionLue filtre', M.attributionLue(JSON.stringify({ canal: 'google', page_arrivee: '/', nom: 'Jean', email: 'a@b.ch', utm_source: 'x', n: 3 })), { canal: 'google', page_arrivee: '/', utm_source: 'x' });
eq('attributionLue vide', M.attributionLue(null), {});
eq('attributionLue illisible', M.attributionLue('{'), {});
eq('attributionLue sans canal', M.attributionLue(JSON.stringify({ page_arrivee: '/' })), {});
/* demande_envoyee : mêmes propriétés que rappel_ouvert et assistant_vers_demande, propriétés de l'événement prioritaires. */
{
  const a = M.attributionLue(JSON.stringify(M.attributionDepuis('https://www.google.com/', '?utm_campaign=lamal', '/primes/', H)));
  const env = M.proprietesConversion('demande_envoyee', { porte: 'lamal' }, a);
  eq('demande_envoyee porte l\'attribution', env, { canal: 'google', referent_domaine: 'google.com', page_arrivee: '/primes/', utm_campaign: 'lamal', porte: 'lamal' });
  const rap = M.proprietesConversion('rappel_ouvert', { emplacement: 'tete' }, a) as Record<string, unknown>;
  const ast = M.proprietesConversion('assistant_vers_demande', { porte: 'lamal', formulaire: 'rappel' }, a) as Record<string, unknown>;
  const cle = (o: Record<string, unknown>) => ['canal', 'page_arrivee', 'utm_campaign', 'referent_domaine'].map((k) => o[k]);
  eq('mêmes propriétés d\'attribution sur les trois conversions', [cle(rap), cle(ast)], [cle(env as Record<string, unknown>), cle(env as Record<string, unknown>)]);
  eq('propriété propre prioritaire', (M.proprietesConversion('demande_envoyee', { canal: 'x' }, a) as Record<string, unknown>).canal, 'x');
  eq('événement hors conversion inchangé', M.proprietesConversion('faq_ouverte', { question_index: 1 }, a), { question_index: 1 });
  eq('sans attribution (refus) : inchangé', M.proprietesConversion('demande_envoyee', { porte: 'lamal' }, {}), { porte: 'lamal' });
}


/* File d'attente laissée à la page suivante (lib/analytics.ts) */
{
  const a: [string, Record<string, string> | undefined] = ['rappel_ouvert', { emplacement: 'tete' }];
  const b: [string, Record<string, string> | undefined] = ['faq_ouverte', undefined];
  const gardeA = M.fileAGarder(null, [a], null, false);
  eq('file : gardée sans choix', M.fileLue(gardeA), [a]);
  eq('file : deux départs rapides, la seconde page complète la file sans l’écraser', M.fileLue(M.fileAGarder(gardeA, [b], 'oui', false)), [a, b]);
  eq('file : refus, effacée (rien rejoué après une acceptation)', M.fileAGarder(gardeA, [b], 'non', false), null);
  eq('file : appareil interne, effacée (rien rejoué après ?interne=0)', M.fileAGarder(gardeA, [b], null, true), null);
  eq('file : 20 derniers au plus', M.fileLue(M.fileAGarder(JSON.stringify(Array.from({ length: 15 }, () => a)), Array.from({ length: 10 }, () => b), null, false)).length, 20);
  eq('file : contenu illisible ignoré', M.fileLue('{'), []);
  eq('file : seules les paires [nom, propriétés] passent', M.fileLue(JSON.stringify([['x', { k: 1 }], [3, {}], 'y', ['z', [1]]])), [['x', { k: 1 }], ['z', undefined]]);
  eq('file : rien à garder, rien d’écrit', M.fileAGarder(null, [], null, false), null);
}

/* Politique de mesure : elle dit ce que fait le code après un refus (aucune requête Google), jamais des « signaux sans cookie ». */
{
  const pol = readFileSync(new URL('../src/lib/content/mesure.ts', import.meta.url), 'utf8');
  eq('politique : pas de signaux sans cookie après refus', /signaux sans cookie|cookie-free signals/.test(pol), false);
  eq('politique : rien après refus (FR, EN)', /second outil ne reçoit plus rien/.test(pol) && /second tool receives nothing more/.test(pol), true);
}
/* Règle du 25.12.2026 : après « Refuser », PostHog ne se charge pas et, s'il l'était, cesse d'envoyer (opt-out). */
{
  const a = readFileSync(new URL('../src/lib/analytics.ts', import.meta.url), 'utf8');
  const demarrer = a.slice(a.indexOf('export async function demarrerPostHog'), a.indexOf('const replayVoulu'));
  eq('PostHog : pas de chargement après refus', /if \(lireChoix\(\) === "non"\) \{\s*couperPostHog\(\);\s*return;/.test(demarrer) && demarrer.indexOf('couperPostHog') < demarrer.indexOf('initPostHog'), true);
  eq('PostHog : opt-out si déjà chargé', /function couperPostHog\(\)[\s\S]{0,300}opt_out_capturing\(\)/.test(a), true);
  const ecrire = a.slice(a.indexOf('export function ecrireChoix'), a.indexOf('let modeSite'));
  eq('PostHog : coupé au clic sur Refuser', ecrire.includes('couperPostHog()'), true);
  const suivre = a.slice(a.indexOf('export function suivre'), a.indexOf('export function suivre') + 400);
  eq('PostHog : aucun événement après refus', /const refuse = lireChoix\(\) === "non";\s*if \(refuse\) return;/.test(suivre), true);
  eq('PostHog : refus pendant le chargement', /if \(lireChoix\(\) === "non"\) return couperPostHog\(\);/.test(a), true);
}
console.log(ko ? `${ko}/${n} échecs` : `mesure : ${n} vérifications OK`);
if (ko) process.exit(1);
