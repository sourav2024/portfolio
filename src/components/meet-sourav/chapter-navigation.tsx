"use client";

import { chapters } from "@/data/avatarScripts";

/**
 * The chapter list, which doubles as the progress indicator: the bar under
 * each chapter is full once it has passed, and the current one fills as the
 * narration plays. That bar is painted directly from the audio clock (see
 * use-narration.ts), not through React state.
 */
export function ChapterNavigation({
  index,
  started,
  onSelect,
  progressRef,
}: {
  index: number;
  /** False on the welcome screen, where no chapter is current yet. */
  started: boolean;
  onSelect: (index: number) => void;
  progressRef: (el: HTMLElement | null) => void;
}) {
  return (
    <nav aria-label="Chapters" className="min-w-0">
      <p className="sr-only" aria-live="polite">
        {started ? `Chapter ${index + 1} of ${chapters.length}: ${chapters[index].title}` : ""}
      </p>
      <ol className="-mx-1 flex gap-1 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
        {chapters.map((chapter, i) => {
          const current = started && i === index;
          const passed = started && i < index;
          return (
            <li key={chapter.id} className="min-w-[5.75rem] flex-1">
              <button
                type="button"
                onClick={() => onSelect(i)}
                aria-current={current ? "step" : undefined}
                className={`group flex w-full flex-col gap-2 rounded-md px-1.5 pb-1.5 pt-1 text-left transition-colors ${
                  current ? "text-fg" : "text-fg2 hover:text-fg"
                }`}
              >
                <span className="block h-0.5 w-full overflow-hidden rounded-full bg-line-strong">
                  <span
                    ref={current ? progressRef : undefined}
                    className="block h-full w-full origin-left bg-accent transition-transform duration-300 ease-linear"
                    // The current chapter's bar is driven from the audio clock; the rest are simply full or empty.
                    style={current ? undefined : { transform: passed ? "scaleX(1)" : "scaleX(0)" }}
                  />
                </span>
                <span className="flex items-baseline gap-1.5 whitespace-nowrap text-[0.875rem] leading-tight">
                  <span className={`t-meta ${current ? "text-accent" : "text-muted"}`}>{String(i + 1).padStart(2, "0")}</span>
                  {chapter.nav}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
