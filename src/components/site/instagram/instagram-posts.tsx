"use client";

import { useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { InstagramIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { alwaysShowInstagram, useAlwaysInstagram } from "@/features/instagram/choice";
import type { InstagramPost } from "@/features/instagram/rules";
import type { Dictionary } from "@/i18n/dictionaries";
import { cn } from "@/lib/utils";
import { quietLink } from "./quiet-link";

type InstagramPostsProps = {
  /** The posts to offer, 1 to 3 of them. */
  posts: InstagramPost[];
  /** The account, "@name", from the address in Settings. */
  account?: string;
  labels: Dictionary["instagram"];
  /** The heading and what is said under it. */
  children: ReactNode;
  /** A quiet link beside the choice, such as to the Instagram page. */
  aside?: ReactNode;
};

/**
 * Posts and reels of Instagram. Until the visitor asks for one there is only a
 * line of text with a button and a plain link, and nothing of Instagram is
 * loaded, because it then learns the visitor's address and may set cookies.
 * "Show this post" holds for this visit. "Always" is kept in the browser and
 * can be taken back. The server always draws the lines: what the browser
 * remembers is read after that.
 */
export function InstagramPosts({ posts, account, labels, children, aside }: InstagramPostsProps) {
  const always = useAlwaysInstagram();
  const [asked, setAsked] = useState<readonly string[]>([]);
  const list = useRef<HTMLUListElement>(null);
  const isShown = (id: string) => always || asked.includes(id);

  const all = posts.every(({ id }) => isShown(id));
  const many = posts.length > 1;
  const odd = posts.length % 2 === 1;
  // All shown: in columns, under the words. On a tablet the words take the first place of an odd number, so that none stays empty. One post stays beside them.
  const columns = all && many;

  const show = (id: string, place: number) => {
    flushSync(() => setAsked([...asked, id]));
    // The frame took the place of the button that was pressed.
    list.current?.querySelectorAll("li")[place]?.querySelector("iframe")?.focus();
  };

  return (
    <div className={cn("grid gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]", all && "md:max-lg:grid-cols-2 md:max-lg:gap-x-6", columns && "lg:grid-cols-1")}>
      <div className={cn(columns && !odd && "md:max-lg:col-span-2")}>
        {children}
        <p className="type-caption mt-3 max-w-md">{always ? labels.chosen : labels.privacy}</p>
        <div className="mt-2 flex flex-wrap gap-x-6">
          <button
            type="button"
            onClick={() => {
              // Taken back: the posts shown one by one go as well.
              if (always) setAsked([]);
              alwaysShowInstagram(!always);
            }}
            className={quietLink}
          >
            {always ? labels.askFirst : labels.always}
          </button>
          {aside}
        </div>
      </div>

      <ul ref={list} role="list" className={cn("grid min-w-0 content-start gap-5", columns && "gap-6 md:max-lg:contents", columns && (odd ? "lg:grid-cols-3" : "lg:grid-cols-2"))}>
        {posts.map((post, index) => {
          const name = labels.frame.replace("{number}", String(index + 1));
          const [words, wordsBy] = post.kind === "reel" ? [labels.reel, labels.reelBy] : [labels.post, labels.postBy];
          const link = (
            <a href={post.href} target="_blank" rel="noopener noreferrer" className={cn(quietLink, "shrink-0")}>
              {labels.open}
              <span className="sr-only">. {name}</span>
            </a>
          );
          if (isShown(post.id))
            return (
              <li key={post.id} className="w-full max-w-120 min-w-0">
                {/* Its room is fixed, so nothing below it moves. Instagram draws it on white. */}
                <iframe
                  src={post.embed}
                  title={name}
                  loading="lazy"
                  sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                  referrerPolicy="strict-origin"
                  className="block h-160 w-full rounded-(--radius-image) border border-line bg-foreground"
                />
                {link}
              </li>
            );
          return (
            <li key={post.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-5">
              <InstagramIcon className="text-accent" />
              <p className="wrap-break-word">{account ? wordsBy.replace("{name}", account) : words}</p>
              <div className="flex flex-wrap items-center gap-x-4 max-sm:col-span-2">
                <Button variant="outline" size="sm" className="min-h-11" onClick={() => show(post.id, index)}>
                  {labels.show}
                  <span className="sr-only">. {name}</span>
                </Button>
                {link}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
