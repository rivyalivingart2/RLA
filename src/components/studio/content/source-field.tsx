"use client";

import { useId, useState } from "react";
import { Hint } from "@/components/studio/editor/editor-parts";
import { TextField } from "@/components/studio/editor/localized-field";
import { Radio } from "@/components/ui/choice";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/input";
import { contentLimits, type FaqDoc } from "@/features/content/docs";

export type PolicyChoice = { slug: string; title: string };
/** Where an answer comes from: a policy of the website, or words of one's own. */
export type Source = Pick<FaqDoc, "source" | "policySlug">;

type SourceFieldProps = {
  value: Source;
  onChange: (source: Source) => void;
  /** The policies to choose from. */
  policies: PolicyChoice[];
  error?: string;
};

/** Where the answer to a question comes from. One of the two ways is open at a time, and what was filled in under the other one comes back when it is chosen again. */
export function SourceField({ value, onChange, policies, error }: SourceFieldProps) {
  const id = useId();
  const [way, setWay] = useState<"policy" | "other" | null>(value.policySlug ? "policy" : value.source ? "other" : null);
  /** What was filled in last under each of the two. */
  const [kept, setKept] = useState(value);

  const change = (part: Partial<Source>) => {
    setKept({ ...kept, ...part });
    onChange({ source: value.source, policySlug: value.policySlug, ...part });
  };
  const choose = (next: "policy" | "other") => {
    setWay(next);
    onChange(next === "policy" ? { policySlug: kept.policySlug, source: "" } : { policySlug: null, source: kept.source });
  };
  /** What is wrong is said at the field it is about: the list, the text, or the two ways themselves while neither is chosen. */
  const at = (place: typeof way) => (way === place ? error : undefined);
  const gone = value.policySlug !== null && !policies.some((policy) => policy.slug === value.policySlug);

  return (
    <fieldset aria-describedby={[`${id}-hint`, at(null) && `${id}-error`].filter(Boolean).join(" ")} className="flex flex-col gap-2">
      <legend className="mb-2 text-(length:--text-small) font-semibold">Where the answer comes from</legend>
      <p id={`${id}-hint`} className="type-caption -mt-2">
        So that anyone can check later whether the answer still holds.
      </p>
      <div>
        <Radio name={`${id}-way`} checked={way === "policy"} aria-invalid={at(null) ? true : undefined} onChange={() => choose("policy")}>
          A policy of this website
        </Radio>
        {way === "policy" ? (
          <div className="flex flex-col gap-2 pb-2 pl-9">
            <Field label="Policy" hint="The answer then ends with a link to it." error={at("policy")} className="sm:max-w-80">
              <Select value={value.policySlug ?? ""} onChange={(event) => change({ policySlug: event.target.value || null })}>
                <option value="">Choose a policy</option>
                {gone ? <option value={value.policySlug ?? ""}>A policy that does not exist any more</option> : null}
                {policies.map((policy) => (
                  <option key={policy.slug} value={policy.slug}>
                    {policy.title}
                  </option>
                ))}
              </Select>
            </Field>
            {value.source ? <Hint>Also noted: {value.source}</Hint> : null}
          </div>
        ) : null}
        <Radio name={`${id}-way`} checked={way === "other"} aria-invalid={at(null) ? true : undefined} onChange={() => choose("other")}>
          Something else
        </Radio>
        {way === "other" ? (
          <TextField
            label="Source"
            hint="Only for Studio, such as: agreed with the owner on 3 March."
            error={at("other")}
            value={value.source}
            onChange={(source) => change({ source })}
            max={contentLimits.source}
            className="pb-2 pl-9"
          />
        ) : null}
      </div>
      {at(null) ? (
        <p id={`${id}-error`} className="text-(length:--text-small) text-error">
          {error}
        </p>
      ) : !error && value.source.trim() === "" && value.policySlug === null ? (
        <Hint>It is not written down yet where this answer comes from.</Hint>
      ) : null}
    </fieldset>
  );
}
