import type { LocalizedText } from "../../db/schema";
import { translationFiles } from "../../i18n/dictionaries";
import type { CatalogueField } from "../products/types";

type Text = typeof translationFiles.en.order.custom;

/** One text of the custom-order form in every language that has it. */
const text = (pickText: (custom: Text) => string): LocalizedText => {
  const optional = (custom: unknown) => {
    try {
      return custom ? pickText(custom as Text) || undefined : undefined;
    } catch {
      return undefined;
    }
  };
  return {
    en: pickText(translationFiles.en.order.custom),
    hi: optional((translationFiles.hi as { order?: { custom?: unknown } }).order?.custom),
    gu: optional((translationFiles.gu as { order?: { custom?: unknown } }).order?.custom),
  };
};

/**
 * The questions of the custom-order form: an idea that is not in the
 * catalogue. They are shaped like a product's own questions so both forms
 * are shown, checked and saved by the same code.
 */
export function customOrderFields(): CatalogueField[] {
  const kinds = ["furniture", "memory", "gift", "other"] as const;
  return [
    {
      key: "kind",
      type: "select",
      label: text((custom) => custom.kind),
      options: kinds.map((kind) => ({ value: kind, label: text((custom) => custom.kinds[kind]) })),
      required: true,
    },
    { key: "idea", type: "text", label: text((custom) => custom.idea), hint: text((custom) => custom.ideaHint), options: [], required: true, maxLength: 1200 },
    { key: "size", type: "text", label: text((custom) => custom.size), options: [], required: false },
  ];
}
