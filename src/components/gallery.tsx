"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import type { Shot } from "@/content/site";

type Layout =
  /** Phone screenshots, three across. Extra shots sit behind a "+N" tile. */
  | "phones"
  /** Phone screenshots in one scrolling row: every shot visible, at a readable size. */
  | "strip"
  /** One landscape or long image, cropped to a fixed height. */
  | "cover"
  /** The first image large, the rest as a row of thumbnails. */
  | "stack";

const tile =
  "group relative block w-full cursor-zoom-in overflow-hidden border border-line bg-subtle transition-[border-color,transform] duration-300 hover:border-line-strong motion-safe:hover:-translate-y-0.5";

/**
 * Screenshots that open in a full-screen viewer. Every thumbnail is a button;
 * the viewer is a native <dialog>, so Escape, focus trapping and focus return
 * come from the browser. Arrow keys and the side buttons move between shots.
 */
export function Gallery({
  shots,
  layout,
  label,
  priority = false,
}: {
  shots: Shot[];
  layout: Layout;
  /** Names the set for screen readers, e.g. "AI Vault screenshots". */
  label: string;
  /** Load the first images eagerly; for a gallery at the top of a page. */
  priority?: boolean;
}) {
  const [index, setIndex] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const count = shots.length;
  const phones = layout === "phones" || layout === "strip";
  /** Thumbnails the "phones" layout shows before a "+N" tile. */
  const limit = 3;

  const step = useCallback(
    (by: number) => setIndex((i) => (i === null ? i : (i + by + count) % count)),
    [count],
  );

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (index !== null && !el.open) el.showModal();
    if (index === null && el.open) el.close();
  }, [index]);

  // The page behind the viewer must not scroll, or focus returns to a thumbnail that has moved away.
  const isOpen = index !== null;
  useEffect(() => {
    if (!isOpen) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
    };
  }, [isOpen]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") step(1);
    if (e.key === "ArrowLeft") step(-1);
  };

  const open = (i: number) => () => setIndex(i);
  const enlarge = (i: number) => `Enlarge screenshot ${i + 1} of ${count}: ${shots[i].alt}`;
  const current = index === null ? null : shots[index];
  // A long page capture (a report, not a phone screen) is read by scrolling, not by
  // shrinking it to the window height. Phone layouts are never treated as long.
  const long = current ? !phones && current.height > current.width * 1.5 : false;

  let thumbs: React.ReactNode;
  if (layout === "phones") {
    const visible = shots.slice(0, limit);
    const hidden = count - visible.length;
    thumbs = (
      <ul className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
        {visible.map((s, i) => (
          <li key={s.src}>
            <button type="button" onClick={open(i)} aria-label={enlarge(i)} className={`${tile} rounded-xl sm:rounded-2xl`}>
              <Image
                src={s.src}
                width={s.width}
                height={s.height}
                alt={s.alt}
                sizes="(min-width: 1024px) 180px, 30vw"
                className="h-auto w-full"
              />
              {hidden > 0 && i === visible.length - 1 ? (
                <span className="t-meta absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 pb-2 pt-8 text-right text-white">
                  +{hidden} more
                </span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
    );
  } else if (layout === "strip") {
    thumbs = (
      <ul
        className="-mx-5 flex snap-x gap-3.5 overflow-x-auto px-5 pb-3 sm:-mx-8 sm:gap-5 sm:px-8 lg:mx-0 lg:px-0"
      >
        {shots.map((s, i) => (
          <li key={s.src} className="w-[44vw] max-w-[15.5rem] shrink-0 snap-start sm:w-[15.5rem]">
            <button type="button" onClick={open(i)} aria-label={enlarge(i)} className={`${tile} rounded-2xl`}>
              <Image
                src={s.src}
                width={s.width}
                height={s.height}
                alt={s.alt}
                priority={priority && i < 4}
                sizes="(min-width: 640px) 248px, 44vw"
                className="h-auto w-full"
              />
            </button>
          </li>
        ))}
      </ul>
    );
  } else {
    const [first, ...rest] = shots;
    const tall = first.height > first.width;
    thumbs = (
      <div className="space-y-3">
        <button
          type="button"
          onClick={open(0)}
          aria-label={enlarge(0)}
          className={`${tile} rounded-xl`}
          // Never stretch a capture past its own pixels: upscaled text goes soft.
          style={{ maxWidth: first.width }}
        >
          <span className={`block overflow-hidden ${tall ? "max-h-[26rem]" : ""}`}>
            <Image
              src={first.src}
              width={first.width}
              height={first.height}
              alt={first.alt}
              priority={priority}
              sizes="(min-width: 1024px) 560px, 100vw"
              className="h-auto w-full"
            />
          </span>
          {tall ? (
            <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-subtle to-transparent" />
          ) : null}
          <span
            aria-hidden
            className="absolute right-3 top-3 inline-flex size-8 items-center justify-center rounded-full bg-black/55 text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
          >
            <Expand className="size-4" />
          </span>
        </button>
        {layout === "stack" && rest.length ? (
          <ul className="grid grid-cols-3 gap-3">
            {rest.map((s, i) => (
              <li key={s.src}>
                <button type="button" onClick={open(i + 1)} aria-label={enlarge(i + 1)} className={`${tile} rounded-lg`}>
                  <Image src={s.src} width={s.width} height={s.height} alt={s.alt} sizes="(min-width: 1024px) 240px, 30vw" className="h-auto w-full" />
                </button>
              </li>
            ))}
          </ul>
        ) : layout === "cover" && rest.length ? (
          <p className="t-meta text-muted">{count} images. Select to view them all.</p>
        ) : null}
      </div>
    );
  }

  return (
    <>
      {thumbs}
      <dialog
        ref={dialog}
        aria-label={label}
        onClose={() => setIndex(null)}
        onKeyDown={onKeyDown}
        onClick={(e) => {
          // A click on the backdrop area, not on the image or a control, closes the viewer.
          if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.backdrop) setIndex(null);
        }}
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overscroll-contain bg-black/90 p-0 text-white backdrop:bg-black/60 open:flex open:flex-col [&_:focus-visible]:outline-white"
      >
        {current && index !== null ? (
          <>
            <div className="flex shrink-0 items-center justify-between gap-4 px-4 py-3 sm:px-6">
              <p className="t-meta text-white/70">
                {index + 1} / {count}
              </p>
              <button
                type="button"
                onClick={() => setIndex(null)}
                aria-label="Close"
                className="inline-flex size-10 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <div data-backdrop="true" className="relative flex min-h-0 flex-1 items-start justify-center overflow-y-auto overscroll-contain px-4 sm:px-16">
              <Image
                key={current.src}
                src={current.src}
                width={current.width}
                height={current.height}
                // The caption below carries the description, so it is not read twice.
                alt=""
                sizes="92vw"
                style={long ? { width: `min(100%, ${current.width}px)` } : undefined}
                className={
                  long
                    ? "h-auto rounded-lg"
                    : phones
                      ? // Fit the window, except on a short landscape screen, where fitting would make a phone shot tiny: there it scrolls.
                        "my-auto h-auto w-auto max-w-[min(100%,22rem)] rounded-xl object-contain [@media(min-height:520px)]:max-h-full [@media(min-height:520px)]:max-w-full"
                      : "my-auto h-auto max-h-full w-auto max-w-full rounded-xl object-contain"
                }
              />
            </div>
            {/* Arrows sit beside the caption, never over the image. */}
            <div className="flex shrink-0 items-center justify-center gap-3 px-4 py-3 sm:gap-5 sm:px-6">
              {count > 1 ? (
                <button
                  type="button"
                  onClick={() => step(-1)}
                  aria-label="Previous screenshot"
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
                >
                  <ChevronLeft className="size-5" aria-hidden />
                </button>
              ) : null}
              <p className="t-small max-w-2xl flex-1 text-center text-white/80 sm:flex-none" aria-live="polite">
                <span className="sr-only">
                  Screenshot {index + 1} of {count}:{" "}
                </span>
                {current.alt}
              </p>
              {count > 1 ? (
                <button
                  type="button"
                  onClick={() => step(1)}
                  aria-label="Next screenshot"
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
                >
                  <ChevronRight className="size-5" aria-hidden />
                </button>
              ) : null}
            </div>
          </>
        ) : null}
      </dialog>
    </>
  );
}
