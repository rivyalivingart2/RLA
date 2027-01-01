/* What the Instagram screen of Studio knows without being drawn. Plain code, so it is tested. */
import { onHomePage } from "@/features/home/on-home-page";
import type { InstagramKind } from "@/features/instagram/rules";

export const kindName: Record<InstagramKind, string> = { post: "Post", reel: "Reel" };

/** The key of the last post the home page shows, when there are shown ones after it. Nothing while it has room for all. */
export const lastOnHomePage = (posts: readonly { key: string; visible: boolean }[]): string | undefined => {
  const shown = posts.filter((post) => post.visible);
  return shown.length > onHomePage.instagram ? shown[onHomePage.instagram - 1].key : undefined;
};
