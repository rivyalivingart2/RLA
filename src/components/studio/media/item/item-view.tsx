import type { LocalizedText } from "@/db/schema";
import { ownerChangesIt } from "@/features/media/rules";
import { Crops, frameOf, WholePicture, type Picture } from "./focus-point";
import type { EditedItem, Point } from "./item-doc";

/* The item's page where nothing can be changed: for staff, once visitors see the item. */

/** The picture, and how the website cuts it. */
export function PictureView({ picture, alt, point }: { picture: Picture; alt: string; point: Point }) {
  const frame = frameOf(picture);
  return (
    <div>
      <div className={frame.className} style={frame.style}>
        <WholePicture picture={picture} alt={alt} />
      </div>
      <Crops picture={picture} point={point} level="h2" />
    </div>
  );
}

/** The item's texts, under the line that says why they cannot be changed here. */
export function TextsView({ item, heading }: { item: EditedItem; heading: string }) {
  const inEach = (name: string, text: LocalizedText | null): [name: string, text: string | undefined, lang?: string][] => [
    [name, text?.en],
    [`${name} in Hindi`, text?.hi, "hi"],
    [`${name} in Gujarati`, text?.gu, "gu"],
  ];
  const texts = [...inEach("Description", item.alt), ...inEach("Caption", item.caption)].filter(([name, text]) => text?.trim() || name === "Description");
  return (
    <section aria-labelledby={heading} className="flex min-w-0 max-w-(--container-text) flex-col gap-4 max-xl:mt-4 xl:col-start-2">
      <h2 id={heading} className="type-studio-heading">
        Description and caption
      </h2>
      <p className="text-muted">{ownerChangesIt}</p>
      <dl className="flex flex-col gap-4">
        {texts.map(([name, text, lang]) => (
          <div key={name}>
            <dt className="text-(length:--text-small) text-muted">{name}</dt>
            <dd lang={lang} className={`whitespace-pre-line wrap-anywhere ${text?.trim() ? "" : "text-warning"}`}>
              {text?.trim() || "No description yet"}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
