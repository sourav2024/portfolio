"use client";

import Link from "next/link";
import type { RefObject } from "react";
import { ArrowRight, Play } from "lucide-react";
import { chapters, welcome } from "@/data/avatarScripts";
import { buttonClass } from "../ui";
import type { AvatarProjectLink } from "./types";
import type { Narration } from "./use-narration";

/**
 * The words beside the avatar: the welcome screen first, then the chapter
 * being narrated with its captions. A future question-and-answer mode would
 * render its turns here too (see conversation.ts); the MVP has no input.
 */
export function ConversationPanel({
  narration,
  captions,
  projects,
  startButton,
  onClose,
}: {
  narration: Narration;
  captions: boolean;
  projects: AvatarProjectLink[];
  startButton: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}) {
  const { chapter, index, lines, activeLine, status, voiced } = narration;

  if (!narration.started) {
    return (
      <div className="rise">
        <h2 id="meet-sourav-title" className="t-h2">
          {welcome.greeting}
        </h2>
        <p className="t-meta mt-4 text-accent">{welcome.subtitle}</p>
        <p className="t-lede mt-5 max-w-[34rem] text-fg2">{welcome.intro}</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <button ref={startButton} type="button" onClick={narration.start} className={buttonClass("primary")}>
            <Play className="size-4" aria-hidden /> Start introduction
          </button>
          <button type="button" onClick={onClose} className={buttonClass("secondary")}>
            Skip introduction
          </button>
        </div>
        <p className="t-small mt-4 text-muted">About a minute, with sound. Nothing plays until you start it.</p>
      </div>
    );
  }

  // Captions can be switched off, except where they are all there is.
  const showText = captions || !voiced;
  // Before and after playback the whole chapter reads at full strength; during it, the spoken line stands out.
  const following = status === "playing" || status === "paused";

  return (
    // Keyed by chapter so each one makes the same quiet entrance.
    <div key={chapter.id} className="rise">
      <p className="t-label text-muted">
        <span className="text-accent">{String(index + 1).padStart(2, "0")}</span>
        <span aria-hidden className="mx-2.5 text-line-strong">
          /
        </span>
        {String(chapters.length).padStart(2, "0")}
      </p>
      <h2 id="meet-sourav-title" className="t-h2 mt-4">
        {chapter.title}
      </h2>

      <p className={showText ? "t-lede mt-5 max-w-[34rem]" : "sr-only"}>
        {lines.map((line, i) => (
          <span
            key={line.start}
            className={`transition-colors duration-300 ${!following || i === activeLine ? "text-fg" : "text-muted"}`}
          >
            {line.text}{" "}
          </span>
        ))}
      </p>
      {!voiced ? (
        <p className="t-small mt-3 text-muted">This chapter has no voice recording yet, so it plays as captions.</p>
      ) : null}

      {chapter.showProjects ? (
        <ul aria-label="Projects" className="mt-6 flex flex-wrap gap-2">
          {projects.map((p) => (
            <li key={p.slug}>
              {/* Close first: the overlay must not stay open behind the page this leads to. */}
              <Link
                href={p.href}
                onClick={onClose}
                className="inline-flex h-9 items-center rounded-full border border-line px-3.5 text-[0.875rem] text-fg2 transition-colors hover:border-line-strong hover:text-fg"
              >
                {p.name}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-7">
        {/* A plain link to a section of the home page; closing first lets the page scroll to it. */}
        <a href={chapter.explore.href} onClick={onClose} className={buttonClass("secondary")}>
          {chapter.explore.label} <ArrowRight className="size-4" aria-hidden />
        </a>
      </div>
    </div>
  );
}
