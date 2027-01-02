"use client";

import { useCallback, useMemo, useState } from "react";
import { hideText } from "@/components/studio/content/content-doc";
import type { ContentEditorProps } from "@/components/studio/content/page-editor";
import { consentActions } from "@/components/studio/creations/consent-actions";
import { consentFrame } from "@/components/studio/creations/consent-doc";
import { PermissionPart } from "@/components/studio/creations/permission-part";
import type { LeftPicture } from "@/components/studio/deleted-note";
import { checkWith, type EditorServer } from "@/components/studio/editor/draft-doc";
import { EditorFrame } from "@/components/studio/editor/editor-frame";
import { Section } from "@/components/studio/editor/editor-parts";
import { TextField, Translations } from "@/components/studio/editor/localized-field";
import { PictureField } from "@/components/studio/editor/picture-field";
import { useDraftEditor } from "@/components/studio/editor/use-draft-editor";
import { counted } from "@/components/studio/format";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/input";
import type { StudioMedia } from "@/features/media/studio";
import { testimonialDocSchema, testimonialLimits, type TestimonialDoc } from "@/features/testimonials/doc";
import { QuotePreview } from "./quote-preview";
import { asPhoto, onlyRealPhoto, problemsOnPage, testimonialPartOf, testimonialParts, type Photos, type TestimonialPart } from "./testimonial-doc";

type TestimonialEditorProps = ContentEditorProps & {
  testimonial: EditorServer<TestimonialDoc> & { id: string };
  /** What the library says of the photo of the published version and of the draft, by their id. */
  photos: Photos;
  /** The photo, when it is used nowhere once this is deleted. */
  left: LeftPicture[];
  /** Today's date in India (YYYY-MM-DD). */
  today: string;
  staffId: string;
};

const checkTestimonial = (work: TestimonialDoc) => checkWith<TestimonialDoc>(testimonialDocSchema, work);
const { rating: stars } = testimonialLimits;

/** The editor of a testimonial: what a customer said, the name they agreed to, and their permission. It has no page of its own, so how it looks is shown here. */
export function TestimonialEditor({ testimonial, photos, left, today, revisions, revisionLimit, idleMinutes, staffId, owner }: TestimonialEditorProps) {
  const { id, published } = testimonial;
  /** Photos chosen since the page was loaded. What the server says of one is newer. */
  const [picked, setPicked] = useState<Photos>({});
  const known = useMemo(() => ({ ...picked, ...photos }), [picked, photos]);
  const problems = useCallback((doc: TestimonialDoc) => problemsOnPage(doc, known, today), [known, today]);

  const editor = useDraftEditor<TestimonialDoc, TestimonialDoc, TestimonialPart>({
    what: "testimonial",
    server: testimonial,
    owner,
    idleMinutes,
    parts: testimonialParts,
    partOf: testimonialPartOf,
    open: (doc) => doc,
    check: checkTestimonial,
    problems,
    actions: consentActions("testimonial", { id }, left),
  });
  const { work, set, shown, ids } = editor;
  const error = (about: RegExp) => shown.find((problem) => testimonialPartOf(problem) === "person" && about.test(problem));
  const setPhoto = (photoId: string | null, chosen?: StudioMedia) => {
    const photo = chosen && asPhoto(chosen);
    if (photo) setPicked((before) => ({ ...before, [chosen.id]: photo }));
    set({ photoId });
  };

  return (
    <EditorFrame
      editor={editor}
      {...consentFrame("testimonial", { id, slug: id, status: testimonial.status })}
      title={work.authorName.trim() || "Testimonial without a name"}
      name={published.authorName ? `the testimonial of ${published.authorName}` : "this testimonial"}
      previewHref={null}
      websiteHref="/en/testimonials"
      hideText={hideText("testimonial", id)}
      revisions={revisions}
      revisionLimit={revisionLimit}
    >
      <Section id={ids.quote} title="What the customer said">
        <TextField
          label="Quote"
          hint={`In their own words, from ${testimonialLimits.quoteMin} to ${testimonialLimits.quote} characters. Do not improve it. The website adds the quotation marks. If they said it in Hindi or Gujarati, translate it here as closely as you can and put their own words under Translations.`}
          value={work.quote.en}
          error={shown.find((problem) => testimonialPartOf(problem) === "quote")}
          onChange={(en) => set({ quote: { ...work.quote, en } })}
          max={testimonialLimits.quote}
          rows={6}
          required
        />
        <Translations items={[{ label: "Quote", text: work.quote, onChange: (quote) => set({ quote }), max: testimonialLimits.quote, rows: 6 }]} />
      </Section>

      <Section id={ids.person} title="Who said it">
        <TextField
          label="Name"
          hint="Exactly as the customer agreed to be named: a full name, a first name or initials."
          value={work.authorName}
          error={error(/\bname\b/)}
          onChange={(authorName) => set({ authorName })}
          max={testimonialLimits.authorName}
          required
        />
        <TextField
          label="City or occasion"
          hint='Shown under the name. If the English quote is your translation, say so here, such as "translated from Gujarati". Under Translations, leave those words out.'
          value={work.authorDetail.en}
          error={error(/\bdetail\b/)}
          onChange={(en) => set({ authorDetail: { ...work.authorDetail, en } })}
          max={testimonialLimits.authorDetail}
          optional
        />
        <Translations items={[{ label: "City or occasion", text: work.authorDetail, onChange: (authorDetail) => set({ authorDetail }), max: testimonialLimits.authorDetail }]} />
        <Field label="Stars" hint="Only as the customer gave them. Leave it at None given when they gave no stars." error={error(/\brating\b/)}>
          <div className="sm:max-w-64">
            <Select value={work.rating ?? ""} onChange={(event) => set({ rating: event.target.value ? Number(event.target.value) : null })}>
              <option value="">None given</option>
              {Array.from({ length: stars.max - stars.min + 1 }, (_, index) => stars.max - index).map((number) => (
                <option key={number} value={number}>
                  {counted(number, "star", "stars")}
                </option>
              ))}
            </Select>
          </div>
        </Field>
        <PictureField
          label="Photo (optional)"
          hint={`Only one the customer agreed to have shown. When you upload it, choose "Real photograph". Describe what can be seen, without the name: the library keeps the description when the testimonial is deleted.`}
          error={error(/\bphoto\b|^A picture /)}
          value={work.photoId}
          onChange={setPhoto}
          empty="None. The quote is shown without a photo."
          pictures={photos}
          what="testimonial"
          staffId={staffId}
          onlyReal={onlyRealPhoto}
        />
      </Section>

      <PermissionPart id={ids.permission} what="testimonial" value={work} onChange={set} shown={shown} today={today} />

      <Section id={ids.looks} title="This is how it looks" note="As visitors will read it, with what stands in the fields now.">
        <QuotePreview id={id} doc={work} photo={known[work.photoId ?? ""]} />
      </Section>
    </EditorFrame>
  );
}
