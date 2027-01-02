"use client";

import { LoaderCircle } from "lucide-react";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { LoginLink } from "@/components/studio/login-link";
import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { addressRefusals, instagramLink, longestAddress } from "@/features/instagram/rules";
import { addInstagramPostAction } from "@/features/instagram/studio-actions";
import { loginEnded } from "@/lib/auth/constants";

/** The field that adds a post by its address. A refusal stands at the field, and what was pasted stays in it. */
export function AddPost({ account, onAdded }: { /** The studio's own account, "@name", from Settings. */ account?: string; /** Told what the server says of it. */ onAdded: (answer: string) => void }) {
  const [pasted, setPasted] = useState("");
  const [error, setError] = useState<string>();
  const [adding, startAdding] = useTransition();
  const field = useRef<HTMLInputElement>(null);

  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (adding) return;
    const refuse = (why: string) => {
      setError(why);
      field.current?.focus();
    };
    // The same check the server makes, so that a wrong address needs no waiting.
    const link = instagramLink(pasted);
    if (typeof link === "string") return refuse(addressRefusals[link]);
    const form = new FormData(event.currentTarget);
    setError(undefined);
    startAdding(async () => {
      try {
        const answer = await addInstagramPostAction(form);
        if (answer.error) return refuse(answer.error);
        onAdded(answer.done ?? "");
        setPasted("");
      } catch (thrown) {
        // The person's access has changed, and the browser is on its way to another page.
        if (!sentElsewhere(thrown)) refuse("It was not added. Check your connection and try again.");
      }
    });
  };

  return (
    <form onSubmit={add} noValidate className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Address of a post or reel" hint={`Open the post on Instagram, choose Copy link, and paste it here. Only posts from your own account${account ? `, ${account}` : ""}: visitors read that it is yours.`} error={error} className="min-w-0 flex-1 basis-80">
          <Input
            ref={field}
            name="address"
            inputMode="url"
            value={pasted}
            onChange={(event) => {
              setPasted(event.target.value);
              setError(undefined);
            }}
            maxLength={longestAddress}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </Field>
        {/* Level with the field, also while an error stands under it. */}
        <Button type="submit" className={error ? "self-center" : undefined} aria-disabled={adding || undefined} aria-busy={adding || undefined}>
          {adding ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
          Add the post
        </Button>
      </div>
      {error === loginEnded ? <LoginLink /> : null}
    </form>
  );
}
