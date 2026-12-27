"use client";

import { useId, useLayoutEffect, useRef } from "react";

/** Native, mutually exclusive segmented choice; no toggle-group runtime.
 * The label is the full hit target. Arrow keys, Space and radio semantics
 * are handled by the browser. At hydration we restore the computed state,
 * as with the native select: an early choice must not disagree with results.
 */
export function ChoixSegment<V extends string>({
  value, options, onChange, label, className = "", stretch = false,
}: {
  value: V;
  options: readonly { value: V; label: string }[];
  onChange: (value: V) => void;
  label: string;
  className?: string;
  stretch?: boolean;
}) {
  const name = useId();
  const group = useRef<HTMLFieldSetElement>(null);
  useLayoutEffect(() => {
    group.current?.querySelectorAll<HTMLInputElement>("input[type=radio]").forEach(input => {
      input.checked = input.value === value;
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <fieldset ref={group} className={`min-w-0 ${className}`}>
      <legend className="sr-only">{label}</legend>
      <div className={`flex min-w-0 ${stretch ? "w-full" : "w-fit"}`}>
        {options.map((option, i) => (
          <label key={option.value} className={`relative min-w-0 ${stretch ? "flex-1" : ""}`}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => { if (value !== option.value) onChange(option.value); }}
              className="peer sr-only"
            />
            <span className={`flex h-full min-h-12 cursor-pointer items-center justify-center whitespace-normal border border-input bg-champ px-3 py-2 text-center text-base leading-tight text-foreground hover:bg-muted peer-checked:border-foreground peer-checked:bg-foreground peer-checked:hover:bg-foreground peer-checked:font-semibold peer-checked:text-background peer-focus-visible:relative peer-focus-visible:z-10 peer-focus-visible:outline-none peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50 forced-colors:peer-checked:outline forced-colors:peer-checked:outline-2 forced-colors:peer-checked:outline-offset-[-3px] ${i === 0 ? "rounded-l-lg" : "-ml-px"} ${i === options.length - 1 ? "rounded-r-lg" : ""}`}>
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
