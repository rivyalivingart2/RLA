import { InstagramPosts } from "@/components/site/instagram/instagram-posts";
import { quietLink } from "@/components/site/instagram/quiet-link";
import { accountName } from "@/features/instagram/account";
import type { InstagramPost } from "@/features/instagram/rules";
import { HeadingWords, type HomeSectionProps } from "./section";

type InstagramProps = HomeSectionProps & {
  /** The posts to offer, 1 to 3 of them. */
  posts: InstagramPost[];
  /** The address of the studio's own Instagram page, from Settings. */
  page?: string;
};

/** Posts and reels of Instagram, as lines of text until the visitor asks for one. */
export function Instagram({ section: { texts }, posts, page, t }: InstagramProps) {
  return (
    <section aria-labelledby="instagram" className="section">
      <div className="wrap">
        <InstagramPosts
          posts={posts}
          account={accountName(page)}
          labels={t.instagram}
          aside={
            page ? (
              <a href={page} target="_blank" rel="noopener noreferrer" className={quietLink}>
                {texts.button}
              </a>
            ) : null
          }
        >
          <h2 id="instagram">
            <HeadingWords texts={texts} />
          </h2>
          {texts.body ? <p className="mt-3 max-w-md text-muted">{texts.body}</p> : null}
        </InstagramPosts>
      </div>
    </section>
  );
}
