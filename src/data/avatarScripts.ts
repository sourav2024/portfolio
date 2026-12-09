/**
 * Everything the Meet Sourav avatar says, and where each chapter leads.
 *
 * Edit the text here; no component needs to change. After changing a chapter's
 * `text`, record or regenerate its audio and mouth cues (see docs/meet-sourav.md),
 * or the voice will no longer match the words on screen.
 *
 * The same rule as src/content/site.ts applies: no invented employers, dates,
 * achievements or metrics.
 *
 * This file must stay free of "@/..." imports and of anything but plain data:
 * scripts/avatar/voice.mjs reads it directly with Node.
 */

/** Mirrors AvatarState in src/components/meet-sourav/types.ts. */
type Gesture = "idle" | "greeting" | "talking" | "listening" | "thinking" | "explaining" | "celebrating";

export type Chapter = {
  /** Also the file name of its assets: /avatar/audio/<id>.mp3 and so on. */
  id: string;
  /** Short label in the chapter navigation. */
  nav: string;
  title: string;
  /** The narration, word for word. */
  text: string;
  /** What the avatar does while it speaks this chapter. */
  gesture: Gesture;
  /** An optional gesture for the first moments of the chapter, in seconds. */
  opening?: { gesture: Gesture; seconds: number };
  /** The "Explore portfolio" action: an existing section of the home page. */
  explore: { label: string; href: string };
  /** Show the project links under this chapter. */
  showProjects?: boolean;
};

/** The opening screen, shown before anything plays. */
export const welcome = {
  greeting: "Hey, I'm Sourav! 👋",
  subtitle: "Full-Stack Software Engineer | Builder | AI Enthusiast",
  intro:
    "Welcome to my portfolio! I'm a software engineer who enjoys building products, solving engineering problems, and experimenting with new technologies. Let me show you what I've been working on.",
} as const;

export const chapters: Chapter[] = [
  {
    id: "intro",
    nav: "About me",
    title: "Introduction",
    text: "Hey! I'm Sourav Kashyap. I'm a Full-Stack Software Engineer who enjoys building products, solving interesting engineering problems, and experimenting with new technologies. Welcome to my portfolio!",
    gesture: "talking",
    opening: { gesture: "greeting", seconds: 2.4 },
    explore: { label: "Read more about me", href: "/#about" },
  },
  {
    id: "journey",
    nav: "Journey",
    title: "My Journey",
    text: "I graduated in Computer Science, and since then I've been working across frontend, backend, and mobile development. I enjoy building things end to end and understanding how everything works behind the scenes.",
    gesture: "talking",
    explore: { label: "See my experience", href: "/#experience" },
  },
  {
    id: "skills",
    nav: "Tech stack",
    title: "Tech Stack",
    text: "Most of my work revolves around React, React Native, Node.js, TypeScript, PostgreSQL, and AWS. I've also been spending time exploring AI and developer tooling.",
    gesture: "explaining",
    explore: { label: "See my skills", href: "/#skills" },
  },
  {
    id: "projects",
    nav: "Projects",
    title: "My Projects",
    text: "Outside my regular engineering work, I love building my own products. I've worked on projects like Dabba Dash, AI Vault, WinterCode, ScaleGuard, and some developer-focused tools. Building something from an idea and seeing it become a real product is what I enjoy most.",
    gesture: "explaining",
    explore: { label: "See all projects", href: "/#projects" },
    showProjects: true,
  },
  {
    id: "future",
    nav: "What's next",
    title: "What's Next",
    text: "I'm always interested in challenging engineering problems, learning new things, and working with people who enjoy building great products. Feel free to explore my work!",
    gesture: "talking",
    explore: { label: "Get in touch", href: "/#contact" },
  },
];

/**
 * Projects the avatar links to, in display order. Each slug must exist in
 * `projects` in src/content/site.ts; names and URLs are read from there, so a
 * link can never point at a page the portfolio does not have.
 */
export const avatarProjectSlugs = [
  "dabba-dash",
  "ai-vault",
  "wintercode",
  "scale-guard",
  "technical-seo-mcp",
  "expopulse",
] as const;

/**
 * Respellings for the stock synthetic voice only (Kokoro, scripts/avatar/voice.mjs).
 * They never appear on screen: captions always show the chapter text as written.
 * A human recording does not need them.
 */
export const pronunciations: Record<string, string> = {
  Sourav: "Soruv",
  Kashyap: "Kushyup",
  Dabba: "Dubba",
  "Node.js": "Node J S",
  PostgreSQL: "Postgres Q L",
  AWS: "A-W-S",
};

/**
 * The same for the cloned voice (Chatterbox, scripts/avatar/clone-voice.mjs),
 * which reads names differently. Chosen by generating each spelling and
 * transcribing it back; "Dabba" is right as written.
 */
export const clonePronunciations: Record<string, string> = {
  Sourav: "Saurav",
  Kashyap: "Kash-yap",
  "Node.js": "Node J S",
  PostgreSQL: "Postgres Q L",
  AWS: "A-W-S",
};

/** Where the avatar's files live inside /public. A file that is missing is simply not used. */
export const avatarAssets = {
  model: "avatar/sourav.glb",
  animationsDir: "avatar/animations",
  audio: (id: string) => `avatar/audio/${id}.mp3`,
  lipsync: (id: string) => `avatar/lipsync/${id}.json`,
  captions: (id: string) => `avatar/captions/${id}.json`,
} as const;
