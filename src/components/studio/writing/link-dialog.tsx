"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { leadsToStudio, linkFrom, richDocLimits } from "@/features/content/rich-doc";

/** What the window is opened for: the address of the link the cursor is in, and whether the words of the link are still to be written. */
export type LinkQuestion = { href: string; needsWords: boolean };

type LinkDialogProps = {
  open: boolean;
  question: LinkQuestion;
  ownSites: string[];
  onSave: (href: string, words: string) => void;
  onRemove: () => void;
  onClose: () => void;
  /** Puts the cursor back in the text. */
  onClosed: () => void;
};

/** The window that asks where a link leads. */
export function LinkDialog({ open, onClose, onClosed, ...form }: LinkDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent
        title={form.question.href ? "Change the link" : "Add a link"}
        closeLabel="Close"
        onOpenAutoFocus={(event) => {
          // The first field, not the cross that closes the window.
          event.preventDefault();
          (event.currentTarget as HTMLElement).querySelector("input")?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onClosed();
        }}
      >
        <LinkForm {...form} onClose={onClose} />
      </DialogContent>
    </Dialog>
  );
}

function LinkForm({ question, ownSites, onSave, onRemove, onClose }: Omit<LinkDialogProps, "open" | "onClosed">) {
  const [address, setAddress] = useState(question.href);
  const [words, setWords] = useState("");
  /** True once saving was tried. From then on what is wrong is said, and goes as soon as it is right. */
  const [tried, setTried] = useState(false);
  const wordsField = useRef<HTMLInputElement>(null);
  const addressField = useRef<HTMLInputElement>(null);

  const href = linkFrom(address, ownSites);
  const wordsError = question.needsWords && !words.trim() ? "Write the words visitors will press." : undefined;
  const inStudio = "This is an address inside Studio, which visitors cannot open. Use the page's address on the website, such as /journal/caring-for-resin.";
  const addressError = !address.trim() ? "Write or paste an address." : href ? undefined : leadsToStudio(address, ownSites) ? inStudio : "This address cannot be used. Start it with https://, or use a page of this website such as /shop.";

  const save = (event: FormEvent) => {
    event.preventDefault();
    // The window stands outside the page's own form, but React would tell that form as well.
    event.stopPropagation();
    setTried(true);
    if (wordsError) wordsField.current?.focus();
    else if (href) onSave(href, words.trim());
    else addressField.current?.focus();
  };

  return (
    // It sends nothing: the address goes into the text. `LeaveGuard` knows by the method that this is no leaving.
    <form method="dialog" noValidate onSubmit={save} className="flex flex-col gap-5">
      {question.needsWords ? (
        <Field label="Words" error={tried ? wordsError : undefined} required>
          <Input ref={wordsField} value={words} onChange={(event) => setWords(event.target.value)} maxLength={200} autoComplete="off" />
        </Field>
      ) : null}
      <Field label="Address" hint="A web address, an email address, a phone number, or a page of this website such as /shop." error={tried ? addressError : undefined} required>
        {/* Plain text for the browser: it knows only whole web addresses. A phone is asked for its keyboard with a slash and a dot. */}
        <Input ref={addressField} value={address} onChange={(event) => setAddress(event.target.value)} maxLength={richDocLimits.link} inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" />
      </Field>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="sm" className="min-h-11">
          {question.href ? "Save the link" : "Add the link"}
        </Button>
        <Button variant="outline" size="sm" className="min-h-11" onClick={onClose}>
          Cancel
        </Button>
        {question.href ? (
          <Button variant="ghost" size="sm" className="min-h-11" onClick={onRemove}>
            Take the link away
          </Button>
        ) : null}
      </div>
    </form>
  );
}
