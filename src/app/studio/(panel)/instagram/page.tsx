import type { Metadata } from "next";
import { Suspense } from "react";
import { ContentSkeleton } from "@/components/studio/content/content-screen";
import { PostLine, PostsList } from "@/components/studio/instagram/posts-list";
import { StudioHeading } from "@/components/studio/studio-shell";
import { getDb } from "@/db/client";
import { onHomePage } from "@/features/home/on-home-page";
import { loadInstagramPosts } from "@/features/instagram/load";
import { listInstagramPosts } from "@/features/instagram/studio";
import { requireStaff, type Staff } from "@/lib/auth/session";

const title = "Instagram";

export const metadata: Metadata = { title };

/** What visitors see of a post, for everyone who opens this page. */
const howItLooks = `Visitors see one line with a button for each. Instagram is asked only after they press it, because it then learns their address and may set cookies. The first ${onHomePage.instagram} that are shown stand on the home page.`;

/** The posts and reels on the website. The owner adds, hides, orders and removes them; staff see those that visitors see. */
export default function StudioInstagramPage() {
  return (
    <Suspense fallback={<ContentSkeleton parts={false} />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const staff = await requireStaff();
  return staff.role === "owner" ? <OwnersList owner={staff} /> : <ReadOnly />;
}

async function OwnersList({ owner }: { owner: Staff }) {
  const posts = await listInstagramPosts(getDb(), owner);
  return (
    <>
      <StudioHeading title={title} note={`Posts and reels of yours on the website. ${howItLooks} Every change here is saved at once.`} />
      <PostsList posts={posts.map(({ id, kind, href, visible }) => ({ key: id, kind, href, visible }))} />
    </>
  );
}

/** What is hidden is the owner's own business, so staff are shown what the website shows. */
async function ReadOnly() {
  const posts = await loadInstagramPosts(getDb());
  return (
    <>
      <StudioHeading title={title} note={`Posts and reels on the website. ${howItLooks} Only the owner adds, hides and orders them.`} />
      {posts.length === 0 ? (
        <p>No post is on the website yet.</p>
      ) : (
        <ol role="list" aria-label="Posts, in the order visitors see them" className="max-w-4xl">
          {posts.map(({ id, kind, href }, index) => (
            <li key={id} className="border-b border-line py-3">
              <PostLine post={{ key: id, kind, href, visible: true }} place={index + 1} />
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
