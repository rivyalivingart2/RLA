import type { ReactNode } from "react";
import type { RichDoc, RichNode, RichText as Text } from "@/features/content/types";
import { cn } from "@/lib/utils";

/** Shows a written document (a journal article, a policy) with the site's type styles. */
export function RichText({ doc, className }: { doc: RichDoc; className?: string }) {
  return <div className={cn("flex flex-col gap-4", className)}>{doc.content.map((node, index) => renderNode(node, index))}</div>;
}

function renderNode(node: RichNode, key: number): ReactNode {
  switch (node.type) {
    case "heading":
      return node.attrs.level === 2 ? (
        <h2 key={key} className="type-h3 mt-6 first:mt-0">
          {renderText(node.content)}
        </h2>
      ) : (
        <h3 key={key} className="mt-4 font-sans text-(length:--text-body) font-semibold tracking-normal">
          {renderText(node.content)}
        </h3>
      );
    case "paragraph":
      return (
        <p key={key} className="text-muted">
          {renderText(node.content ?? [])}
        </p>
      );
    case "bulletList":
    case "orderedList": {
      const List = node.type === "bulletList" ? "ul" : "ol";
      return (
        <List key={key} className={cn("flex flex-col gap-2 pl-5 text-muted", node.type === "bulletList" ? "list-disc" : "list-decimal")}>
          {node.content.map((item, index) => (
            <li key={index}>{item.content.map((child, childIndex) => renderNode(child, childIndex))}</li>
          ))}
        </List>
      );
    }
  }
}

/** One line of a document (a heading, say) with its bold, italic and link marks. */
export function RichLine({ parts }: { parts: Text[] }) {
  return <>{renderText(parts)}</>;
}

function renderText(parts: Text[]): ReactNode {
  return parts.map((part, index) => {
    let content: ReactNode = part.text;
    for (const mark of part.marks ?? []) {
      if (mark.type === "bold") content = <strong className="font-semibold text-foreground">{content}</strong>;
      if (mark.type === "italic") content = <em>{content}</em>;
      // Only ordinary web and in-site links are followed; anything else is shown as plain text.
      if (mark.type === "link" && mark.attrs && /^(https?:\/\/|\/|mailto:)/.test(mark.attrs.href)) {
        content = (
          <a href={mark.attrs.href} className="link-underline text-accent-strong">
            {content}
          </a>
        );
      }
    }
    return <span key={index}>{content}</span>;
  });
}
