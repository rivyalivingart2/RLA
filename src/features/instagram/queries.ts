import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/db/client";
import { loadInstagramPosts } from "./load";
import type { InstagramPost } from "./rules";

/** The Instagram posts the owner shows, in the order of the website. Instagram itself is never asked: a visitor's browser does that, once the visitor wants to see a post. Without a database there are none. */
export async function getInstagramPosts(): Promise<InstagramPost[]> {
  "use cache";
  cacheLife("days");
  cacheTag("instagram");
  return process.env.DATABASE_URL ? loadInstagramPosts(getDb()) : [];
}
