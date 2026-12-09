import Image from "next/image";

/**
 * Shown in place of the 3D stage when WebGL is unavailable or the scene fails
 * to start: the real portrait, still, with the introduction text beside it as
 * usual. Narration, captions and chapters keep working without the 3D scene.
 */
export function AvatarFallback({ photo, name }: { photo: string | null; name: string }) {
  return (
    <div className="flex h-full w-full items-center justify-center p-6">
      <div className="relative aspect-square h-full max-h-[20rem] rounded-full border border-line-strong bg-surface p-1.5 shadow-2xl shadow-black/30">
        {photo ? (
          <Image
            src={photo}
            alt={`Portrait of ${name}`}
            width={640}
            height={640}
            sizes="320px"
            className="size-full rounded-full object-cover object-[50%_22%]"
          />
        ) : (
          <div
            role="img"
            aria-label={name}
            className="flex size-full items-center justify-center rounded-full bg-accent-soft font-serif text-[4rem] text-accent"
          >
            {name
              .split(" ")
              .map((part) => part[0])
              .join("")}
          </div>
        )}
      </div>
    </div>
  );
}

/** Holds the stage's place while the 3D code is downloading. */
export function StageLoading() {
  return (
    <div className="flex h-full w-full items-center justify-center" role="status">
      <span className="t-meta text-muted motion-safe:animate-pulse">Loading the 3D scene…</span>
    </div>
  );
}
