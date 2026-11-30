// Builds the résumé as PDF (HTML printed by headless Chrome) and DOCX (docx-js)
// from resume/content.mjs.
//
//   npm run resume             # writes resume/dist/ and updates public/<pdf> for the site
//   npm run resume -- --draft  # writes resume/dist/*_draft.* only; nothing else is touched
//   CHROME_PATH=/path/to/chrome npm run resume
//   RESUME_SITE_URL=https://example.com npm run resume   # portfolio link in the header

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AlignmentType, BorderStyle, Document, ExternalHyperlink, LevelFormat, Packer,
  Paragraph, TabStopType, TextRun,
} from "docx";
import { resume as r } from "./content.mjs";

const draft = process.argv.includes("--draft");
const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(here, "dist");
const publicName = "Sourav_Kashyap_Resume_2027";
const base = draft ? `${publicName}_draft` : publicName;
mkdirSync(dist, { recursive: true });

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// ───────────────────────── HTML → PDF ─────────────────────────
function html() {
  const link = (c) => `<a href="${c.href}">${esc(c.label)}</a>`;
  const sep = ` <span class="sep">|</span> `;

  const jobs = r.experience
    .map(
      (j) => `
    <div class="item">
      <div class="row"><span><span class="strong">${esc(j.role)}</span>${sep}<span class="company">${esc(j.company)}</span>${sep}<span class="muted">${esc(j.context)}</span></span><span class="date">${esc(j.period)}</span></div>
      <ul>${j.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>
    </div>`,
    )
    .join("");

  const apps = r.apps
    .map(
      (p) =>
        `<li><span class="strong">${esc(p.name)}</span> <span class="muted">(${esc(p.note)})</span> — ${esc(p.text)} <span class="muted">${p.links.map(link).join(" · ")}</span></li>`,
    )
    .join("");

  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${esc(r.name)} — Résumé</title>
<style>
  /* One page of A4. If an edit spills onto a second page, cut words before shrinking type. */
  @page { size: A4; margin: 11mm 14mm 10mm; }
  * { box-sizing: border-box; }
  body { font-family: "Helvetica Neue", Arial, sans-serif; font-size: 9.3pt; line-height: 1.32; color: #17181b; margin: 0; }
  a { color: inherit; text-decoration: none; }
  ul.projects a { text-decoration: underline; text-decoration-color: #a9a69c; text-underline-offset: 1.5pt; }
  p { margin: 0; }
  .strong { font-weight: 600; }
  .muted { color: #33363b; }

  h1 { font-size: 20pt; font-weight: 600; letter-spacing: -0.2pt; line-height: 1.1; margin: 0; }
  .title { font-size: 10.4pt; margin-top: 3pt; }
  .title .strong { color: #1d5c4c; }
  .contact { font-size: 9pt; color: #33363b; margin-top: 2.5pt; }
  .sep { color: #a9a69c; padding: 0 1.5pt; }

  h2 { font-size: 9.3pt; font-weight: 700; text-transform: uppercase; color: #1d5c4c;
       margin: 8pt 0 4pt; padding-bottom: 2pt; border-bottom: 0.75pt solid #c9c6bc; break-after: avoid; }

  ul { margin: 2pt 0 0; padding-left: 11pt; }
  li { margin: 0 0 1.5pt; padding-left: 1pt; }
  ul.skills { list-style: none; padding: 0; margin: 0; }
  ul.skills li { margin-bottom: 1pt; padding: 0; }
  ul.projects { margin-top: 0; }
  ul.projects li { margin-bottom: 2pt; }

  .item { margin-bottom: 5.5pt; break-inside: avoid; }
  .item:last-child { margin-bottom: 0; }
  .row { display: flex; justify-content: space-between; align-items: baseline; gap: 12pt; }
  .date { color: #33363b; white-space: nowrap; font-size: 9pt; }
  .company { font-weight: 600; }
</style></head><body>
  <h1>${esc(r.name)}</h1>
  <p class="title"><span class="strong">${esc(r.title)}</span>${sep}${esc(r.focus)}</p>
  <p class="contact">${esc(r.location)}${sep}${esc(r.availability)}</p>
  <p class="contact">${r.contacts.map(link).join(sep)}</p>

  <h2>Summary</h2>
  <p>${esc(r.summary)}</p>

  <h2>Technical Skills</h2>
  <ul class="skills">${r.skills.map(([k, v]) => `<li><span class="strong">${esc(k)}:</span> ${esc(v)}</li>`).join("")}</ul>

  <h2>Work Experience</h2>
  ${jobs}

  <h2>Live Mobile Apps</h2>
  <ul class="projects">${apps}</ul>

  <h2>Education</h2>
  <div class="row"><span class="strong">${esc(r.education.degree)}</span><span class="date">${esc(r.education.period)}</span></div>
  <p class="muted">${esc(r.education.school)} · ${esc(r.education.detail)}</p>
</body></html>`;
}

const htmlPath = path.join(dist, `${base}.html`);
const pdfPath = path.join(dist, `${base}.pdf`);
writeFileSync(htmlPath, html());

const chrome = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
if (!existsSync(chrome)) throw new Error(`Chrome not found at ${chrome}; set CHROME_PATH`);
execFileSync(chrome, [
  "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
  `--print-to-pdf=${pdfPath}`, `file://${htmlPath}`,
], { stdio: "ignore" });
if (!draft) copyFileSync(pdfPath, path.join(here, "..", "public", `${publicName}.pdf`));

// ───────────────────────── DOCX ─────────────────────────
const FONT = "Arial";
const INK = "17181B";
const ACCENT = "1D5C4C";
const MUTED = "33363B";
// A4 with 14mm side margins → text width for the right-aligned tab stop.
const SIDE = 794;
const TEXT_W = 11906 - 2 * SIDE;
const BODY = 18; // half-points → 9pt

// Every run sets font and size explicitly: some viewers ignore document defaults.
const T = (o) => new TextRun(typeof o === "string" ? { text: o, font: FONT, size: BODY } : { font: FONT, size: BODY, ...o });
const A = (c, opts = {}) => new ExternalHyperlink({ link: c.href, children: [T({ text: c.label, ...opts })] });
const SEP = (opts = {}) => T({ text: "  |  ", color: "A9A69C", ...opts });

const heading = (text) =>
  new Paragraph({
    keepNext: true,
    spacing: { before: 150, after: 70 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "C9C6BC", space: 2 } },
    children: [T({ text: text.toUpperCase(), bold: true, color: ACCENT })],
  });

const rowLine = (left, right, rightHref) =>
  new Paragraph({
    keepNext: true,
    tabStops: [{ type: TabStopType.RIGHT, position: TEXT_W }],
    spacing: { before: 80, after: 10 },
    children: [
      ...left,
      T("\t"),
      rightHref ? A({ label: right, href: rightHref }, { color: MUTED, size: 18 }) : T({ text: right, color: MUTED, size: 18 }),
    ],
  });

const bullet = (children) =>
  new Paragraph({ numbering: { reference: "bullets", level: 0 }, spacing: { after: 20 }, children });
const bulletText = (text) => bullet([T(text)]);

const plain = (children, spacing = { after: 30 }, extra = {}) => new Paragraph({ spacing, children, ...extra });

const children = [
  plain([T({ text: r.name, bold: true, size: 40 })], { after: 30 }),
  plain([T({ text: r.title, bold: true, color: ACCENT, size: 21 }), SEP({ size: 21 }), T({ text: r.focus, size: 21 })], { after: 40 }),
  plain([T({ text: r.location, color: MUTED }), SEP(), T({ text: r.availability, color: MUTED })], { after: 10 }),
  plain(r.contacts.flatMap((c, i) => [...(i ? [SEP()] : []), A(c, { color: MUTED })]), { after: 20 }),

  heading("Summary"),
  plain([T(r.summary)]),

  heading("Technical Skills"),
  ...r.skills.map(([k, v]) => plain([T({ text: `${k}: `, bold: true }), T(v)], { after: 12 })),

  heading("Work Experience"),
  ...r.experience.flatMap((j) => [
    rowLine([T({ text: j.role, bold: true }), SEP(), T({ text: j.company, bold: true }), SEP(), T({ text: j.context, color: MUTED })], j.period),
    ...j.bullets.map(bulletText),
  ]),

  heading("Live Mobile Apps"),
  ...r.apps.map((p) =>
    bullet([
      T({ text: p.name, bold: true }),
      T({ text: ` (${p.note})`, color: MUTED }),
      T(` — ${p.text} `),
      ...p.links.flatMap((c, i) => [...(i ? [T({ text: " · ", color: MUTED })] : []), A(c, { color: MUTED, underline: {} })]),
    ]),
  ),

  heading("Education"),
  rowLine([T({ text: r.education.degree, bold: true })], r.education.period),
  plain([T({ text: `${r.education.school} · ${r.education.detail}`, color: MUTED })]),
];

const doc = new Document({
  creator: r.name,
  title: `${r.name} — Résumé`,
  styles: { default: { document: { run: { font: FONT, size: BODY, color: INK }, paragraph: { spacing: { line: 259 } } } } },
  numbering: {
    config: [{
      reference: "bullets",
      levels: [{
        level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 280, hanging: 200 } } },
      }],
    }],
  },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 620, bottom: 560, left: SIDE, right: SIDE } } },
    children,
  }],
});

const docxPath = path.join(dist, `${base}.docx`);
writeFileSync(docxPath, await Packer.toBuffer(doc));

console.log(`${draft ? "DRAFT — public/ not updated\n" : ""}PDF  ${pdfPath}\nDOCX ${docxPath}`);
