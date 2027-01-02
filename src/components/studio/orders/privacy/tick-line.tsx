import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/choice";

type TickLineProps = {
  orderCode: string;
  customer: string;
  piece: string;
  /** The tick of an order that can go. Left out, the line has none, and what stands in it must say why. */
  tick?: { checked: boolean; disabled: boolean; onChange: (checked: boolean) => void };
  /** Why it is here, what goes, or what stops it. */
  children: ReactNode;
};

/** One order on the page about customers' data. All of its words belong to the tick; the order ID leads to the order. */
export function TickLine({ orderCode, customer, piece, tick, children }: TickLineProps) {
  const words = (
    <span className="block text-(length:--text-studio-body) leading-normal wrap-anywhere">
      {/* Its padding gives a finger the full 44 px and takes no room from the lines above and below. */}
      <Link href={`/studio/orders/${orderCode}`} className="py-3.5 whitespace-nowrap font-medium text-accent-strong tabular-nums underline decoration-line-strong underline-offset-4 hover:decoration-current">
        {orderCode}
      </Link>{" "}
      <span className="font-semibold">{customer}</span>
      <span className="text-muted">, {piece}</span>
      {children}
    </span>
  );
  return (
    <li className="border-b border-line">
      {tick ? (
        <Checkbox checked={tick.checked} disabled={tick.disabled} onChange={(event) => tick.onChange(event.target.checked)}>
          {words}
        </Checkbox>
      ) : (
        // In line with the words beside a tick.
        <div className="py-3 pl-9">{words}</div>
      )}
    </li>
  );
}

/** A line of small text under the name of an order. */
export function LineText({ tone = "plain", children }: { tone?: "plain" | "quiet" | "warning"; children: ReactNode }) {
  return <span className={{ plain: "block", quiet: "block text-muted", warning: "block text-warning" }[tone]}>{children}</span>;
}

/** The button under a list. Off while nothing is ticked, and then it says so. */
export function DeleteButton({ label, count, deleting, onPress }: { label: string; count: number; deleting: boolean; onPress: () => void }) {
  const off = count === 0 || deleting;
  return (
    // Less dim than other buttons that are off, because its words say what to do first.
    <Button variant="danger" size="sm" className="min-h-11 aria-disabled:opacity-75" aria-disabled={off || undefined} aria-busy={deleting || undefined} onClick={off ? undefined : onPress}>
      {deleting ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
      {deleting ? "Deleting…" : count === 0 ? "Tick an order first" : label}
    </Button>
  );
}
