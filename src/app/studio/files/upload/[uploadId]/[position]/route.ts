import { getDb } from "@/db/client";
import { receivePart } from "@/features/media/receive";
import { loginEnded } from "@/lib/auth/constants";
import { getCurrentStaff } from "@/lib/auth/session";

/**
 * One part of an upload to the photo and video library, as the raw body. A
 * server action cannot do this job: Next.js runs those one after another, and
 * a long upload would hold up everything else on the page.
 */
export async function PUT(request: Request, { params }: RouteContext<"/studio/files/upload/[uploadId]/[position]">) {
  const staff = await getCurrentStaff();
  // The page with the upload stays open and shows this sentence; the parts sent so far are kept.
  if (!staff) return Response.json({ ok: false, error: loginEnded }, { status: 401, headers: { "Cache-Control": "private, no-store" } });
  return receivePart(getDb(), staff, request, await params);
}
