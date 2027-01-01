import { LoginLink } from "@/components/studio/login-link";
import { loginEnded } from "@/lib/auth/constants";
import type { SaidNow } from "./use-arranged";

/** What a list that is saved at once says about the last thing that was done. Both lines are always here, so a screen reader hears them change. */
export function SaidLine({ said }: { said: SaidNow }) {
  return (
    <div className="min-h-6 text-(length:--text-small)">
      <p role="status" className={said.tone === "done" ? "text-success" : "text-muted"}>
        {said.tone === "error" ? null : <span key={said.id}>{said.text}</span>}
      </p>
      <p role="alert" className="text-error">
        {said.tone === "error" ? <span key={said.id}>{said.text}</span> : null}
      </p>
      {said.text === loginEnded ? <LoginLink /> : null}
    </div>
  );
}
