import { ChevronRight } from "lucide-react";
import { dateTime } from "@/components/studio/format";
import type { FaqDoc } from "@/features/content/docs";
import type { DeletedFaq } from "@/features/content/records";
import { languageName, locales } from "@/i18n/config";

/** Under the list of questions, closed until it is opened: what the deleted ones said last, so that one can be written again by hand. Draws nothing while none was deleted. */
export function DeletedQuestions({ questions }: { questions: DeletedFaq[] }) {
  if (questions.length === 0) return null;
  return (
    <details className="group mt-8 max-w-(--container-text) rounded-(--radius-card) border border-line">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-(--radius-card) px-3 text-(length:--text-small) font-semibold [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-accent transition-transform duration-(--duration-micro) group-open:rotate-90" />
        Deleted questions ({questions.length})
      </summary>
      <p className="border-t border-line px-3 pt-3 text-(length:--text-small) text-muted">Only the owner sees these. To use one again, copy its words into a new question.</p>
      <ul role="list" className="px-3">
        {questions.map(({ id, deletedAt, deletedBy, doc, draft }) => (
          <li key={id} className="border-b border-line py-4 last:border-b-0">
            <h2 className="font-sans text-(length:--text-body) font-semibold tracking-normal wrap-anywhere">{(draft ?? doc).question.en || doc.question.en || "A question without words"}</h2>
            <p className="text-(length:--text-small) text-muted">
              Deleted {deletedBy ? `by ${deletedBy} ` : ""}on {dateTime(deletedAt)}
            </p>
            <LastText doc={doc} />
            {draft ? (
              <>
                <h3 className="mt-4 font-sans text-(length:--text-small) font-semibold tracking-normal">The draft that was not published</h3>
                <LastText doc={draft} />
              </>
            ) : null}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Every word of one version, under its name. What was empty is left out. */
function LastText({ doc }: { doc: FaqDoc }) {
  const words = locales.flatMap((locale) => {
    const named = (what: string) => (locale === "en" ? what : `${what} in ${languageName[locale]}`);
    return [
      { name: named("Question"), text: doc.question[locale], lang: locale },
      { name: named("Answer"), text: doc.answer[locale], lang: locale },
    ];
  });
  const lines = [...words, { name: "Topic", text: doc.topic, lang: "en" }, { name: "Source", text: doc.source, lang: "en" }, { name: "Linked policy", text: doc.policySlug, lang: "en" }, { name: "Address", text: `/faq/${doc.slug}`, lang: "en" }];
  return (
    <dl className="mt-2">
      {lines.flatMap(({ name, text, lang }) =>
        text ? (
          <div key={name} className="grid gap-x-4 py-1 sm:grid-cols-[10rem_1fr]">
            <dt className="text-(length:--text-small) text-muted">{name}</dt>
            <dd lang={lang} className="wrap-anywhere whitespace-pre-line">
              {text}
            </dd>
          </div>
        ) : [],
      )}
    </dl>
  );
}
