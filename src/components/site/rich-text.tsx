import Link from "next/link";
import type { ReactNode } from "react";
import { isSafeLink, mediaIdsOf, plainText } from "@/features/content/rich-doc";
import type { DocPicture, DocPictures, RichDoc, RichInline, RichNode, RichPicture } from "@/features/content/types";
import { localePath, splitLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { pick } from "@/i18n/localized";
import { cn } from "@/lib/utils";
import { SitePicture } from "./picture";
import { pictureShape, richLook, sentence } from "./rich-look";

type RichTextProps = {
  doc: RichDoc;
  /** The language of the page. Links to other pages of the site keep it. */
  locale?: Locale;
  /** The language the text is written in: English, on a page whose own text is not written yet. `bodyFor` gives it together with `doc`. */
  lang?: Locale;
  /** The pictures of the text. One that is missing here is left out. */
  pictures?: DocPictures;
  /** True for a piece of a page that stands under a heading of its own. */
  underHeading?: boolean;
  className?: string;
};

/** Shows a written document (a journal article, a policy) with the site's type styles. Nothing is drawn when there is nothing to see. */
export function RichText({ doc, locale = "en", lang = locale, pictures = {}, underHeading = false, className }: RichTextProps) {
  const nodes = shownNodes(doc.content, pictures);
  if (nodes.length === 0) return null;
  // A small heading belongs to the large one above it. Without one above, it is the page's second level, whatever its size, so no level is left out.
  const firstLarge = nodes.findIndex((node) => node.type === "heading" && node.attrs.level === 2);
  const small = (index: number) => (underHeading || (firstLarge >= 0 && index > firstLarge) ? "h3" : "h2");
  return (
    <div lang={lang === locale ? undefined : lang} className={cn("wrap-anywhere", className)}>
      {nodes.map((node, index) => renderNode(node, index, { locale, lang, pictures, small: small(index) }))}
    </div>
  );
}

/** The parts of a text that show something: an empty line, a heading without words and a picture that left the library do not. */
export const shownNodes = (nodes: RichNode[], pictures: DocPictures = {}): RichNode[] => nodes.filter((node) => showsSomething(node, pictures));
function showsSomething(node: RichNode, pictures: DocPictures): boolean {
  const one: RichDoc = { type: "doc", content: [node] };
  return plainText(one) !== "" || mediaIdsOf(one).some((id) => id in pictures);
}

type Look = { locale: Locale; lang: Locale; pictures: DocPictures; /** The element of a small heading. */ small: "h2" | "h3" };

function renderNode(node: RichNode, key: number, look: Look): ReactNode {
  const children = (nodes: RichNode[]) => shownNodes(nodes, look.pictures).map((child, index) => renderNode(child, index, look));
  switch (node.type) {
    case "heading": {
      const Heading = node.attrs.level === 2 ? "h2" : look.small;
      return (
        <Heading key={key} className={node.attrs.level === 2 ? richLook.heading2 : richLook.heading3}>
          <RichLine parts={node.content} locale={look.locale} />
        </Heading>
      );
    }
    case "paragraph":
      return (
        <p key={key} className={richLook.paragraph}>
          <RichLine parts={node.content} locale={look.locale} />
        </p>
      );
    case "bulletList":
    case "orderedList": {
      const List = node.type === "bulletList" ? "ul" : "ol";
      return (
        <List key={key} className={richLook[node.type]}>
          {node.content
            .filter((item) => shownNodes(item.content, look.pictures).length > 0)
            .map((item, index) => (
              <li key={index} className={richLook.listItem}>
                {children(item.content)}
              </li>
            ))}
        </List>
      );
    }
    case "blockquote":
      return (
        <blockquote key={key} className={richLook.blockquote}>
          {children(node.content)}
        </blockquote>
      );
    case "picture":
      return <TextPicture key={key} node={node} look={look} />;
  }
}

/**
 * A picture of the library in its own shape. An upright one is kept narrower,
 * so it fits on a screen. Under it stands the caption written in the text, or
 * else the library's, and always what it is when it is a design visualization.
 */
function TextPicture({ node, look: { locale, lang, pictures } }: { node: RichPicture; look: Look }) {
  const picture = pictures[node.attrs.mediaId];
  const shape = pictureShape(picture);
  const caption = captionOf(picture, locale, { text: node.attrs.caption, lang });
  return (
    <figure lang={lang === locale ? undefined : locale} className={cn(richLook.picture, shape < 1 && "max-w-md")}>
      <div className={pictureFrame} style={{ aspectRatio: shape }}>
        <SitePicture picture={picture} alt={pick(picture.alt, locale)} sizes={shape < 1 ? "(min-width: 640px) 28rem, 92vw" : "(min-width: 768px) 42rem, 92vw"} frame={shape} />
      </div>
      {caption ? <figcaption className="type-caption mt-3">{caption}</figcaption> : null}
    </figure>
  );
}

/** The edge around a picture of a text, and around the cover of an article. */
export const pictureFrame = "relative overflow-hidden rounded-(--radius-image) border border-line bg-surface";

/**
 * What stands under a picture on a page in this language: the caption written
 * for it there, or else the library's, and what it is when it is a design
 * visualization. Null when there is nothing to say.
 */
export function captionOf(picture: DocPicture, locale: Locale, written?: { text?: string; lang: Locale }): ReactNode {
  const own = written?.text?.trim();
  const caption = own || pick(picture.caption, locale).trim();
  const mark = picture.visualization ? getDictionary(locale).common.visualization : "";
  if (!caption && !mark) return null;
  return (
    <>
      {caption ? <span lang={own && written && written.lang !== locale ? written.lang : undefined}>{mark ? sentence(caption) : caption}</span> : null} {mark}
    </>
  );
}

/** One line of a document (a heading, say) with its breaks and its bold, italic and link marks. */
export function RichLine({ parts = [], locale = "en" }: { parts?: RichInline[]; locale?: Locale }) {
  return parts.map((part, index) => {
    if (part.type === "hardBreak") return <br key={index} />;
    let content: ReactNode = part.text;
    const marks = part.marks ?? [];
    if (marks.some((mark) => mark.type === "italic")) content = <em>{content}</em>;
    if (marks.some((mark) => mark.type === "bold")) content = <strong className={richLook.bold}>{content}</strong>;
    for (const mark of marks) {
      // Anything but an address the site allows is shown as plain text.
      if (mark.type !== "link" || !isSafeLink(mark.attrs.href)) continue;
      content = (
        <TextLink address={mark.attrs.href} locale={locale}>
          {content}
        </TextLink>
      );
    }
    return <span key={index}>{content}</span>;
  });
}

/** Addresses of this site that are not pages in a language: its files, and Studio. The same ones `src/proxy.ts` leaves alone. */
const noLanguage = /^\/(api|_next|brand|media|videos|images|uploads|studio)(\/|$)|^[^?#]*\.[a-z0-9]{2,4}([?#]|$)/i;

/** A link to another website, or to a page of this one, which then opens in the reader's language. */
function TextLink({ address, locale, children }: { address: string; locale: Locale; children: ReactNode }) {
  const page = address.startsWith("/") && !noLanguage.test(address);
  const href = page ? localePath(locale, splitLocale(address).path) : address;
  const Anchor = page ? Link : "a";
  return (
    <Anchor href={href} className={richLook.link}>
      {children}
    </Anchor>
  );
}
