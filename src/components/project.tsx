import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import type { Project } from "@/content/site";
import { getNpmMeta } from "@/lib/npm";
import { Gallery } from "./gallery";
import { external, StatusPill, Tag } from "./ui";

/** Latest npm version and date; renders nothing if the registry can't be reached. */
export async function NpmLive({ pkg }: { pkg: string }) {
  const meta = await getNpmMeta(pkg);
  if (!meta) return null;
  return (
    <span className="t-meta text-muted" title="Read from the npm registry, refreshed daily">
      v{meta.version}
      {meta.published ? <> · {formatDate(meta.published)}</> : null}
    </span>
  );
}

function formatDate(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export const projectHref = (p: Pick<Project, "slug">) => `/projects/${p.slug}`;

/** Real terminal output. `clip` keeps it to card height on the home page. */
export function Terminal({ output, clip = false }: { output: NonNullable<Project["output"]>; clip?: boolean }) {
  return (
    <figure className="overflow-hidden rounded-xl border border-line bg-subtle">
      <div className="t-meta flex items-center gap-2 border-b border-line px-4 py-3 text-fg2">
        <span aria-hidden className="flex gap-1.5 pr-2">
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="size-2.5 rounded-full bg-line-strong" />
        </span>
        <span aria-hidden className="text-accent">$</span>
        {output.command}
      </div>
      <div className={clip ? "relative max-h-[19rem] overflow-hidden" : ""}>
        <pre className="t-meta overflow-x-auto px-4 py-4 leading-relaxed text-fg2">
          <code>{output.text}</code>
        </pre>
        {clip ? (
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-subtle to-transparent" />
        ) : null}
      </div>
      <figcaption className="t-small border-t border-line px-4 py-2.5 text-muted">{output.caption}</figcaption>
    </figure>
  );
}

/** Link buttons for a project: the first link is the main one. */
export function ProjectLinks({ links, lead }: { links: Project["links"]; lead?: React.ReactNode }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {lead ? <li>{lead}</li> : null}
      {links.map((l) => (
        <li key={l.href}>
          <a
            href={l.href}
            {...external}
            className="group inline-flex h-10 items-center gap-1.5 rounded-full border border-line-strong px-4 text-[0.875rem] font-medium transition-colors hover:border-muted hover:bg-surface"
          >
            {l.label}
            <ArrowUpRight className="size-3.5 text-muted transition-colors group-hover:text-accent" aria-hidden />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Checkable facts as one mono line with an accent rule. */
export function Facts({ facts }: { facts: string[] }) {
  return (
    <ul className="t-meta flex flex-wrap gap-x-5 gap-y-1 border-l-2 border-accent pl-3.5 text-fg2" aria-label="At a glance">
      {facts.map((f) => (
        <li key={f}>{f}</li>
      ))}
    </ul>
  );
}

/**
 * Home-page card: the picture first, then what it is, my part in it and where
 * to look. The full write-up lives on the project's own page.
 */
export function ProjectCard({ project, flip = false }: { project: Project; flip?: boolean }) {
  const href = projectHref(project);
  const { gallery, output } = project;

  return (
    <article
      aria-labelledby={`${project.slug}-title`}
      id={project.slug}
      className="grid items-center gap-8 border-t border-line pt-10 sm:pt-12 lg:grid-cols-12 lg:gap-14"
    >
      <div className={`min-w-0 lg:col-span-6 ${flip ? "lg:order-last" : ""}`}>
        {gallery ? (
          <Gallery
            shots={gallery.shots}
            layout={gallery.kind === "phone" ? "phones" : "cover"}
            label={`${project.name} screenshots`}
          />
        ) : output ? (
          <Terminal output={output} clip />
        ) : null}
      </div>

      <div className="min-w-0 lg:col-span-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {project.context ? <p className="t-meta text-muted">{project.context}</p> : null}
          <StatusPill>{project.status}</StatusPill>
          {project.npm ? (
            <Suspense fallback={null}>
              <NpmLive pkg={project.npm} />
            </Suspense>
          ) : null}
        </div>

        <h4 id={`${project.slug}-title`} className="t-h3 mt-4">
          <Link href={href} className="transition-colors hover:text-accent">
            {project.name}
          </Link>
        </h4>
        <p className="mt-3 text-[1.0625rem] font-medium leading-snug text-fg">{project.owned}</p>
        <p className="mt-3 text-fg2">{project.tagline}</p>

        {project.facts ? (
          <div className="mt-6">
            <Facts facts={project.facts} />
          </div>
        ) : null}

        <ul className="mt-6 flex flex-wrap gap-1.5" aria-label="Technologies">
          {project.stack.map((s) => (
            <li key={s}>
              <Tag>{s}</Tag>
            </li>
          ))}
        </ul>

        <div className="mt-7">
          <ProjectLinks
            links={project.links}
            lead={
              <Link
                href={href}
                className="group inline-flex h-10 items-center gap-1.5 rounded-full bg-fg px-4 text-[0.875rem] font-medium text-bg transition-opacity hover:opacity-85"
              >
                Case study
                <span className="sr-only">: {project.name}</span>
                <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </Link>
            }
          />
        </div>
      </div>
    </article>
  );
}
