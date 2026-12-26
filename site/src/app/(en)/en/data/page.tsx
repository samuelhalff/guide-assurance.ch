import { metaObservatoire, Observatoire } from "@/components/donnees/observatoire";

export const metadata = metaObservatoire("en");
export default function Page() {
  return <Observatoire l="en" />;
}
