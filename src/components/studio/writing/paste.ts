/*
 * What happens to text that is pasted or dropped into the writing area. The
 * schema already lets only its own blocks and marks through; this puts right
 * what other programs write down in a way of their own, and sees to it that a
 * list never gets deeper than it may be.
 */
import { Extension } from "@tiptap/core";
import { Fragment, Slice, type Node } from "@tiptap/pm/model";
import { NodeSelection, Plugin, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { isSafeLink, linkFrom, richDocLimits } from "@/features/content/rich-doc";
import { storableText } from "@/lib/text";

/* -------------------------------------------------------------------------- */
/* The HTML of other programs                                                  */
/* -------------------------------------------------------------------------- */

/** HTML from Word, a web page or a mail, put right before it is read. What was copied in a writing area is left as it is. */
export function tidyPastedHtml(html: string): string {
  if (html.includes("data-pm-slice")) return html;
  const page = new DOMParser().parseFromString(html, "text/html");
  wordLists(page);
  // A table has no place here. Each cell becomes a line of its own, or the words of two cells would run together.
  for (const cell of page.querySelectorAll("td, th, caption")) {
    const line = page.createElement("div");
    line.append(...cell.childNodes);
    cell.append(line);
  }
  return page.body.innerHTML;
}

/** Word writes the points of a list as ordinary paragraphs, each with its level in a style and its dot or number as text. */
function wordLists(page: Document): void {
  let open: { level: number; list: Element }[] = [];
  for (const line of page.querySelectorAll("p[style*='mso-list' i]")) {
    const level = Number(/mso-list:[^;]*\blevel(\d)/i.exec(line.getAttribute("style") ?? "")?.[1] ?? 0);
    if (!level) continue;
    const marker = line.querySelector("[style*='mso-list' i]");
    const kind = /^\(?\w{1,5}[.)]/.test(marker?.textContent?.trim() ?? "") ? "ol" : "ul";
    marker?.remove();

    // The list goes on while nothing stands between its points.
    if (open[0]?.list !== line.previousElementSibling) open = [];
    while (open.length > 0 && (open[open.length - 1].level > level || (open[open.length - 1].level === level && open[open.length - 1].list.localName !== kind))) open.pop();
    if (open.at(-1)?.level !== level) {
      const list = page.createElement(kind);
      const above = open.at(-1)?.list.lastElementChild;
      if (above) above.append(list);
      else line.before(list);
      open.push({ level, list });
    }
    const point = page.createElement("li");
    open[open.length - 1].list.append(point);
    point.append(line);
  }
}

/** What pasted HTML had that this site has no place for, in words for the person who pasted it, or null. */
export function leftBehind(html: string): string | null {
  if (!html || html.includes("data-pm-slice")) return null;
  const lost = [
    /<font\b|(?:color|font-family|font-size|background)\s*:/i.test(html) && "Colours and fonts were left out: the website uses its own.",
    /<table\b/i.test(html) && "A table became ordinary lines.",
    /<(?:img|picture|svg|video)\b/i.test(html) && "Pictures were left out: add them with the Picture button.",
  ].filter(Boolean);
  return lost.length > 0 ? `Pasted. ${lost.join(" ")}` : null;
}

/* -------------------------------------------------------------------------- */
/* What was read from it                                                       */
/* -------------------------------------------------------------------------- */

const isEmptyLine = (node: Node) => node.isTextblock && node.textContent.trim() === "";

/** Ordinary spaces, no empty lines, and two breaks in a row as a new paragraph: how other programs part theirs. */
export function tidyPasted(slice: Slice): Slice {
  const whole = Slice.maxOpen(slice.content);
  // Something that was cut in the middle of a line, such as a few words, joins the line it is pasted in. Its ends stay as they are.
  if (whole.openStart !== slice.openStart || whole.openEnd !== slice.openEnd) return new Slice(tidyParts(slice.content, false), slice.openStart, slice.openEnd);
  return Slice.maxOpen(tidyParts(slice.content, true));
}

function tidyParts(parts: Fragment, drop: boolean): Fragment {
  const kept: Node[] = [];
  parts.forEach((part) => {
    if (part.isText) {
      const text = storableText(part.text ?? "").replace(/[\s\u00a0]+/g, " ");
      if (text) kept.push(part.type.schema.text(text, part.marks));
    } else if (part.isTextblock) {
      for (const line of linesOf(part)) if (!drop || !isEmptyLine(line)) kept.push(line);
    } else if (part.isLeaf) kept.push(part);
    else {
      const inside = tidyParts(part.content, drop);
      // A point that starts with a list needs the empty line before it.
      if (part.type.validContent(inside)) kept.push(part.copy(inside));
      else if (inside.size > 0) kept.push(part.copy(tidyParts(part.content, false)));
    }
  });
  return Fragment.from(kept);
}

/** A paragraph cut at every place where two or more breaks follow each other. A heading loses its bold letters: it is large already. */
function linesOf(block: Node): Node[] {
  const content = tidyParts(block.content, false);
  const heading = block.type.name === "heading";
  const lines: Node[][] = [[]];
  let breaks: Node[] = [];
  content.forEach((piece) => {
    if (piece.type.name === "hardBreak") {
      breaks.push(piece);
      return;
    }
    if (breaks.length > 1 && lines[lines.length - 1].length > 0) lines.push([]);
    else lines[lines.length - 1].push(...breaks);
    breaks = [];
    lines[lines.length - 1].push(heading ? piece.mark(piece.marks.filter((mark) => mark.type.name !== "bold")) : piece);
  });
  return lines.map((line) => block.type.create(block.attrs, Fragment.from(line)));
}

/* -------------------------------------------------------------------------- */
/* Lists within lists                                                          */
/* -------------------------------------------------------------------------- */

const isList = (node: Node) => node.type.name === "bulletList" || node.type.name === "orderedList";

/** The same list with at most as many levels as a text may have: what stands deeper moves out to the last level. */
function levelled(list: Node, level: number): Node {
  const points: Node[] = [];
  const add = (point: Node) => {
    let own: Node[] = [];
    const close = () => {
      if (own.length > 0) points.push(point.type.create(null, own));
      own = [];
    };
    point.forEach((child) => {
      if (!isList(child)) own.push(child);
      else if (level < richDocLimits.listLevels) own.push(levelled(child, level + 1));
      else {
        close();
        child.forEach(add);
      }
    });
    close();
  };
  list.forEach(add);
  return list.type.create(null, points);
}

/** How many lists stand inside each other here, this one counted. */
const levelsOf = (list: Node): number => 1 + Math.max(0, ...list.children.flatMap((point) => point.children.filter(isList).map(levelsOf)));

/** Puts every list right that got too deep, by pasting or by moving a point in. Null when there is none. */
export function levelLists(state: EditorState): Transaction | null {
  const change = state.tr;
  state.doc.forEach((node, from) => {
    if (isList(node) && levelsOf(node) > richDocLimits.listLevels) change.replaceWith(change.mapping.map(from), change.mapping.map(from + node.nodeSize), levelled(node, 1));
  });
  return change.docChanged ? change : null;
}

/* -------------------------------------------------------------------------- */
/* The rules, as a part of the editor                                          */
/* -------------------------------------------------------------------------- */

type PasteOptions = {
  ownSites: string[];
  /** Shows a quiet line under the text. */
  tell: (note: string | null) => void;
};

const filesRefused = "A file cannot be dropped or pasted into the text. Press the Picture button to add a picture of the library, or to upload a new one.";

export const PasteRules = Extension.create<PasteOptions>({
  name: "pasteRules",
  addOptions: () => ({ ownSites: [], tell: () => {} }),

  addProseMirrorPlugins() {
    const { ownSites, tell } = this.options;
    return [
      new Plugin({
        props: {
          transformPastedHTML: tidyPastedHtml,
          transformPasted: tidyPasted,

          handlePaste(view, event) {
            const data = event.clipboardData;
            const html = data?.getData("text/html") ?? "";
            const words = data?.getData("text/plain").trim() ?? "";
            if (data && data.files.length > 0 && !words) {
              tell(filesRefused);
              return true;
            }
            tell(leftBehind(html));

            // An address alone: a link on the chosen words, or, with nothing chosen, the address as a link.
            const link = view.state.schema.marks.link;
            const href = isSafeLink(words) && !words.startsWith("/") ? linkFrom(words, ownSites) : null;
            const { empty, $from, $to, from, to } = view.state.selection;
            if (!href || !$from.parent.inlineContent) return false;
            if (!empty && $from.sameParent($to)) view.dispatch(view.state.tr.addMark(from, to, link.create({ href })));
            else if (empty && !html) view.dispatch(view.state.tr.replaceSelectionWith(view.state.schema.text(words, [link.create({ href })]), false).scrollIntoView());
            else return false;
            return true;
          },

          // Left to the browser, a dropped file would open in place of this page.
          handleDrop(_, event, __, moved) {
            if (moved || !event.dataTransfer?.files.length) return false;
            tell(filesRefused);
            return true;
          },

          // Words typed while a picture is chosen go under it. Without this they would take its place.
          handleTextInput(view, _, __, text) {
            const { selection, schema, tr } = view.state;
            if (!(selection instanceof NodeSelection) || selection.node.type.name !== "picture") return false;
            tr.insert(selection.to, schema.nodes.paragraph.create(null, schema.text(text)));
            view.dispatch(tr.setSelection(TextSelection.create(tr.doc, selection.to + 1 + text.length)).scrollIntoView());
            return true;
          },
        },
        appendTransaction: (changes, _, state) => (changes.some((change) => change.docChanged) ? levelLists(state) : null),
      }),
    ];
  },
});
