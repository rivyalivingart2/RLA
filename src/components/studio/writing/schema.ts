/*
 * What the writing area can hold: the same blocks and marks, with the same
 * limits, as `richDocSchema` (src/features/content/rich-doc.ts), which the
 * server saves by. tests/unit/rich-doc.test.ts compares the two; change both
 * together. No React and no browser here, so the test can use it.
 *
 * The plain parts come from Tiptap's starter kit. The parts written out below
 * would bring more with them there: a number a list starts from, a target and
 * a title of a link, pictures and headings inside a list.
 */
import { Mark, mergeAttributes, Node, wrappingInputRule, type Extensions } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { z } from "zod";
import { isSafeLink, linkFrom, richDocLimits } from "@/features/content/rich-doc";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    headingBlock: {
      /** Makes the chosen lines headings of this size, or plain text again when they are. */
      toggleHeading: (level: 2 | 3) => ReturnType;
    };
    numberedList: { toggleOrderedList: () => ReturnType };
    quote: { toggleQuote: () => ReturnType };
  }
}

/** The classes of each part, so that a text looks as it will on the website: see `richLook`. Without them it is only a schema. */
export type TextLook = Partial<Record<"heading2" | "heading3" | "paragraph" | "bulletList" | "orderedList" | "listItem" | "blockquote" | "bold" | "link", string>>;
type Looks = { look: string };
const noLook = (): Looks => ({ look: "" });
/** What a part is drawn with: its own attributes and its class. */
const drawn = (attributes: Record<string, unknown>, look: string | undefined) => (look ? mergeAttributes({ class: look }, attributes) : attributes);

/** Refuses a value the server would refuse. ProseMirror asks for it as an error. */
const only = (fits: (value: unknown) => boolean) => (value: unknown) => {
  if (!fits(value)) throw new RangeError("This value is not allowed here.");
};

/** Two sizes. A page's own title is the largest heading there is, so what is pasted as one becomes a heading. */
const Heading = Node.create<{ looks: Record<number, string | undefined> }>({
  name: "heading",
  group: "block",
  content: "inline*",
  defining: true,
  addOptions: () => ({ looks: {} }),
  // Each attribute here says itself how it is read from HTML. Left to Tiptap, whatever the pasted element has under that name would be taken.
  addAttributes: () => ({ level: { default: 2, rendered: false, parseHTML: (element: HTMLElement) => (/^H[12]$/.test(element.tagName) ? 2 : 3), validate: only((level) => level === 2 || level === 3) } }),
  parseHTML: () => [1, 2, 3, 4, 5, 6].map((size) => ({ tag: `h${size}` })),
  renderHTML({ node, HTMLAttributes }) {
    return [`h${node.attrs.level}`, drawn(HTMLAttributes, this.options.looks[node.attrs.level]), 0];
  },
  addCommands() {
    return {
      toggleHeading:
        (level) =>
        ({ commands }) =>
          commands.toggleNode(this.name, "paragraph", { level }),
    };
  },
});

const OrderedList = Node.create<Looks>({
  name: "orderedList",
  group: "block list",
  content: "listItem+",
  addOptions: noLook,
  parseHTML: () => [{ tag: "ol" }],
  renderHTML({ HTMLAttributes }) {
    return ["ol", drawn(HTMLAttributes, this.options.look), 0];
  },
  addCommands() {
    return {
      toggleOrderedList:
        () =>
        ({ commands }) =>
          commands.toggleList(this.name, "listItem"),
    };
  },
  addKeyboardShortcuts() {
    return { "Mod-Shift-7": () => this.editor.commands.toggleOrderedList() };
  },
  // Only "1. " starts a list: every list counts from 1, so "3. " would change into "1. ".
  addInputRules() {
    return [wrappingInputRule({ find: /^1[.)]\s$/, type: this.type })];
  },
});

/** A point starts with a paragraph. More of them, and a smaller list, may follow it. */
const ListItem = Node.create<Looks>({
  name: "listItem",
  content: "paragraph (paragraph | bulletList | orderedList)*",
  defining: true,
  addOptions: noLook,
  parseHTML: () => [{ tag: "li" }],
  renderHTML({ HTMLAttributes }) {
    return ["li", drawn(HTMLAttributes, this.options.look), 0];
  },
  addKeyboardShortcuts() {
    return {
      Enter: () => this.editor.commands.splitListItem(this.name),
      // One step in, one step out. Tab is left to the browser, so nobody is caught in the text.
      "Mod-]": () => this.editor.commands.sinkListItem(this.name),
      "Mod-[": () => this.editor.commands.liftListItem(this.name),
    };
  },
});

const Blockquote = Node.create<Looks>({
  name: "blockquote",
  group: "block",
  content: "paragraph+",
  defining: true,
  addOptions: noLook,
  parseHTML: () => [{ tag: "blockquote" }],
  renderHTML({ HTMLAttributes }) {
    return ["blockquote", drawn(HTMLAttributes, this.options.look), 0];
  },
  addCommands() {
    return {
      toggleQuote:
        () =>
        ({ editor, chain }) =>
          editor.isActive(this.name) ? chain().clearNodes().run() : chain().clearNodes().wrapIn(this.name).run(),
    };
  },
});

/** Where a pasted link leads, or null when the site does not allow it. It is not guessed at, as a typed address is: a page may name its links in ways of its own. */
function pastedLink(element: HTMLElement, ownSites: string[]): string | null {
  const address = (element.getAttribute("href") ?? "").trim();
  return isSafeLink(address) ? linkFrom(address, ownSites) : null;
}

/** A link holds its address and nothing else. What is typed after it is not part of it. */
const Link = Mark.create<Looks & { ownSites: string[] }>({
  name: "link",
  // Before bold and italic, so a link is the outermost: the order `richDocSchema` keeps marks in.
  priority: 1000,
  inclusive: false,
  keepOnSplit: false,
  addOptions: () => ({ look: "", ownSites: [] }),
  addAttributes() {
    return { href: { default: "", parseHTML: (element: HTMLElement) => pastedLink(element, this.options.ownSites), validate: only((href) => typeof href === "string" && isSafeLink(href)) } };
  },
  parseHTML() {
    // A link the site does not allow is pasted as its words alone.
    return [{ tag: "a[href]", getAttrs: (element) => (pastedLink(element, this.options.ownSites) ? null : false) }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["a", drawn(HTMLAttributes, this.options.look), 0];
  },
});

const isId = (value: unknown) => z.uuid().safeParse(value).success;
const isCaption = (value: unknown) => typeof value === "string" && value.length <= richDocLimits.caption;

/** A picture of the library, in a place of its own between two parts of the text. */
export const Picture = Node.create({
  name: "picture",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: () => ({
    mediaId: { default: "", parseHTML: (element: HTMLElement) => element.getAttribute("data-library-picture"), renderHTML: ({ mediaId }) => ({ "data-library-picture": mediaId }), validate: only(isId) },
    caption: {
      default: "",
      parseHTML: (element: HTMLElement) => (element.getAttribute("data-caption") ?? "").slice(0, richDocLimits.caption),
      renderHTML: ({ caption }) => (caption ? { "data-caption": caption } : {}),
      validate: only(isCaption),
    },
  }),
  // Only what this area copied itself. A picture of another page or of a Word file is not in the library.
  parseHTML: () => [{ tag: "figure[data-library-picture]", getAttrs: (element) => (isId(element.getAttribute("data-library-picture")) ? null : false) }],
  renderHTML: ({ HTMLAttributes }) => ["figure", HTMLAttributes],
});

type TextPartsOptions = {
  /** The addresses this website has, so that a link to one of its pages is kept as a path. */
  ownSites?: string[];
  look?: TextLook;
  /** The picture part with its drawing added. */
  picture?: typeof Picture;
};

/** Everything that decides what a text may hold. */
export function textParts({ ownSites = [], look = {}, picture = Picture }: TextPartsOptions = {}): Extensions {
  const withClass = (name: keyof TextLook) => ({ HTMLAttributes: look[name] ? { class: look[name] } : {} });
  return [
    StarterKit.configure({
      paragraph: withClass("paragraph"),
      bulletList: withClass("bulletList"),
      bold: withClass("bold"),
      dropcursor: { color: "var(--accent)", width: 2 },
      // Not in a text of this site, or written out above.
      blockquote: false,
      code: false,
      codeBlock: false,
      heading: false,
      horizontalRule: false,
      link: false,
      listItem: false,
      orderedList: false,
      strike: false,
      underline: false,
      // Adds an empty line at the end of every text it opens.
      trailingNode: false,
    }),
    Heading.configure({ looks: { 2: look.heading2, 3: look.heading3 } }),
    OrderedList.configure({ look: look.orderedList }),
    ListItem.configure({ look: look.listItem }),
    Blockquote.configure({ look: look.blockquote }),
    Link.configure({ ownSites, look: look.link }),
    picture,
  ];
}
