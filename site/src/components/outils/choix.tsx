"use client";

import { useLayoutEffect, useRef } from "react";
import { ChevronDownIcon } from "lucide-react";

export type Option<V extends string | number> = { value: V; label: string };
export type ChoixProps<V extends string | number> = {
  id: string;
  name?: string;
  value: V;
  options: readonly Option<V>[];
  onChange: (v: V) => void;
  disabled?: boolean;
  describedBy?: string;
  labelledBy?: string;
};

/* Le sélecteur natif s'ouvre dès l'arrivée du HTML, mais l'outil ne connaît que les choix faits après l'hydratation.
   Un choix plus précoce, ou rétabli par le navigateur au rechargement, resterait affiché sans être calculé (« Vaud » au
   menu, Genève dans le résultat). Au montage, le menu revient donc à la valeur que l'outil utilise. Reprendre le choix
   (onChange) effacerait un texte saisi au même moment et compterait une utilisation à chaque rechargement.
   L’index permet de restituer le type d’origine (p. ex. franchise numérique ou code texte). */
export function Choix<V extends string | number>({
  id, name, value, options, onChange, disabled, describedBy, labelledBy,
}: ChoixProps<V>) {
  const champ = useRef<HTMLSelectElement>(null);
  useLayoutEffect(() => {
    const index = options.findIndex((o) => o.value === value);
    if (champ.current && index >= 0) champ.current.selectedIndex = index;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="relative w-full min-w-0">
      <select
        ref={champ}
        id={id}
        name={name}
        value={value}
        disabled={disabled}
        aria-describedby={describedBy}
        aria-labelledby={labelledBy}
        data-slot="select-trigger"
        data-ph-mask=""
        className="ph-sensitive block h-12 w-full min-w-0 max-w-full appearance-none truncate rounded-lg border border-input bg-champ py-2 pr-10 pl-3 text-[17px] text-foreground transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 forced-colors:appearance-auto"
        onChange={(event) => {
          const option = options[event.currentTarget.selectedIndex];
          if (option) onChange(option.value);
        }}
      >
        {options.map((option) => (
          <option key={String(option.value)} value={option.value}>{option.label}</option>
        ))}
      </select>
      <ChevronDownIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground forced-colors:hidden" />
    </div>
  );
}
