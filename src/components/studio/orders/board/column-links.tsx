import { orderStatusDisplay } from "@/features/orders/status";
import type { Column, Step } from "./board-doc";

type ColumnLinksProps = {
  columns: Column[];
  /** The columns that stand on the screen now. */
  inView: readonly number[];
  /** The column a card is being carried over. */
  over: number | null;
  idOf: (status: Step) => string;
  onGo: (index: number) => void;
};

/**
 * The names of the columns with their counts, above the board wherever not all
 * five columns fit. They stay at the top of the screen, so that far down a long
 * board it is still clear which column is which, also while a card is dragged.
 * As wide as the strip under it, or the cards would show beside it.
 */
export function ColumnLinks({ columns, inView, over, idOf, onGo }: ColumnLinksProps) {
  return (
    <nav aria-label="Columns of the board" className="sticky top-0 z-(--z-header) -mx-1 mt-4 grid grid-cols-5 bg-background px-1 2xl:hidden">
      {columns.map(({ status, total }, index) => (
        <a
          key={status}
          href={`#${idOf(status)}`}
          // Said of one column only. On a wider screen several are in view, and the gold lines show which.
          aria-current={inView.length === 1 && inView[0] === index ? "true" : undefined}
          data-shown={inView.includes(index) || undefined}
          data-over={index === over || undefined}
          onClick={(event) => {
            event.preventDefault();
            onGo(index);
          }}
          className="flex min-h-12 flex-col-reverse items-center justify-center border-b-2 border-transparent text-(length:--text-small) leading-tight tracking-tight text-muted -outline-offset-2! transition-colors duration-(--duration-micro) data-over:bg-surface-raised data-over:text-accent-strong data-shown:border-gold data-shown:text-accent-strong sm:flex-row sm:gap-2"
        >
          {orderStatusDisplay[status].label}
          <span className="font-semibold text-foreground tabular-nums">{total}</span>
        </a>
      ))}
    </nav>
  );
}
