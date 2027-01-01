import { unstable_rethrow } from "next/navigation";

/**
 * True for what a server action throws when the server answers by sending the
 * browser to another page: the page an action opens when it is done, or the
 * login page once the login has ended. Next is already on its way there, so
 * nothing failed and there is nothing to report.
 */
export function sentElsewhere(error: unknown): boolean {
  try {
    unstable_rethrow(error);
    return false;
  } catch {
    return true;
  }
}
