/* What the page of one library item works with, and how it tells a change. No server imports. */
import type { LocalizedText } from "@/db/schema";
import { mediaDetailsSchema, type MediaDetailsForm, type MediaKind } from "@/features/media/rules";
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

/** The form after the page has come afresh from the server: what was changed here stays, the rest is what the server holds now. */
export function followServer(form: ItemForm, before: ItemForm, now: ItemForm): ItemForm {
  const changed = (part: keyof ItemForm) => written(form[part]) !== written(before[part]);
  return {
    alt: changed("alt") ? form.alt : now.alt,
    caption: changed("caption") ? form.caption : now.caption,
    point: changed("point") ? form.point : now.point,
    visualization: changed("visualization") ? form.visualization : now.visualization,
  };
}

/** What is sent. Whether it is a design visualization goes along only when that was changed: staff may not send it at all. */
export const detailsOf = (id: string, form: ItemForm, before: ItemForm): MediaDetailsForm => ({
  id,
  alt: form.alt,
  caption: form.caption,
  focalX: form.point.x,
  focalY: form.point.y,
  ...(form.visualization === before.visualization ? {} : { visualization: form.visualization }),
});

/** What is wrong, at the field it belongs to. */
export type ItemProblems = { alt?: string; caption?: string; other?: string };

/** What the server would refuse, found before anything is sent. Undefined when it may be sent. */
export function problemsOf(details: MediaDetailsForm): ItemProblems | undefined {
  const checked = mediaDetailsSchema.safeParse(details);
  if (checked.success) return undefined;
  const problems: ItemProblems = {};
  for (const { path, message } of checked.error.issues) {
    const field = path[0] === "alt" || path[0] === "caption" ? path[0] : "other";
    problems[field] ??= message;
  }
  return problems;
}

/** The names of both kinds of picture and film, as the library calls them everywhere. */
export const shows = (kind: MediaKind, visualization: boolean): string => (visualization ? "Design visualization" : `${kind === "video" ? "Film" : "Photo"} of a real finished piece`);

/** What the item is called in a sentence. */
export const nounOf = (kind: MediaKind): "picture" | "video" => (kind === "video" ? "video" : "picture");
