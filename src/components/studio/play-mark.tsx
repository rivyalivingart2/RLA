import { Play } from "lucide-react";

/** On the still of a film in Studio, so that it is not taken for a photograph. The frame around it must be `relative` and say "film" in words as well. */
export function PlayMark() {
  return (
    <span aria-hidden="true" className="absolute left-1/2 top-1/2 grid aspect-square w-[min(2.75rem,60%)] -translate-1/2 place-items-center rounded-full bg-scrim text-foreground">
      <Play className="h-auto w-[45%] translate-x-px" />
    </span>
  );
}
