/* What can be done with a picture in the text. Each is one step for Undo. */
import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { NodeSelection, Selection, type EditorState } from "@tiptap/pm/state";

/** The picture that is chosen in the text, and where it stands. */
export function chosenPicture({ selection }: EditorState): { node: Node; at: number } | null {
  return selection instanceof NodeSelection && selection.node.type.name === "picture" ? { node: selection.node, at: selection.from } : null;
}

/**
 * Puts a picture under the part of the text the cursor is in, or in the place
 * of an empty line, and the cursor on the line after it. `atEnd`: at the end
 * of the text, for a person who has not been in it yet.
 */
export function addPicture(editor: Editor, mediaId: string, atEnd: boolean): void {
  const { schema, selection, doc, tr } = editor.state;
  const { $to } = atEnd ? Selection.atEnd(doc) : selection;
  const inside = $to.depth > 0;
  const emptyLine = inside && $to.node(1).type.name === "paragraph" && $to.node(1).content.size === 0;
  const at = emptyLine ? $to.before(1) : inside ? $to.after(1) : $to.pos;
  const picture = schema.nodes.picture.create({ mediaId });
  tr.replaceWith(at, emptyLine ? $to.after(1) : at, picture);
  const next = at + picture.nodeSize;
  // The text goes on under it.
  if (!tr.doc.nodeAt(next)) tr.insert(next, schema.nodes.paragraph.create());
  editor.view.dispatch(tr.setSelection(Selection.near(tr.doc.resolve(next), 1)).scrollIntoView());
}

/** The part of the text that stands before the picture at this place (-1), or after it (1). Nothing when the picture is at that end of the text. */
export function neighbourOf(doc: Node, at: number, by: -1 | 1): Node | null {
  const picture = doc.nodeAt(at);
  return picture && (by === -1 ? doc.resolve(at).nodeBefore : doc.resolve(at + picture.nodeSize).nodeAfter);
}

/**
 * Moves the picture over the part of the text before it or after it, and
 * answers what happened, in words for whoever cannot see it. At that end
 * already, it stays where it is, and the answer says that.
 */
export function movePicture(editor: Editor, at: number, by: -1 | 1): { moved: boolean; said: string } {
  const { doc, tr } = editor.state;
  const node = doc.nodeAt(at);
  const neighbour = neighbourOf(doc, at, by);
  if (!node || !neighbour) return { moved: false, said: `The picture is already ${by === -1 ? "first" : "last"}.` };
  const to = at + by * neighbour.nodeSize;
  tr.delete(at, at + node.nodeSize).insert(to, node);
  editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, to)).scrollIntoView());
  return { moved: true, said: `Picture moved ${by === -1 ? "up" : "down"}. It is part ${tr.doc.resolve(to).index() + 1} of ${tr.doc.childCount}.` };
}
