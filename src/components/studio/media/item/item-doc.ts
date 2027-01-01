/* What the page of one library item works with, and how it tells a change. No server imports. */
import type { LocalizedText } from "@/db/schema";
import { mediaDetailsSchema, type SaveMedia } from "@/features/media/rules";
import type { MediaItem } from "@/features/media/studio";

/** The point that stays in view, in percent from the left and from the top. */
export type Point = { x: number; y: number };

export const middle: Point = { x: 50, y: 50 };

/** What the form needs of the item. */
export type EditedItem = Pick<MediaItem, "id" | "kind" | "src" | "srcSet" | "videoSrc" | "alt" | "caption" | "visualization" | "width" | "height" | "focalX" | "focalY">;

/** What can be changed on the page. */
export type ItemForm = { alt: LocalizedText; caption: LocalizedText; point: Point; visualization: boolean };

export const formOf = (item: EditedItem): ItemForm => ({
  alt: item.alt,
  caption: item.caption ?? { en: "" },
  point: { x: item.focalX, y: item.focalY },
  visualization: item.visualization,
});

/** A value written out the way it is saved, so that a space at the end or an emptied translation is no change. */
function written(value: ItemForm[keyof ItemForm]): string {
  if (typeof value === "boolean") return String(value);
  return JSON.stringify("x" in value ? [value.x, value.y] : [value.en, value.hi ?? "", value.gu ?? ""].map((text) => text.trim()));
}

const parts = ["alt", "caption", "point", "visualization"] as const;

export const sameForm = (a: ItemForm, b: ItemForm): boolean => parts.every((part) => written(a[part]) === written(b[part]));

/**
 * What is sent. Whether it is a design visualization goes along only when that
 * was changed: staff may not send it at all. `before` is what the form was
 * opened with. The server compares it with what it holds, and so notices when
 * someone else has changed the item in the meantime.
 */
export const detailsOf = (id: string, form: ItemForm, before: ItemForm): SaveMedia => ({
  id,
  alt: form.alt,
  caption: form.caption,
  focalX: form.point.x,
  focalY: form.point.y,
  ...(form.visualization === before.visualization ? {} : { visualization: form.visualization }),
  seen: { alt: before.alt, caption: isEmpty(before.caption) ? null : before.caption, focalX: before.point.x, focalY: before.point.y, visualization: before.visualization },
});
const isEmpty = (text: LocalizedText) => !(text.en || text.hi || text.gu);

/** What is wrong, at the field it belongs to. */
export type ItemProblems = { alt?: string; caption?: string; other?: string };

/** Looks at a form before it is sent: what the server would refuse, or else the form as the server will keep it. */
export function checkForm(details: SaveMedia, form: ItemForm): { ok: true; kept: ItemForm } | { ok: false; problems: ItemProblems } {
  const checked = mediaDetailsSchema.safeParse(details);
  if (checked.success) {
    const { alt, caption, focalX, focalY } = checked.data;
    return { ok: true, kept: { alt, caption: caption ?? { en: "" }, point: { x: focalX, y: focalY }, visualization: form.visualization } };
  }
  const problems: ItemProblems = {};
  for (const { path, message } of checked.error.issues) {
    const field = path[0] === "alt" || path[0] === "caption" ? path[0] : "other";
    problems[field] ??= message;
  }
  return { ok: false, problems };
}
