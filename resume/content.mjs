// Résumé content — the single editable source for both the PDF and the DOCX.
// Same rule as the website: only claims backed by commits, public repos,
// npm releases or store listings. Run `npm run resume` after editing.

const portfolioUrl = process.env.RESUME_SITE_URL ?? "https://www.souravkashyap.in";
const bare = (u) => u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

export const resume = {
  name: "Sourav Kashyap",
  title: "Full-Stack Software Engineer",
  focus: "TypeScript, Node.js, React Native, AI/LLM Integrations and Developer Tools",
  location: "Chandigarh, India (UTC+5:30)",
  availability: "Open to remote roles and relocation with employer sponsorship",
  // One line under the name; keep it short enough not to wrap.
  contacts: [
    { label: "souravkashyap7869@gmail.com", href: "mailto:souravkashyap7869@gmail.com" },
    { label: "linkedin.com/in/sourav-kashyap-56b550269", href: "https://www.linkedin.com/in/sourav-kashyap-56b550269/" },
    { label: "github.com/sourav2024", href: "https://github.com/sourav2024" },
    { label: bare(portfolioUrl), href: portfolioUrl },
  ],

  summary:
    "Full-stack software engineer with 2+ years shipping production software across Node.js backends, React web apps and React Native mobile apps, down to Kotlin native modules. At Truxo I build real-time tracking, payments, LLM pipelines and voice agents for a transportation management platform. Outside work I design, build and release my own Android apps, and publish open-source developer tools on npm.",

  skills: [
    ["Languages", "TypeScript, JavaScript, SQL, Kotlin, Swift (native modules)"],
    ["Backend", "Node.js, Express, REST APIs, GraphQL, Socket.io, BullMQ, PostgreSQL, MySQL, Prisma, Redis"],
    ["Web and Mobile", "React 19, Next.js, Redux Toolkit, Tailwind CSS, React Native, Expo and EAS, Android native modules"],
    ["AI Engineering", "OpenAI, Gemini, OpenRouter, tool-calling agents, LiveKit voice agents, MCP servers"],
    ["DevOps and Testing", "Docker, GitHub Actions CI/CD, AWS (S3, Lambda), Firebase Crashlytics, Jest, Vitest"],
  ],

  experience: [
    {
      role: "Full Stack Developer",
      company: "Truxo",
      context: "Transportation management platform for carriers and brokers",
      period: "Dec 2025 – Present",
      bullets: [
        "Built the Android background-location layer of the React Native driver app in Kotlin (foreground service, boot receiver, native bridge), with on-device arrive/depart stop zones and an offline queue; fixed production crashes and ANRs from Firebase Crashlytics.",
        "Built a tool-calling voice assistant for the sales CRM app with its own turn detection, signed confirmations before any change and an audit trail, and a multilingual (English, Punjabi, Spanish) driver voice agent on LiveKit with Twilio SMS fallback.",
        "Built an LLM email-ingestion pipeline that turns broker emails and rate-confirmation PDFs into load records (MIME parsing, SendGrid Inbound Parse, Gemini/OpenAI failover via OpenRouter).",
        "Built the load marketplace (bid state machine, carrier load board, email bid-reply sync) and integrated Relay payments end to end with Express services, BullMQ queues and real-time notifications.",
        "Replaced polling on the Live Loads board with a shared Redis cache and batched Socket.io room joins; built driver chat with attachments, read receipts and translation; ran EAS release builds for both mobile apps.",
      ],
    },
    {
      role: "Full Stack Developer (Intern to Full-time)",
      company: "Zversal Private Limited",
      context: "Mohali, India",
      period: "Jan 2024 – Nov 2025",
      bullets: [
        "Built and shipped web and mobile apps for B2B, healthcare and e-commerce clients on Google Play and the App Store, including Prima Childcare, ZBot Conversations and Hissaria Steel; led development of Fayda Hub.",
        "Built GitHub organisation sync on the GitHub REST API and webhooks; worked on Apollo Federation GraphQL services, Docker deployments, AWS Lambda functions and the CI/CD behind Android and iOS releases.",
      ],
    },
  ],

  // Apps that are live on a store today. Own apps first, then team apps with my part in each.
  // Developer tools and case studies live on the site, not here.
  apps: [
    {
      name: "AI Vault",
      note: "own app, built and released solo",
      links: [{ label: "Google Play", href: "https://play.google.com/store/apps/details?id=com.souravkashyap.aivault" }],
      text: "Offline document vault for Android: on-device OCR and PDF text through custom Kotlin and Swift Expo modules, SQLite FTS5 search, expiry reminders and a biometric lock. The release build has no INTERNET permission.",
    },
    {
      name: "Dabba Dash",
      note: "own app, built and released solo",
      links: [{ label: "Google Play", href: "https://play.google.com/store/apps/details?id=com.souravkashyap.dabbadash" }],
      text: "Arcade game in React Native Skia with a deterministic fixed-step engine, a lane planner that guarantees a survivable route, and every sprite and sound generated in code. 60 tests.",
    },
    {
      name: "Truxo Tracker",
      note: "Truxo driver app",
      links: [
        { label: "Google Play", href: "https://play.google.com/store/apps/details?id=ai.truxo.truxotracker" },
        { label: "App Store", href: "https://apps.apple.com/us/app/truxo-tracker/id6748335865" },
      ],
      text: "My part: the Kotlin background-location layer, on-device stop zones, driver chat and the release builds.",
    },
    {
      name: "Book CRM",
      note: "Truxo sales app",
      links: [
        { label: "Google Play", href: "https://play.google.com/store/apps/details?id=ai.truxo.crm" },
        { label: "App Store", href: "https://apps.apple.com/us/app/book-crm/id6803867238" },
      ],
      text: "My part: the in-app voice assistant, plus the Gmail and Calendar screens, email drafts and scheduled sends.",
    },
    {
      name: "Fayda Hub",
      note: "Zversal client app, development lead",
      links: [
        { label: "Google Play", href: "https://play.google.com/store/apps/details?id=com.fayda.hub" },
        { label: "App Store", href: "https://apps.apple.com/in/app/fayda-hub/id6482287987" },
      ],
      text: "B2B stationery ordering app for wholesalers and retailers on Android and iOS: product catalogue, minimum order quantities and cart.",
    },
  ],

  education: {
    degree: "B.Tech, Computer Science and Engineering",
    school: "Guru Nanak Dev University Regional Campus, Gurdaspur",
    detail: "CGPA 8.37",
    period: "2020 – 2024",
  },
};
