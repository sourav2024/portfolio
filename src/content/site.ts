/**
 * Single source of truth for everything the site says.
 *
 * Rule for editing: every claim here must be checkable against a commit, a public
 * repo, an npm release or a store listing. No invented metrics, user counts
 * or download numbers. Live values (npm versions) come from src/lib/npm.ts.
 */

export const profile = {
  name: "Sourav Kashyap",
  role: "Full-Stack Software Engineer",
  headline: "Full-Stack Software Engineer: TypeScript, Node.js, React Native, production AI and developer tools",
  location: "Chandigarh, India",
  timezone: "IST (UTC+5:30)",
  availability: "Open to global remote opportunities and to relocation with employer-sponsored work authorization.",
  availabilityShort: "Open to global remote opportunities and relocation",
  email: "souravkashyap7869@gmail.com",
  links: {
    github: "https://github.com/sourav2024",
    linkedin: "https://www.linkedin.com/in/sourav-kashyap-56b550269/",
    npm: "https://www.npmjs.com/~sourav28",
  },
  resumeFile: "Sourav_Kashyap_Resume_2027.pdf",
  /** Optional portrait in /public; the hero shows it only when the file exists. */
  photoFile: "sourav-kashyap.jpg",
} as const;

export const hero = {
  eyebrow: "Full-Stack Software Engineer",
  title: "I build mobile apps and the backends behind them.",
  lede:
    "My day job is at Truxo, where I work on the driver app, the sales CRM and the Node.js services behind a trucking platform. Lately that has meant GPS tracking that survives a locked phone, and a voice assistant that asks before it changes anything. After work I ship my own things. Two Android apps are on Google Play and four developer tools are public.",
};

export const about = [
  "I started in January 2024 as an intern at Zversal, a studio in Mohali, and went full-time that July. The clients sold stationery, ran a children's clinic or distributed steel, and each of them needed an app. Since December 2025 I have been at Truxo. The stack there runs from Express and Socket.io services through a React 19 web app to two React Native apps, and I work in the Kotlin underneath them too.",
  "A driver's phone gets locked, shoved in a pocket or rebooted, and it still has to report where the truck is. That one took a Kotlin foreground service. Other weeks it is a broker's email that has to become a load record, or a payment provider that disconnects halfway through a flow. I like this kind of work.",
  "Outside work I build my own things and release them. AI Vault is a document vault for Android that cannot reach the network, and Dabba Dash is a scooter game where every sprite is drawn in code. There are four developer tools as well, three on npm and one on the VS Code Marketplace. Right now I am studying PostgreSQL internals and distributed systems.",
];

/** A real screenshot. Sizes are the file's own pixels, so layout never shifts. */
export type Shot = { src: string; alt: string; width: number; height: number };

/** Numbered WebP files in /public/projects/<slug>/, one alt text per file, starting at `from`. */
function shots(slug: string, width: number, height: number, alts: string[], from = 1): Shot[] {
  return alts.map((alt, i) => ({
    src: `/projects/${slug}/${String(i + from).padStart(2, "0")}.webp`,
    alt,
    width,
    height,
  }));
}

export type ExperienceGroup = { title: string; points: string[] };
export type Experience = {
  company: string;
  role: string;
  period: string;
  context: string;
  groups: ExperienceGroup[];
  stack: string[];
  apps?: { name: string; note: string; href: string; shots: Shot[] }[];
};

export const experience: Experience[] = [
  {
    company: "Truxo",
    role: "Full Stack Developer",
    period: "Dec 2025 – Present",
    context:
      "Transportation management system for trucking carriers and brokers: web platform, driver app and sales CRM.",
    groups: [
      {
        title: "Mobile and Android native",
        points: [
          "Built the Android background-location layer of the React Native driver app in Kotlin: a foreground service, a boot receiver and a native bridge module, with on-device arrive/depart stop zones and an offline queue that flushes when the app reopens.",
          "Investigated and fixed production crashes and ANRs reported through Firebase Crashlytics, and added a native exit-reasons module that records why the OS stopped tracking.",
          "Managed versioning and EAS release builds for the driver and CRM apps, enabled R8 minification, and set up the driver app's unit-test suite behind a pre-push gate.",
        ],
      },
      {
        title: "AI and voice",
        points: [
          "Built an email-ingestion pipeline that turns broker emails and rate-confirmation PDFs into load records with LLMs. It covers MIME parsing, SendGrid Inbound Parse, and Gemini/OpenAI failover routed through OpenRouter.",
          "Built a tool-calling voice assistant for the sales CRM that asks for signed confirmation before it acts and keeps an audit trail. Also added voice input and spoken replies to the web AI chat.",
          "Built a multilingual driver voice agent (English, Punjabi, Spanish) on LiveKit that follows up on missing documents and detention time, with an SMS fallback through Twilio.",
        ],
      },
      {
        title: "Backend and real-time",
        points: [
          "Built the load marketplace: a bid state machine, a carrier load board, and syncing of bid replies that arrive by email.",
          "Replaced polling on the Live Loads board with a shared Redis cache and batched Socket.io room joins. Built driver chat with attachments, live read receipts and message translation.",
          "Integrated Relay payments for fuel and lumper codes end to end: Express services, BullMQ queues, real-time notifications and the driver-facing screens.",
        ],
      },
    ],
    stack: [
      "TypeScript", "React 19", "React Native", "Expo", "Kotlin", "Node.js", "Express", "Socket.io",
      "Prisma", "MySQL", "Redis", "BullMQ", "OpenAI", "Gemini", "OpenRouter", "LiveKit",
      "SendGrid", "Twilio", "Firebase", "Docker",
    ],
  },
  {
    company: "Zversal Private Limited",
    role: "Full Stack Developer · Intern → Full-time",
    period: "Jan 2024 – Nov 2025",
    context:
      "Product and client studio in Mohali, India. Internship from January 2024, full-time from July 2024.",
    groups: [
      {
        title: "Highlights",
        points: [
          "Built and shipped web and mobile apps for B2B, healthcare and e-commerce clients, and led development of Fayda Hub, a B2B stationery ordering app.",
          "Built GitHub organisation sync on the GitHub REST API and webhooks.",
          "Worked on Apollo Federation GraphQL services, Docker deployments, AWS Lambda functions and CI/CD pipelines, including Android and iOS release workflows for React Native apps.",
        ],
      },
    ],
    stack: ["React", "React Native", "Node.js", "Express", "GraphQL", "Apollo Federation", "Docker", "AWS Lambda", "GitHub Actions"],
    apps: [
      {
        name: "Fayda Hub",
        note: "B2B stationery ordering · Android & iOS",
        href: "https://apps.apple.com/in/app/fayda-hub/id6482287987",
        shots: shots("fayda-hub", 900, 1950, [
          "Fayda Hub home screen with offers and featured stationery products",
          "Fayda Hub product grid with prices and minimum order quantities",
          "Fayda Hub product categories",
          "Fayda Hub cart with quantity steppers for each item",
        ]),
      },
      {
        name: "Prima Childcare",
        note: "Paediatric care · Android & iOS",
        href: "https://play.google.com/store/apps/details?id=com.zversal.primachildcare",
        shots: shots("prima-childcare", 900, 1600, [
          "Prima Childcare home screen with doctors and specialisations",
          "Prima Childcare paediatrics page with a list of services",
          "Prima Childcare Health Bytes articles",
          "Prima Childcare specialisations list",
        ]),
      },
      {
        name: "ZBot Conversations",
        note: "WhatsApp business chatbot · Android & iOS",
        href: "https://play.google.com/store/apps/details?id=com.zversal.zbotconversation",
        shots: shots("zbot-conversations", 900, 1600, [
          "ZBot Conversations contact list",
          "ZBot Conversations contact search by number",
          "A chatbot conversation in ZBot Conversations",
        ]),
      },
      {
        name: "Hissaria Steel",
        note: "Dealer ordering for a steel distributor · Android",
        href: "https://play.google.com/store/apps/details?id=com.zversal.b2bmanagement",
        shots: shots("hissaria-steel", 900, 1600, [
          "Hissaria Steel stock list of steel products",
          "Hissaria Steel estimate form with customer, items and quantities",
          "Hissaria Steel estimate filter by date range",
          "Hissaria Steel estimates list with view, edit and PDF actions",
        ]),
      },
    ],
  },
];

export type Architecture = {
  title: string;
  caption: string;
  steps: { label: string; detail: string }[];
};

export type Project = {
  slug: string;
  /** Groups the showcase: team products at work, published developer tools, own mobile apps. */
  kind: "work" | "tool" | "app";
  name: string;
  tagline: string;
  /** One line on my part in it. On team products this is the claim a reader should check. */
  owned: string;
  /** Employer and period, for team products. */
  context?: string;
  /** Short, checkable facts shown as a mono line: counts, limits, guarantees. */
  facts?: string[];
  problem: string;
  built: string[];
  decisions: string[];
  stack: string[];
  quality?: string;
  status: string;
  npm?: string;
  links: { label: string; href: string }[];
  /** Optional pipeline diagram. Every step must exist in the real implementation. */
  architecture?: Architecture;
  /** Real screenshots. "phone" shots sit three across, "wide" shots show the first, with the rest in the viewer. */
  gallery?: { kind: "phone" | "wide"; caption: string; shots: Shot[] };
  /** Real terminal output, for tools whose product is text. */
  output?: { caption: string; command: string; text: string };
};

/** The showcase's groups, in page order. */
export const projectGroups = [
  {
    kind: "work",
    title: "At Truxo",
    note: "Team products on the app stores. Each one says which part is mine.",
  },
  {
    kind: "app",
    title: "My own apps",
    note: "Built and released on my own. Both are on Google Play.",
  },
  {
    kind: "tool",
    title: "Developer tools",
    note: "Open source. Each one has tests and CI.",
  },
] as const satisfies readonly { kind: Project["kind"]; title: string; note: string }[];

export const projects: Project[] = [
  {
    slug: "truxo-tracker",
    kind: "work",
    name: "Truxo Tracker",
    tagline: "The driver app of the Truxo transportation management platform, on Android and iOS.",
    context: "Truxo · Dec 2025 – Present",
    owned: "My part: the Android background-location layer in Kotlin, driver chat, crash and ANR fixes, and the release builds.",
    facts: ["Kotlin foreground service", "On-device stop zones", "Offline location queue"],
    problem:
      "Dispatch needs to know where a truck is when the driver's phone is locked, in a pocket or freshly rebooted, which is exactly when Android is most eager to stop a background app. A gap in tracking tends to turn into a phone call to the driver.",
    built: [
      "The Android background-location layer of the React Native app, in Kotlin: a foreground service, a boot receiver and a native bridge module.",
      "Arrive and depart stop zones evaluated on the device, with an offline queue that flushes when the app reopens.",
      "Driver chat with attachments, live read receipts and message translation, and the driver-facing screens for Relay fuel and lumper codes.",
      "Versioning and EAS release builds, R8 minification, and the app's unit-test suite behind a pre-push gate.",
    ],
    decisions: [
      "Stop zones are evaluated on the phone, so an arrival is recorded even where there is no signal and uploaded later from the queue.",
      "A native exit-reasons module records why the OS stopped tracking, so a gap is diagnosed from data instead of guessed at.",
      "A pre-push gate runs the unit tests, so a failing change is caught before it reaches a release build.",
    ],
    stack: ["React Native", "Expo", "Kotlin", "TypeScript", "Socket.io", "Firebase Crashlytics", "EAS Build"],
    status: "Live on Google Play and the App Store",
    links: [
      { label: "Google Play", href: "https://play.google.com/store/apps/details?id=ai.truxo.truxotracker" },
      { label: "App Store", href: "https://apps.apple.com/us/app/truxo-tracker/id6748335865" },
    ],
    gallery: {
      kind: "phone",
      caption: "A Truxo team product. Screenshots from the public Google Play listing.",
      shots: shots("truxo-tracker", 900, 1600, [
        "Truxo Tracker store graphic: the driver home screen over the web dispatch board",
        "Truxo Tracker home screen with the accepted load and its stops",
        "Truxo Tracker chat: load group chats and broadcast options",
        "Truxo Tracker past loads, grouped by month with miles and delivery status",
        "Truxo Tracker load details: weight, miles, stops and pickup and delivery times",
        "Truxo Tracker loads list with completed and draft loads",
      ]),
    },
  },
  {
    slug: "book-crm",
    kind: "work",
    name: "Book CRM",
    tagline: "Truxo's sales CRM for reps on the road, on Android and iOS.",
    context: "Truxo · Aug 2026 – Present",
    owned: "My part: the voice assistant, from speech and turn detection to the confirmation step before it changes anything.",
    facts: ["Custom turn detection", "Signed, expiring confirmations"],
    architecture: {
      title: "One spoken request, end to end",
      caption: "The model can only call tools. Anything that changes a record waits for the rep to confirm.",
      steps: [
        { label: "Listen", detail: "The platform's speech recogniser turns speech into text. Only the transcript goes to Truxo's backend." },
        { label: "Decide the turn", detail: "The app reads the words as well as the pause before it treats a sentence as finished." },
        { label: "Call tools", detail: "The backend lets the model call the same CRM services the screens use, with the rep's permissions." },
        { label: "Confirm", detail: "A change comes back as a card. Confirming sends a signed token bound to that rep and that exact change." },
        { label: "Act and record", detail: "The change runs once, lands in the audit trail, and the screens behind the assistant refresh." },
      ],
    },
    problem:
      "A sales rep between two visits has one free hand and a few seconds. Logging a call or moving a lead through forms does not happen, and the CRM goes stale. Speaking is faster, but an assistant that can write to a CRM must never act on half a sentence.",
    built: [
      "The voice assistant inside the app: sessions, streamed replies, chat state and the overlay. Typed input works the same way.",
      "Day planning and call prep: a ranked brief of the day, summary cards for a lead, and a button on the brief that starts a follow-up.",
      "Outside the assistant: the Gmail and Google Calendar screens, email drafts with scheduled sends and an outbox, and the redesigned pipeline stages.",
    ],
    decisions: [
      "Changes are proposed, never just done: the rep confirms a card, and the server acts only on a signed, short-lived token tied to that rep and those exact values. Silence is never consent.",
      "Turn detection is the app's own. The OS recogniser ends a turn on silence alone, so a pause mid-sentence used to run half a request. A pure function now weighs the words too, and is tested without a microphone.",
      "No model-provider key ships in the app and no audio is sent to Truxo. The platform recogniser produces the text, and the app talks only to Truxo's backend.",
    ],
    stack: ["React Native", "Expo", "TypeScript", "Redux Toolkit", "RTK Query", "Node.js", "OpenRouter", "Vitest"],
    status: "Live on Google Play and the App Store",
    links: [
      { label: "Google Play", href: "https://play.google.com/store/apps/details?id=ai.truxo.crm" },
      { label: "App Store", href: "https://apps.apple.com/us/app/book-crm/id6803867238" },
    ],
    gallery: {
      kind: "phone",
      caption: "A Truxo team product. Screenshots from the public Google Play listing, which shows the rest of the app, not the assistant.",
      shots: shots("book-crm", 900, 1950, [
        "Book CRM pipeline, grouped by stage with deal values",
        "Book CRM drafting a WhatsApp follow-up with purpose, tone and length options",
        "Book CRM closed deals, won and lost, by month",
        "A lead in Book CRM with calls, emails and WhatsApp messages on one timeline",
        "Book CRM Today screen: overdue follow-ups, leads needing a first touch and newly assigned leads",
      ]),
    },
  },
  {
    slug: "ai-vault",
    owned: "I built and released this on my own, native modules included.",
    facts: ["No INTERNET permission", "OCR on the phone", "2 native modules, Swift and Kotlin"],
    kind: "app",
    architecture: {
      title: "Offline document-processing pipeline",
      caption: "Every step runs on the phone. The release build has no INTERNET permission.",
      steps: [
        { label: "Capture", detail: "Camera scan, PDF import or photos from the library." },
        { label: "Extract text", detail: "Embedded PDF text via PDFKit or pdfbox. Scanned pages go through Vision or ML Kit OCR." },
        { label: "Classify", detail: "A keyword classifier picks the document type, then heuristics pull dates, amounts and reference numbers." },
        { label: "Store", detail: "Files stay on the filesystem and out of cloud backups. SQLite holds metadata and an FTS5 index." },
        { label: "Use", detail: "Full-text search, expiry reminders as local notifications, behind a biometric lock." },
      ],
    },
    name: "AI Vault",
    tagline: "A private document vault for Android that never touches the network.",
    problem:
      "Insurance policies, warranties and vehicle papers carry expiry dates that are easy to miss, and most scanner apps upload your documents to someone's cloud to read them.",
    built: [
      "Scan with the camera or import PDFs and photos. The phone reads the text, sorts the document into a category and pulls out expiry dates and amounts.",
      "Reminders before a date arrives, full-text search across every page, a biometric lock, and multi-page documents with a page editor.",
    ],
    decisions: [
      "The release build has no INTERNET permission, so the app cannot upload anything. Android enforces the privacy claim for me.",
      "Custom Expo native modules in Swift (PDFKit, Vision) and Kotlin (PdfRenderer, pdfbox, ML Kit) behind one interface, validated on both platforms in a spike before any feature depended on them.",
      "Documents live on the filesystem and out of cloud backups. SQLite holds only metadata and an FTS5 index.",
    ],
    stack: ["React Native", "Expo SDK 57", "TypeScript", "Kotlin", "Swift", "SQLite / Drizzle", "Zustand", "Jest"],
    quality: "Unit tests and CI (typecheck, lint, test) · source private",
    status: "Live on Google Play",
    links: [
      { label: "Google Play", href: "https://play.google.com/store/apps/details?id=com.souravkashyap.aivault" },
    ],
    gallery: {
      kind: "phone",
      caption: "Screenshots from the Google Play listing",
      shots: shots("ai-vault", 900, 2000, [
        "AI Vault home screen: an expired certificate under Needs attention, then categories and recent documents",
        "AI Vault document list with category tabs and each document's expiry date",
        "A car insurance policy in AI Vault with its expiry date, reminder and extracted policy details",
        "AI Vault search, with upcoming dates grouped by how soon they arrive",
        "AI Vault settings: app lock, reminders and storage used on the phone",
      ]),
    },
  },
  {
    slug: "dabba-dash",
    owned: "A solo build. I wrote the engine, drew every sprite in code and published it.",
    facts: ["Fixed 1/120 s step", "6 scooters", "13 achievements", "60 tests"],
    kind: "app",
    name: "Dabba Dash",
    tagline: "A three-lane delivery-runner game for Android, rendered entirely in code.",
    problem:
      "Endless runners feel unfair when the spawner can box you in, and they stutter on mid-range phones when every frame re-draws complex sprites. I wanted to build one that is fair by construction and smooth on ordinary Android hardware.",
    built: [
      "A complete game: lane-switching on swipe or tap, traffic and obstacles, deliveries with drop zones, power-ups, six scooters, four upgrades, daily missions and 13 achievements.",
      "Every sprite is drawn in code with React Native Skia and every sound effect and music loop is synthesised by a script, so there is no third-party art or audio in it.",
    ],
    decisions: [
      "The simulation is a pure, deterministic engine with one fixed 1/120 s step and a seedable PRNG. There is no React, Skia or Math.random inside it, so a run can be replayed and tested.",
      "A lane planner enforces a fairness rule: whatever spawns, a survivable route always exists.",
      "Sprites are recorded once as Skia pictures and replayed each frame. A benchmark build logs FPS to logcat, and an invincible mode lets a run soak unattended.",
    ],
    stack: ["React Native", "Expo SDK 58", "TypeScript", "React Native Skia", "Reanimated", "Zustand", "Jest"],
    quality: "60 tests (engine, collision, spawner fairness, progression) · strict TypeScript · source private",
    status: "Live on Google Play",
    links: [
      { label: "Google Play", href: "https://play.google.com/store/apps/details?id=com.souravkashyap.dabbadash" },
    ],
    gallery: {
      kind: "phone",
      caption: "Screenshots from the Google Play listing",
      shots: shots("dabba-dash", 900, 1600, [
        "Dabba Dash gameplay: a scooter weaving between a truck and an auto-rickshaw",
        "Dabba Dash menu with the Play, Garage and Missions buttons",
        "Dabba Dash gameplay at a zebra crossing with a bus, a car and an auto-rickshaw ahead",
        "Dabba Dash garage: six scooters, one in use and the rest priced in coins",
        "Dabba Dash daily missions with progress bars and coin rewards",
        "Dabba Dash game-over card with distance, dabbas delivered and a Ride Again button",
      ]),
    },
  },
  {
    slug: "expopulse",
    owned: "Mine from the first rule to the npm release. It has 59 rules now.",
    facts: ["59 rules", "6 layers checked", "5 report formats", "80 tests"],
    kind: "tool",
    architecture: {
      title: "Static-analysis pipeline",
      caption: "One pass from project files to a scored report. Fixes are a separate command you run on purpose.",
      steps: [
        { label: "Discover", detail: "Config via cosmiconfig, project files via fast-glob, with a results cache." },
        { label: "Parse", detail: "Babel AST for code, sharp for image metadata, plus app config, Gradle, manifest and Info.plist." },
        { label: "Run rules", detail: "59 rules across code, assets, dependencies, Expo config, Android and iOS." },
        { label: "Score", detail: "Weighted health scores per category. Repeated findings are damped and absent layers are N/A." },
        { label: "Report or fix", detail: "Terminal, JSON, Markdown, HTML or SARIF 2.1.0. Fixes use a backup and an atomic write." },
      ],
    },
    name: "ExpoPulse",
    tagline: "Static analysis and safe auto-fixes for Expo and React Native apps.",
    problem:
      "Expo apps fail store review, ship oversized bundles or carry misconfigured native code for reasons that hide across JavaScript, assets, app config, Gradle files and Info.plist. A code review rarely looks at all of those together.",
    built: [
      "A CLI (analyze, doctor, fix, compare, report) with 59 rules across code, assets, dependencies, Expo config, Android and iOS.",
      "Reporters for the terminal, JSON, Markdown, HTML and SARIF 2.1.0, plus per-category health scores.",
      "An Agent Skill so coding agents can run the same checks.",
    ],
    decisions: [
      "Auto-fixes write atomically, take a backup first and refuse paths outside the project, so an interrupted fix cannot leave a half-written file.",
      "Scoring damps repeated findings and marks layers that don't apply as N/A instead of rewarding their absence.",
      "Asset checks understand Metro's density and platform variants (@2x, .ios.png) before calling an image unused.",
    ],
    stack: ["TypeScript", "Babel AST", "pnpm monorepo", "sharp", "Vitest", "tsup", "Biome"],
    quality: "80 tests · CI on Node 20, 22, 24 · MIT",
    status: "Active · pre-1.0",
    npm: "expopulse",
    links: [
      { label: "GitHub", href: "https://github.com/sourav2024/expopulse" },
      { label: "npm", href: "https://www.npmjs.com/package/expopulse" },
    ],
    output: {
      caption: "Real output from the repo's demo app (excerpt)",
      command: "npx expopulse analyze",
      text: `Health Score    73/100
ERROR 3   WARN 26   INFO 17

expo 60 · android 64 · deps 70
assets 72 · code 83
performance 96

ANDROID (10)
 ERROR  targetSdkVersion is 33;
        Google Play requires at
        least 34 to publish app
        updates.
        android/app/build.gradle:10
 WARN   Cleartext HTTP traffic is
        enabled app-wide via
        usesCleartextTraffic.
 WARN   Permission CAMERA is
        declared 2 times (first
        at line 3).
        ✚ auto-fixable`,
    },
  },
  {
    slug: "technical-seo-mcp",
    owned: "I wrote all 14 tools, and none of them needs an API key.",
    facts: ["14 MCP tools", "2 runtime dependencies", "150 tests"],
    kind: "tool",
    name: "Technical SEO MCP",
    tagline: "An MCP server that gives AI assistants a working technical-SEO toolkit.",
    problem:
      "AI assistants can talk about SEO but cannot check a live site. This server gives them tools that fetch, crawl and measure, with no API keys.",
    built: [
      "14 MCP tools: full audit, site crawl, Lighthouse, rendering, HTTPS, page essentials, caching, sitemap, robots.txt, structured data, hreflang, URL structure, keyword placement and AI-crawler access.",
      "Reports as Markdown, JSON or a standalone HTML file.",
      "A bundled agent skill with config templates for Claude, Codex and VS Code.",
    ],
    decisions: [
      "An optional SSRF guard blocks private, loopback and link-local hosts and re-checks after every redirect hop.",
      "The crawler runs concurrent workers on one shared queue, seeds from sitemaps (index-aware, discovered through robots.txt) and falls back to breadth-first links, with a politeness delay and cancellation.",
      "Only two runtime dependencies: the MCP SDK and zod.",
    ],
    stack: ["Node.js", "MCP SDK", "zod", "Lighthouse"],
    quality: "150 tests · CI on Node 20, 22, 24 and macOS · MIT",
    status: "Published · v1.2",
    npm: "technical-seo-mcp",
    links: [
      { label: "GitHub", href: "https://github.com/sourav2024/seo-mcp" },
      { label: "npm", href: "https://www.npmjs.com/package/technical-seo-mcp" },
    ],
    gallery: {
      kind: "wide",
      caption: "The generated HTML audit report",
      shots: shots("technical-seo-mcp", 676, 1400, [
        "HTML SEO audit report generated by technical-seo-mcp, showing scored sections for a site",
      ]),
    },
  },
  {
    slug: "scale-guard",
    owned: "A solo project. Every finding it reports comes with a file and a line number.",
    facts: ["0 runtime dependencies", "50 tests", "CI on Node 18, 20, 22"],
    kind: "tool",
    architecture: {
      title: "Scan and reporting workflow",
      caption: "Read-only from end to end: the scanner never executes project code or prints secrets.",
      steps: [
        { label: "Repository", detail: "A repo path, or only the files changed since a git ref in PR mode." },
        { label: "Static scan", detail: "Pool config, PrismaClient instances, queue workers, transactions, loops, polling, process model." },
        { label: "Ranked leads", detail: "Findings with file:line evidence, ranked by severity per deployable, with credentials redacted." },
        { label: "Connection budget", detail: "Prisma's pool formula and Little's law size the pool, optionally straight from scan output." },
        { label: "Agent or CI", detail: "Markdown or JSON for a coding agent to verify, or an exit code that gates CI." },
      ],
    },
    name: "ScaleGuard",
    tagline: "Evidence-first scalability audits for Node.js services on PostgreSQL or MySQL.",
    problem:
      "Connection-pool exhaustion, N+1 queries and transactions that wait on the network usually surface only under production load. The code patterns behind them are visible much earlier, if something looks.",
    built: [
      "A zero-dependency static scanner for pool config, duplicate PrismaClient instances, queue-worker concurrency, transactions with external I/O, queries inside loops, unbounded findMany and polling.",
      "A connection-budget calculator based on Prisma's default pool formula and Little's law, which can read its input straight from scan output.",
      "Installs as an Agent Skill for Claude Code and Codex. For CI there is a PR mode (--changed-since) and --fail-on exit codes.",
    ],
    decisions: [
      "Read-only by design: it never prints .env values and redacts credentials in output.",
      "Findings are reported as leads with file:line evidence, so an agent verifies the code before recommending a change.",
      "Results are grouped per deployable, because a worker's concurrency counts against the pool of the process it runs in.",
    ],
    stack: ["Node.js", "ES modules", "node:test", "Prisma", "PostgreSQL / MySQL"],
    quality: "50 tests · CI on Node 18, 20, 22 · npm provenance · MIT",
    status: "Published · v1",
    npm: "scale-guard",
    links: [
      { label: "GitHub", href: "https://github.com/sourav2024/scale-guard" },
      { label: "npm", href: "https://www.npmjs.com/package/scale-guard" },
      { label: "skills.sh", href: "https://www.skills.sh/sourav2024/scale-guard" },
    ],
    output: {
      caption: "Real output from the repo's evaluation fixture (excerpt)",
      command: "npx scale-guard scan ./app",
      text: `Leads: 2 high, 4 medium, 0 low,
5 context.

Queue workers: 3; summed
concurrency: 25, of which
DB-using: 20.

## Interactive transactions with
   external I/O
_Holds a connection across network
calls._
- src/routes/orders.ts:36
  (high, external I/O: fetch,
  timeout=30000)
  await prisma.$transaction(…)

## Database URLs in env files
- .env.example DATABASE_URL:
  connection_limit=ABSENT`,
    },
  },
  {
    slug: "wintercode",
    owned: "I built it on my own to get snow in VS Code without patching VS Code.",
    facts: ["3 themes", "9 commands", "15 settings", "75 tests"],
    kind: "tool",
    architecture: {
      title: "Where the snow runs",
      caption: "The extension host never animates: it only sends a message when a setting changes.",
      steps: [
        { label: "Settings", detail: "15 settings, validated and clamped. Commands, the status bar and the live-preview pickers write them." },
        { label: "Extension host", detail: "One hub pushes the config to every snow surface and routes their messages." },
        { label: "Webviews", detail: "Snow Globe view and Snow Window tab, under a nonce-locked CSP. Hidden views run no page at all." },
        { label: "Snow engine", detail: "DOM-free TypeScript with a seeded PRNG: depth layers, gusting wind, storms, settling snow." },
        { label: "Canvas", detail: "Pre-rendered flake sprites, capped pixel density, FPS tiers and a low-power fallback." },
      ],
    },
    name: "WinterCode",
    tagline: "Ambient snowfall and three winter color themes for VS Code, built only on supported APIs.",
    problem:
      "Extensions that put snow over the editor patch VS Code's own installation files, which makes VS Code report a corrupted install and breaks on every update. I wanted the same atmosphere using only the supported extension API, at no cost to typing.",
    built: [
      "A Snow Globe view and a full-size Snow Window with depth-layered flakes, gusting wind, four intensities, Snowstorm Mode and snow that settles in a thin, self-melting layer.",
      "Three color themes generated from one palette file. The test suite checks every syntax color for WCAG AA contrast against the editor background.",
      "Nine commands, live preview in the theme and intensity pickers, a status-bar toggle and a getting-started walkthrough.",
    ],
    decisions: [
      "Snow lives in webviews beside the code, never over it: VS Code has no supported overlay API, so the extension can't interfere with typing, scrolling or selection.",
      "Animation runs in the webview's renderer process and stops completely while snow is off, motion is reduced or the view is hidden. Auto quality drops to a low-power tier if frames get expensive.",
      "A manifest test cross-checks every contributed command, setting, default and range in package.json against the code.",
    ],
    stack: ["TypeScript", "VS Code Extension API", "Webviews", "Canvas 2D", "esbuild", "node:test", "@vscode/test-electron"],
    quality: "65 unit tests · 10 integration tests in VS Code · MIT",
    status: "Live on the VS Code Marketplace · v1.0",
    links: [
      { label: "VS Code Marketplace", href: "https://marketplace.visualstudio.com/items?itemName=sourav2024.wintercode" },
      { label: "GitHub", href: "https://github.com/sourav2024/wintercode" },
    ],
    gallery: {
      kind: "wide",
      caption: "Rendered by the extension itself: the Snow Window and the three themes",
      shots: [
        ...shots("wintercode", 1200, 560, [
          "WinterCode Snow Window: snow falling over an aurora, a moon and snow-capped mountains",
        ]),
        ...shots(
          "wintercode",
          1280,
          760,
          [
            "Midnight Snow theme in VS Code with the Snow Globe view in the sidebar",
            "Arctic Aurora theme in VS Code with the Snow Globe view in the sidebar",
            "Cozy Winter theme in VS Code with the Snow Globe view in the sidebar",
          ],
          2,
        ),
      ],
    },
  },
];

export const ecosystem = [
  { name: "expopulse", kind: "npm · CLI", href: "https://www.npmjs.com/package/expopulse", npm: "expopulse" },
  { name: "@expopulse/core", kind: "npm · library", href: "https://www.npmjs.com/package/@expopulse/core", npm: "@expopulse/core" },
  { name: "scale-guard", kind: "npm · CLI + Agent Skill", href: "https://www.npmjs.com/package/scale-guard", npm: "scale-guard" },
  { name: "technical-seo-mcp", kind: "npm · MCP server", href: "https://www.npmjs.com/package/technical-seo-mcp", npm: "technical-seo-mcp" },
] as const;

export const alsoShipped = [
  {
    name: "Agent Skills on skills.sh",
    note: "ScaleGuard and ExpoPulse are installable as skills for Claude Code, Codex and other coding agents.",
    href: "https://www.skills.sh/sourav2024",
    label: "skills.sh",
  },
];

export const expertise = [
  {
    area: "Backend engineering",
    items: ["Node.js", "TypeScript", "Express", "REST APIs", "Socket.io", "BullMQ", "JWT auth"],
    evidence: "Marketplace, payments and real-time services at Truxo.",
  },
  {
    area: "Frontend engineering",
    items: ["React 19", "Next.js", "Redux Toolkit", "TanStack Table", "Tailwind CSS"],
    evidence: "The TMS web app at Truxo, and this site.",
  },
  {
    area: "Mobile engineering",
    items: ["React Native", "Expo & EAS", "Kotlin modules", "Swift modules", "Crashlytics"],
    evidence: "Background location in a driver app, on-device OCR in AI Vault and a Skia game in Dabba Dash.",
  },
  {
    area: "Data",
    items: ["MySQL", "PostgreSQL", "Prisma", "Redis", "SQLite FTS5"],
    evidence: "Connection-pool and query analysis in ScaleGuard.",
  },
  {
    area: "Cloud and DevOps",
    items: ["Docker", "GitHub Actions", "AWS", "npm provenance", "EAS Build"],
    evidence: "CI matrices and signed releases on every published package.",
  },
  {
    area: "AI and developer tooling",
    items: ["OpenAI", "Gemini", "OpenRouter", "Tool-calling agents", "LiveKit voice", "MCP servers", "Babel AST"],
    evidence: "LLM pipelines and voice agents at work, MCP servers and static analysers in public.",
  },
];

export const education = {
  degree: "B.Tech, Computer Science and Engineering",
  school: "Guru Nanak Dev University Regional Campus, Gurdaspur",
  period: "2020 – 2024",
};

export const interests = [
  { title: "Backend architecture", note: "Service boundaries, queues and idempotent workflows." },
  { title: "Database internals", note: "Query planning, MVCC, indexing and connection pooling in PostgreSQL." },
  { title: "Distributed systems", note: "Delivery guarantees, retries with backoff, consistency trade-offs." },
  { title: "AI engineering", note: "Structured output, tool permissions, evaluation and failover." },
  { title: "Developer productivity", note: "Tools that find problems in code before production does." },
  { title: "Mobile engineering", note: "Offline-first apps and the native layer under React Native." },
];
