"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import type { SettingsAnswer } from "@/features/settings/types";

type Message = { tone: "success" | "info" | "error"; text: string; loggedOut?: boolean };

type SettingsFormOptions<Values> = {
  /** The values as the page read them, handed on as they came: another object means another answer of the server. */
  given: Values;
  /** The values as one line of text, the same for two that the server keeps alike. */
  lineOf: (values: Values) => string;
  /** The server action. `seen` is what the form was opened with, by which the server notices that someone else has changed it. */
  send: (input: { values: Values; seen: Values; overwrite?: true }) => Promise<SettingsAnswer<Extract<keyof Values, string>>>;
};

/**
 * One form of the Settings screen: what is typed, whether it is saved, and
 * what the server said. What was typed stays on the page until it is saved,
 * also when the login has ended or someone else was first.
 *
 * With something unsaved the form keeps the values it was opened with, also
 * when the page comes afresh from the server, as it does after the other form
 * was saved. They go along with the save as `seen`.
 */
export function useSettingsForm<Values extends object>({ given, lineOf, send }: SettingsFormOptions<Values>) {
  type Problems = Partial<Record<Extract<keyof Values, string>, string>>;
  const router = useRouter();
  const [values, setValues] = useState(given);
  /** The values as the server has them. Anything else in the form is unsaved. */
  const [saved, setSaved] = useState(given);
  /** The data the form was last filled from. */
  const [filledFrom, setFilledFrom] = useState(given);
  /** What is wrong, by the name of its field. */
  const [problems, setProblems] = useState<Problems>({});
  const [message, setMessage] = useState<Message | null>(null);
  /** Someone else's save that got in first. */
  const [conflict, setConflict] = useState<{ by: string; at: string } | null>(null);
  /** True while "Open their version" waits for the server. */
  const [opening, setOpening] = useState(false);
  const [busy, startTransition] = useTransition();
  /** Where keyboard focus should go once the screen has caught up. */
  const [focusAsk, setFocusAsk] = useState<{ id: number; target: "heading" | "conflict" | "field" } | null>(null);
  const element = useRef<HTMLFormElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const attention = useRef<HTMLDivElement>(null);
  const focused = useRef(0);
  const unsaved = lineOf(values) !== lineOf(saved);
  const askFocus = (target: "heading" | "conflict" | "field") => setFocusAsk((before) => ({ id: (before?.id ?? 0) + 1, target }));

  // What the last save said is old news when the person comes back to the page.
  useLayoutEffect(() => () => setMessage(null), []);

  // New data from the server, taken over while nothing is on its way, and only when nothing of the person's would be lost.
  if (given !== filledFrom && !busy && (opening || !unsaved)) {
    setFilledFrom(given);
    setValues(given);
    setSaved(given);
    setConflict(null);
    setProblems({});
    if (opening) {
      setOpening(false);
      setMessage({ tone: "info", text: "Their version is open." });
      askFocus("heading");
    }
  }
  // "Open their version" came back with nothing new: the server could not be reached.
  if (opening && !busy && given === filledFrom) {
    setOpening(false);
    setMessage({ tone: "error", text: "Their version could not be loaded. Check your connection and try again." });
  }

  useEffect(() => {
    if (!focusAsk || focused.current === focusAsk.id) return;
    focused.current = focusAsk.id;
    const wrong = element.current?.querySelector<HTMLElement>("[aria-invalid=true]");
    ({ heading: heading.current, conflict: attention.current, field: wrong })[focusAsk.target]?.focus();
  }, [focusAsk]);

  const change = (patch: Partial<Values>) => {
    setValues((before) => ({ ...before, ...patch }));
    setMessage(null);
    // A mistake is pointed out until its field is changed.
    setProblems((before) => Object.fromEntries(Object.entries(before).filter(([name]) => !(name in patch))) as Problems);
  };

  /** Sends the form. With `overwrite` it takes the place of whatever the server has by now. */
  const save = (overwrite = false) => {
    if (busy) return;
    setMessage(null);
    if (!unsaved) return setMessage({ tone: "info", text: conflict ? "There is nothing new of yours to save. Open their version to carry on." : "There is nothing new to save." });
    setProblems({});
    startTransition(async () => {
      try {
        const answer = await send({ values, seen: saved, ...(overwrite ? { overwrite } : {}) });
        if ("done" in answer) {
          // What was sent is saved. Anything typed while it was on its way is still unsaved.
          setSaved(values);
          setConflict(null);
          setMessage({ tone: "success", text: answer.done });
          // The warning is gone, and the pressed button with it.
          if (overwrite) askFocus("heading");
        } else if (answer.conflict) {
          // The same warning a second time would look as if the button had done nothing.
          if (conflict) setMessage({ tone: "error", text: "Yours is still not saved. Choose above which version to keep." });
          setConflict(answer.conflict);
          askFocus("conflict");
        } else {
          setMessage({ tone: "error", text: answer.error, loggedOut: answer.loggedOut });
          if (!answer.fields) return;
          setProblems(answer.fields);
          askFocus("field");
        }
      } catch (error) {
        setMessage({
          tone: "error",
          text: sentElsewhere(error)
            ? "That was not saved: Studio opened another page instead, because your access has changed."
            : "That was not saved. Check your connection and try again. What you typed is still here.",
        });
      }
    });
  };

  const openTheirs = () => {
    if (busy) return;
    setMessage(null);
    setOpening(true);
    startTransition(() => router.refresh());
  };

  return { values, saved, unsaved, change, problems, message, conflict, busy, opening, save, openTheirs, element, heading, attention };
}

export type SettingsForm<Values extends object> = ReturnType<typeof useSettingsForm<Values>>;
