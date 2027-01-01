"use client";

import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Hint } from "./editor-parts";

/**
 * What may be typed as an address: small letters, numbers and single hyphens.
 * Spaces become hyphens and accents are dropped. A hyphen at the end stays
 * while typing and goes when the field is left.
 */
export const asAddress = (typed: string, max: number) =>
  typed
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-/, "")
    .slice(0, max);

type AddressFieldProps = {
  /** What the address leads to: "product", "article". */
  what: string;
  /** What stands before it: "/shop/", "/journal/". */
  base: string;
  /** An address as it may look: "river-channel". */
  example: string;
  value: string;
  onChange: (value: string) => void;
  max: number;
  error?: string;
  /** The address visitors may know, when the record has been public. */
  publicSlug?: string;
};

/** The last part of a page's address, and what becomes of the old one when it is changed. */
export function AddressField({ what, base, example, value, onChange, max, error, publicSlug }: AddressFieldProps) {
  return (
    <div className="flex flex-col gap-2">
      <Field label="Address" hint={`The last part of the ${what}'s page address. Small letters, numbers and hyphens, such as ${example}.`} error={error} required>
        <Input
          value={value}
          onChange={(event) => onChange(asAddress(event.target.value, max))}
          onBlur={() => {
            if (value.endsWith("-")) onChange(value.replace(/-+$/, ""));
          }}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
        />
      </Field>
      <p className="text-(length:--text-small) text-muted wrap-anywhere">
        The page address is{" "}
        <span className="text-foreground">
          {base}
          {value || "…"}
        </span>
      </p>
      {publicSlug === undefined ? null : value !== publicSlug ? (
        <Hint>
          Visitors may know this {what} at {base}
          {publicSlug}. Once the new address is published the old one keeps working: whoever opens it is sent on to the new one.
        </Hint>
      ) : (
        <Hint>Visitors may know this address. If you change it, the old one keeps working: whoever opens it is sent on to the new one.</Hint>
      )}
    </div>
  );
}
