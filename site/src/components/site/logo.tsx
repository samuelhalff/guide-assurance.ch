import Link from "next/link";
import { DICT, type Locale } from "@/lib/i18n";

/* Bouquetin (silhouette, brand/logo-silhouette.svg) en SVG en ligne : il prend la couleur du texte et suit le thème. */
export function LogoSilhouette({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="248 37 958 958" width="38" height="38" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M997.0 406.0 L978.0 388.0 L934.0 385.0 L904.0 350.0 L904.0 328.0 L875.0 326.0 L811.0 366.0 L742.0 464.0 L678.0 512.0 L577.0 526.0 L542.0 470.0 L486.0 513.0 L486.0 578.0 L420.0 734.0 L381.0 766.0 L348.0 855.0 L340.0 995.0 L404.0 987.0 L394.0 949.0 L398.0 869.0 L449.0 809.0 L489.0 789.0 L500.0 796.0 L525.0 951.0 L585.0 947.0 L553.0 835.0 L566.0 790.0 L633.0 742.0 L725.0 740.0 L758.0 957.0 L805.0 960.0 L859.0 943.0 L855.0 910.0 L833.0 881.0 L835.0 806.0 L868.0 718.0 L919.0 675.0 L945.0 616.0 L929.0 582.0 L933.0 545.0 L979.0 528.0Z" />
      <path fill="currentColor" d="M894.0 107.0 L929.0 176.0 L937.0 217.0 L932.0 271.0 L903.0 342.5 L903.0 346.3 L932.0 383.0 L949.6 387.1 L962.3 387.9 L974.0 385.0 L1000.0 403.0 L1052.0 363.0 L1088.0 321.0 L1113.0 259.0 L1109.0 187.0 L1079.0 136.0 L1021.0 95.0 L982.0 83.0 L1040.0 146.0 L1063.0 193.0 L1059.0 244.0 L1025.0 291.0 L995.0 308.0 L996.0 222.0 L968.0 147.0 L937.0 103.0 L899.0 68.0 L853.0 43.0 L828.0 37.0Z" />
    </svg>
  );
}

/* prefetch={false} : le lien du logo est dans toutes les pages ; son préchargement faisait télécharger la charge utile de l'accueil,
   son code et son image, sur des pages qui ne les affichent pas.
   Bloc logo : silhouette + « GUIDE / ASSURANCE » (Archivo large, 13 px).
   Nom accessible = texte visible (« GUIDE ASSURANCE », espace entre les deux lignes) + « , accueil » lu seulement :
   pas d'aria-label, qui masquerait le texte visible (WCAG 2.5.3). */
export function Marque({ locale = "fr" }: { locale?: Locale }) {
  return (
    <Link className="marque" prefetch={false} href={locale === "en" ? "/en/" : "/"} >
      <LogoSilhouette />
      <span className="mot">
        <span>GUIDE</span> <span>ASSURANCE</span>
      </span>
      <span className="sr-only">{DICT[locale].marqueSuite}</span>
    </Link>
  );
}
