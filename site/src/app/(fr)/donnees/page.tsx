import { metaObservatoire, Observatoire } from "@/components/donnees/observatoire";

export const metadata = metaObservatoire("fr");
export default function Page() {
  return <Observatoire l="fr" />;
}
