import Image from "next/image";

type FillPictureProps = {
  /** The picture's address. */
  src: string;
  /** How wide the picture is drawn, for the browser to fetch a file of the right size: "96px". */
  sizes: string;
};

/**
 * A picture that fills the frame around it, cut to the frame's shape. The
 * frame must be `relative` and have a size. It is decoration: what it shows
 * is written beside it, so it has no description of its own.
 *
 * A picture kept with the site goes through the image optimiser. One kept
 * elsewhere is shown as it is, so it can never stop a Studio screen from
 * opening.
 */
export function FillPicture({ src, sizes }: FillPictureProps) {
  const local = src.startsWith("/") && !src.startsWith("//");
  if (local) return <Image src={src} alt="" fill sizes={sizes} className="object-cover" />;
  // eslint-disable-next-line @next/next/no-img-element -- the optimiser only takes addresses it has been told about
  return <img src={src} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />;
}
