/**
 * What a creation and a testimonial both need before they are published
 * (section 8 of docs/PLAN.md): where it comes from, how and when the customer
 * agreed, and the day it was approved. Staff only: no page of the website
 * ever shows or reads these.
 */
import { z } from "zod";
import { contentLimits, line } from "../content/docs";

export type Consent = {
  /** Where the words or photographs come from. */
  source: string;
  /** How and when the customer agreed to have them shown. */
  permission: string;
  /** The day it was approved (YYYY-MM-DD). */
  approvedOn: string | null;
};

export const consentLimits = { source: contentLimits.source, permission: 300 } as const;

/** The three fields of a draft's schema. */
export const consentShape = {
  source: line(consentLimits.source, "The source"),
  permission: line(consentLimits.permission, "The permission"),
  approvedOn: z.iso.date("Choose the approval date from the calendar.").nullable(),
};

/** What of the three is missing or cannot be. `today` is the date in India (`todayInIndia`). */
export function consentProblems({ source, permission, approvedOn }: Consent, today: string): string[] {
  const problems: string[] = [];
  if (!source) problems.push("Write the source: where this comes from, and who gave it.");
  if (!permission) problems.push("Write the permission: how and when the customer agreed to have this shown.");
  if (!approvedOn) problems.push("Choose the approval date.");
  else if (approvedOn > today) problems.push("The approval date is in the future. Choose the day it was approved.");
  return problems;
}

/** The three as the edit history names them. */
export const changedConsentParts = (before: Consent, after: Consent): [string, boolean][] => [
  ["Source", before.source !== after.source],
  ["Permission", before.permission !== after.permission],
  ["Approval date", before.approvedOn !== after.approvedOn],
];
