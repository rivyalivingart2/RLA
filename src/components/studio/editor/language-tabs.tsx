"use client";

import { Tabs } from "radix-ui";
import { useState, type ReactNode } from "react";
import { languageName, locales, type Locale } from "@/i18n/config";
import { cn } from "@/lib/utils";
import { Hint } from "./editor-parts";

/** What a tab says of its text. "wrong" is for a problem that is pointed out inside the tab, where it may be out of sight. */
export type LanguageState = "written" | "empty" | "wrong";

const stateWords: Record<LanguageState, string> = { written: "Written", empty: "Not written", wrong: "Needs attention" };

type LanguageTabsProps = {
  /** What is written, for screen readers: "Text of the article". */
  label: string;
  states: Record<Locale, LanguageState>;
  /** Draws the field of one language. Give it `lang` for Hindi and Gujarati. */
  children: (lang: Locale, name: string) => ReactNode;
};

/**
 * A long text in three languages, one at a time. Each tab says whether its
 * text is written. A language is drawn when its tab is first opened and then
 * stays, out of sight, so going back and forth keeps the place in the text and
 * the steps that Undo can take back. Short texts use `Translations` instead.
 */
export function LanguageTabs({ label, states, children }: LanguageTabsProps) {
  const [current, setCurrent] = useState<Locale>("en");
  const [opened, setOpened] = useState<Locale[]>(["en"]);
  const open = (next: string) => {
    const lang = next as Locale;
    setCurrent(lang);
    setOpened((before) => (before.includes(lang) ? before : [...before, lang]));
  };
  return (
    <Tabs.Root value={current} onValueChange={open}>
      <Tabs.List aria-label={`${label}, by language`} className="flex border-b border-line sm:gap-2">
        {locales.map((lang) => (
          <Tabs.Trigger
            key={lang}
            value={lang}
            className={cn(
              "relative flex min-h-14 flex-1 flex-col items-start justify-center rounded-t-(--radius-button) px-2 text-left text-muted transition-colors duration-(--duration-micro) hover:bg-surface hover:text-accent-strong sm:flex-none sm:px-4",
              "after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 data-[state=active]:text-accent-strong data-[state=active]:after:bg-gold sm:after:inset-x-4",
            )}
          >
            <span className="font-semibold">{languageName[lang]}</span>
            <span className={cn("text-(length:--text-small) leading-snug", states[lang] === "wrong" ? "text-warning" : "text-muted")}>{stateWords[states[lang]]}</span>
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {locales.map((lang) => (
        // Always there, so that each tab has the panel it names.
        <Tabs.Content key={lang} value={lang} forceMount tabIndex={-1} className="flex flex-col gap-2 pt-4 data-[state=inactive]:hidden">
          {opened.includes(lang) ? (
            <>
              {lang !== "en" && states[lang] === "empty" ? <Hint>Until this is written, visitors who read {languageName[lang]} see the English text.</Hint> : null}
              {children(lang, languageName[lang])}
            </>
          ) : null}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}
