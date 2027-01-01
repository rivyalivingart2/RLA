import { SitePicture } from "@/components/site/picture";

type FillPictureProps = {
  /** The picture's address. */
  src: string;
  /** The ready copies of an upload, for the browser to take the one that fits. See `mediaSrcSet`. */
  srcSet?: string;
  /** The point that stays in view where the picture is cut, in percent. The middle when left out. */
  focalX?: number;
  focalY?: number;
  /** How wide the picture is drawn, for the browser to fetch a file of the right size: "96px". */
  sizes: string;
};

/**
 * A picture that fills the frame around it, cut to the frame's shape. The
 * frame must be `relative` and have a size. It is decoration: what it shows
 * is written beside it, so it has no description of its own.
 *
 * It is drawn by the same component as on the website: a file kept with the
 * site goes through the image optimiser, an upload brings its own copies, and
 * a picture kept elsewhere is shown as it is, so it can never stop a Studio
 * screen from opening.
 */
export function FillPicture({ sizes, ...picture }: FillPictureProps) {
  return <SitePicture picture={picture} alt="" sizes={sizes} />;
}
