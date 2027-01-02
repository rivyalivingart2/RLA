import { getDb } from "@/db/client";
import { answerExport, refuseExport } from "@/features/orders/export";
import { loginEnded } from "@/lib/auth/constants";
import { getCurrentStaff } from "@/lib/auth/session";

/** The order list as a CSV file, for the owner. A server action cannot hand out a file. */
export async function POST(request: Request) {
  const staff = await getCurrentStaff();
  // The window with the choice stays open and shows this sentence.
  if (!staff) return refuseExport(401, loginEnded);
  return answerExport(getDb(), staff, request);
}
