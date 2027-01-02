import type { Metadata } from "next";
import { Suspense } from "react";
import { ContentSkeleton } from "@/components/studio/content/content-screen";
import { HiddenOnHome } from "@/components/studio/home/hidden-on-home";
import { PostLine, PostsList } from "@/components/studio/instagram/posts-list";
import { PrivacyNote } from "@/components/studio/instagram/privacy-note";
import { StudioHeading } from "@/components/studio/studio-shell";
import { getDb } from "@/db/client";
import { onHomePage } from "@/features/home/on-home-page";
import { isHomeSectionShown } from "@/features/home/studio";
import { accountName } from "@/features/instagram/account";
import { loadInstagramPosts } from "@/features/instagram/load";
import { privacySentences } from "@/features/instagram/rules";
import { listInstagramPosts, missingInPrivacy } from "@/features/instagram/studio";
import { getContactDetails } from "@/features/settings/queries";
import { requireStaff, type Staff } from "@/lib/auth/session";

const title = "Instagram";

export const metadata: Metadata = { title };

/** What visitors see of a post, for everyone who opens this page. `onHome`: their section of the home page is not hidden. */
const howItLooks = (onHome: boolean) =>
  `Visitors see one line with a button for each. Instagram is asked only after they press it, because it then learns their address and may set cookies.${onHome ? ` The first ${onHomePage.instagram} that are shown stand on the home page.` : ""}`;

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
  return staff.role === "owner" ? <OwnersList owner={staff} /> : <ReadOnly staff={staff} />;
}

async function OwnersList({ owner }: { owner: Staff }) {
  const db = getDb();
  const [posts, onHome, privacy, contact] = await Promise.all([listInstagramPosts(db, owner), isHomeSectionShown(db, owner, "instagram"), missingInPrivacy(db, owner), getContactDetails()]);
  return (
    <>
      <StudioHeading title={title} note={`Posts and reels of yours on the website. ${howItLooks(onHome)} Every change here is saved at once.`} />
      {onHome ? null : <HiddenOnHome />}
      {privacy ? <PrivacyNote pageId={privacy.pageId} sentences={privacySentences} missing="The privacy page does not name Instagram yet." /> : null}
      <PostsList posts={posts.map(({ id, kind, href, visible }) => ({ key: id, kind, href, visible }))} account={accountName(contact.instagram)} onHome={onHome} />
    </>
  );
}

/** What is hidden is the owner's own business, so staff are shown what the website shows. */
async function ReadOnly({ staff }: { staff: Staff }) {
  const db = getDb();
  const [posts, onHome] = await Promise.all([loadInstagramPosts(db), isHomeSectionShown(db, staff, "instagram")]);
  return (
    <>
      <StudioHeading title={title} note={`Posts and reels on the website. ${howItLooks(onHome)} Only the owner adds, hides and orders them.`} />
      {onHome ? null : <HiddenOnHome />}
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
