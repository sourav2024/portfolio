"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import { AudioLines } from "lucide-react";
import { buttonClass } from "../ui";
import type { AvatarManifest } from "./types";

// Nothing of the experience is in the page's own JavaScript. The overlay is
// fetched when this button is used, and the 3D code after that.
const loadOverlay = () => import("./meet-sourav");
const MeetSourav = dynamic(loadOverlay, { ssr: false });

/** The button in the hero that opens Meet Sourav. */
export function MeetSouravLauncher({ manifest, name }: { manifest: AvatarManifest; name: string }) {
  const [open, setOpen] = useState(false);
  // Start the download on intent, so the overlay is usually ready by the click.
  const warm = useCallback(() => void loadOverlay(), []);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        onPointerEnter={warm}
        onFocus={warm}
        aria-haspopup="dialog"
        className={buttonClass("secondary")}
      >
        Meet Sourav <AudioLines className="size-4" aria-hidden />
      </button>
      {open ? <MeetSourav manifest={manifest} name={name} onClose={close} /> : null}
    </>
  );
}
