import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import type { AvatarManifest } from "@/components/meet-sourav/types";
import { projects } from "@/content/site";
import { avatarAssets, avatarProjectSlugs, chapters } from "@/data/avatarScripts";
import { photoSrc } from "./site";

const publicDir = path.join(process.cwd(), "public");
const ifPresent = (file: string) => (existsSync(path.join(publicDir, file)) ? `/${file}` : null);

function animationFiles() {
  const dir = path.join(publicDir, avatarAssets.animationsDir);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith(".glb"))
    .sort()
    .map((f) => `/${avatarAssets.animationsDir}/${f}`);
}

/**
 * Which avatar files exist, resolved at build time like the portrait and the
 * résumé in ./site.ts. Dropping public/avatar/sourav.glb into place is the
 * whole integration: the next build picks it up and the placeholder steps aside.
 */
export const avatarManifest: AvatarManifest = {
  model: ifPresent(avatarAssets.model),
  animations: animationFiles(),
  chapters: Object.fromEntries(
    chapters.map((c) => [
      c.id,
      {
        audio: ifPresent(avatarAssets.audio(c.id)),
        lipsync: ifPresent(avatarAssets.lipsync(c.id)),
        captions: ifPresent(avatarAssets.captions(c.id)),
      },
    ]),
  ),
  projects: avatarProjectSlugs.map((slug) => {
    const project = projects.find((p) => p.slug === slug);
    if (!project) throw new Error(`avatarScripts.ts links to "${slug}", which is not a project in site.ts`);
    return { slug, name: project.name, href: `/projects/${slug}` };
  }),
  photo: photoSrc,
};
