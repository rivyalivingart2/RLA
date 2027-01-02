"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { ConfirmDialog, focusIsLost } from "@/components/studio/confirm-dialog";
import { SaidLine } from "@/components/studio/said-line";
import { Sortable } from "@/components/studio/sortable";
import { useArranged, useRowAction, useSaid } from "@/components/studio/use-arranged";
import { Button } from "@/components/ui/button";
import { StatusLabel } from "@/components/ui/notice";
import { onHomePage } from "@/features/home/on-home-page";
import type { InstagramPost } from "@/features/instagram/rules";
import { arrangeInstagramPostsAction, removeInstagramPostAction, showInstagramPostAction } from "@/features/instagram/studio-actions";
import { AddPost } from "./add-post";
import { kindName, lastOnHomePage } from "./posts-doc";

/** One post or reel. `key` is its database id. */
export type PostRow = Pick<InstagramPost, "kind" | "href"> & { key: string; visible: boolean };

const keyOf = (post: PostRow) => post.key;
/** What a post is called on its buttons: the address tells it from the others. */
const nameOf = ({ kind, href }: PostRow) => `the ${kind} ${href.replace("https://www.", "").replace(/\/$/, "")}`;

/**
 * The owner's list: a field to add a post, and every post in the order of the
 * website, to show, hide, move and remove. Each change is saved at once and
 * visitors see it. Studio asks Instagram nothing either, so a post is shown
 * by its address only.
 */
export function PostsList({ posts, account, onHome }: { posts: PostRow[]; /** The studio's own account, "@name", from Settings. */ account?: string; /** Their section of the home page is not hidden. */ onHome: boolean }) {
  const [said, say] = useSaid();
  const { shown, arrange } = useArranged(posts, (order) => arrangeInstagramPostsAction({ order }), say);
  const { doing, run } = useRowAction(say);
  const last = onHome ? lastOnHomePage(shown) : undefined;
  const list = useRef<HTMLDivElement>(null);
  const counted = useRef(posts.length);

  // A post that was removed takes the pressed button with it. If that left the keyboard nowhere, it carries on from the list.
  useEffect(() => {
    if (counted.current === posts.length) return;
    counted.current = posts.length;
    if (focusIsLost()) list.current?.focus({ preventScroll: true });
  }, [posts.length]);

  const button = (post: PostRow, job: string, text: string) => (
    <Button variant="ghost" size="sm" className="min-h-11" aria-disabled={doing !== null || undefined} aria-busy={doing === `${job} ${post.key}` || undefined}>
      {doing === `${job} ${post.key}` ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
      {text}
      <span className="sr-only"> {nameOf(post)}</span>
    </Button>
  );

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <AddPost account={account} onAdded={(text) => say({ tone: "done", text })} />
      <div ref={list} tabIndex={-1} role="group" aria-label="Posts in the list">
        <SaidLine said={said} />
        {posts.length === 0 ? (
          <p>No posts yet. The section of the home page appears by itself with the first one you add.</p>
        ) : (
          <Sortable items={shown} idOf={keyOf} nameOf={nameOf} onReorder={(next) => arrange(next.map(keyOf))} label="Posts, in the order visitors see them" itemClassName="border-b border-line bg-background py-3">
            {(post, index, controls) => (
              <>
                <PostLine post={post} place={index + 1}>
                  {/* One button for both ways, so it keeps keyboard focus. Only hiding asks. */}
                  <ConfirmDialog
                    trigger={button(post, "show", post.visible ? "Hide" : "Show")}
                    title="Hide this post?"
                    confirm="Hide the post"
                    cancel="Keep it on the website"
                    ask={post.visible}
                    blocked={doing !== null}
                    onConfirm={() => run(`show ${post.key}`, () => showInstagramPostAction({ id: post.key, visible: !post.visible }))}
                  >
                    Visitors no longer see it on the website. It stays in this list, and you can show it again at any time.
                  </ConfirmDialog>
                  <ConfirmDialog
                    trigger={button(post, "remove", "Remove")}
                    title="Remove this post from the website?"
                    confirm="Remove it"
                    cancel="Keep it"
                    danger
                    blocked={doing !== null}
                    onConfirm={() => run(`remove ${post.key}`, () => removeInstagramPostAction({ id: post.key }))}
                  >
                    It stays on Instagram, and you can add its address again at any time.
                  </ConfirmDialog>
                  {controls}
                </PostLine>
                {post.key === last ? <p className="mt-2 pl-7 text-(length:--text-small) text-muted">The home page shows the first {onHomePage.instagram}. Those below are not on it now.</p> : null}
              </>
            )}
          </Sortable>
        )}
      </div>
    </div>
  );
}

/** One post: its place, whether it is a post or a reel, its address as a link, and whether visitors see it. The buttons have a line of their own on a phone. */
export function PostLine({ post, place, children }: { post: PostRow; place: number; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
      <div className="grid min-w-0 flex-1 basis-64 grid-cols-[1.75rem_minmax(0,1fr)] items-baseline">
        <span className="text-muted tabular-nums">{place}</span>
        <div className="min-w-0">
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="font-semibold">{kindName[post.kind]}</span>
            <a href={post.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 min-w-0 items-center wrap-anywhere underline decoration-line-strong underline-offset-4 transition-colors duration-(--duration-micro) hover:text-accent-strong hover:decoration-current">
              {post.href.replace("https://www.", "")}
              <span className="sr-only"> (opens Instagram in a new tab)</span>
            </a>
          </p>
          <StatusLabel tone={post.visible ? "success" : "neutral"}>{post.visible ? "Shown" : "Hidden"}</StatusLabel>
        </div>
      </div>
      {children ? <div className="flex flex-wrap items-center gap-x-1 max-md:basis-full max-md:pl-4">{children}</div> : null}
    </div>
  );
}
