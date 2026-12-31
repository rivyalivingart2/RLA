/**
 * Custom Rivya icons, drawn on the same 24 px grid and 1.5 stroke as the
 * Lucide icons used for ordinary interface actions, so the two sets sit together.
 */
import type { SVGProps } from "react";

function Icon({ children, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

/** A drop of resin with its highlight. */
export function ResinDropIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="M12 3c3.6 4.3 6 7.4 6 10.6A6 6 0 0 1 6 13.6C6 10.4 8.4 7.3 12 3Z" />
      <path d="M9.4 14.2a2.6 2.6 0 0 0 2.6 2.6" />
    </Icon>
  );
}

/** A preserved flower: six petals around a centre. */
export function PreservedFlowerIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      {[0, 60, 120, 180, 240, 300].map((angle) => (
        <path
          key={angle}
          d="M12 9.6c-1.3-1.7-1.3-4 0-5.7 1.3 1.7 1.3 4 0 5.7Z"
          transform={`rotate(${angle} 12 12)`}
        />
      ))}
      <circle cx="12" cy="12" r="1.6" />
    </Icon>
  );
}

/** The leaf from the Rivya monogram. */
export function BotanicalLeafIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="M5 19C5 10.5 10 5.5 19 5c0 9-5 14-14 14Z" />
      <path d="M5 19 13.5 10.5" />
      <path d="M9 15h3.5M11 12.9V10" />
    </Icon>
  );
}

/** A poured resin piece: a hexagon tray with a wave of colour. */
export function ResinPieceIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <path d="M12 3 20 7.5v9L12 21l-8-4.5v-9L12 3Z" />
      <path d="M7 12.5c1.7-1.5 3.3-1.5 5 0s3.3 1.5 5 0" />
      <path d="M8.5 15.5c1.2-.9 2.3-.9 3.5 0" />
    </Icon>
  );
}

/** A keepsake frame holding a small flower. */
export function KeepsakeFrameIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <rect x="7.5" y="6.5" width="9" height="11" rx="1" />
      <path d="M12 14.5v-3M12 11.5c-1.2-.3-2-1.2-2-2.3 1.1 0 2 .9 2 2.3Zm0 0c1.2-.3 2-1.2 2-2.3-1.1 0-2 .9-2 2.3Z" />
    </Icon>
  );
}

/** The usual outline for an Instagram link: a rounded square, a lens and a dot. Lucide no longer carries one. */
export function InstagramIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon {...props}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <path d="M17.25 6.75h.01" />
    </Icon>
  );
}
