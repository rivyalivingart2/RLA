import { orderStatusDisplay } from "@/features/orders/status";
import type { Column, Step } from "./board-doc";

/** The names of the columns with their counts, above the board on a phone, where one column fills the screen. Pressing one moves only the strip of columns, never the page. */
export function ColumnLinks({ columns, inView, idOf, onGo }: { columns: Column[]; /** The column that stands on the screen now. */ inView: number; idOf: (status: Step) => string; onGo: (index: number) => void }) {
  return (
    <nav aria-label="Columns of the board" className="mt-4 grid grid-cols-5 sm:hidden">
      {columns.map(({ status, total }, index) => (
        <a
          key={status}
          href={`#${idOf(status)}`}
          aria-current={index === inView ? "true" : undefined}
          onClick={(event) => {
            event.preventDefault();
            onGo(index);
          }}
          className="flex min-h-12 flex-col-reverse items-center justify-center border-b-2 border-transparent text-(length:--text-small) leading-tight tracking-tight text-muted -outline-offset-2! transition-colors duration-(--duration-micro) aria-[current]:border-gold aria-[current]:text-accent-strong"
        >
          {orderStatusDisplay[status].label}
          <span className="font-semibold text-foreground tabular-nums">{total}</span>
        </a>
      ))}
    </nav>
  );
}
