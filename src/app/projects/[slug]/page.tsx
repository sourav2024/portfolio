import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { ArchitectureDiagram } from "@/components/architecture";
import { Footer } from "@/components/footer";
import { Gallery } from "@/components/gallery";
import { Header } from "@/components/header";
import { Facts, NpmLive, ProjectLinks, projectHref, Terminal } from "@/components/project";
import { StatusPill, Tag } from "@/components/ui";
import { profile, projectGroups, projects } from "@/content/site";
import { siteUrl } from "@/lib/site";

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/projects/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const project = projects.find((p) => p.slug === slug);
  if (!project) return {};
  const description = `${project.tagline} ${project.owned}`;
  return {
    title: project.name,
    description,
    alternates: { canonical: projectHref(project) },
    openGraph: {
      type: "article",
      url: projectHref(project),
      title: `${project.name} — ${profile.name}`,
      description,
      siteName: profile.name,
    },
    twitter: { card: "summary_large_image", title: `${project.name} — ${profile.name}`, description },
  };
}

/**
 * The header and footer are the same for every project, so they form the shared
 * shell. Everything that depends on the slug sits behind Suspense, which keeps
 * navigation between projects instant under partial prefetching.
 */
export default function ProjectPage({ params }: PageProps<"/projects/[slug]">) {
  return (
    <>
      <Header />
      <main id="main" className="min-h-dvh">
        <Suspense fallback={null}>
          <ProjectBody params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}

async function ProjectBody({ params }: Pick<PageProps<"/projects/[slug]">, "params">) {
  const { slug } = await params;
  const at = projects.findIndex((p) => p.slug === slug);
  if (at === -1) notFound();

  const project = projects[at];
  const group = projectGroups.find((g) => g.kind === project.kind)!;
  const prev = projects[(at - 1 + projects.length) % projects.length];
  const next = projects[(at + 1) % projects.length];
  const { gallery, output } = project;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    name: project.name,
    headline: project.tagline,
    description: project.owned,
    url: `${siteUrl}${projectHref(project)}`,
    author: { "@type": "Person", name: profile.name, url: siteUrl },
    keywords: project.stack.join(", "),
    ...(gallery ? { image: gallery.shots.map((s) => `${siteUrl}${s.src}`) } : {}),
  };

  return (
    <>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
        />
        <article aria-labelledby="project-title">
          <header className="container-page pb-10 pt-8 sm:pb-12 sm:pt-14">
            <nav aria-label="Breadcrumb">
              <ol className="t-small flex flex-wrap items-center gap-2 text-muted">
                <li>
                  <Link href="/#projects" className="py-1 text-fg2 transition-colors hover:text-fg">
                    Projects
                  </Link>
                </li>
                <li aria-hidden className="text-line-strong">/</li>
                <li>{group.title}</li>
              </ol>
            </nav>

            <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-2">
              {project.context ? <p className="t-meta text-muted">{project.context}</p> : null}
              <StatusPill>{project.status}</StatusPill>
              {project.npm ? (
                <Suspense fallback={null}>
                  <NpmLive pkg={project.npm} />
                </Suspense>
              ) : null}
            </div>
            <h1 id="project-title" className="t-display mt-5 max-w-[18ch]">
              {project.name}
            </h1>
            <p className="t-lede mt-6 max-w-[40rem] font-medium text-fg">{project.owned}</p>
            <p className="t-lede mt-3 max-w-[40rem] text-fg2">{project.tagline}</p>
          </header>

          {gallery ? (
            <figure className="container-page">
              <div className={gallery.kind === "wide" ? "max-w-4xl" : ""}>
                <Gallery
                  shots={gallery.shots}
                  layout={gallery.kind === "phone" ? "strip" : "stack"}
                  label={`${project.name} screenshots`}
                  priority
                />
              </div>
              <figcaption className="t-small mt-3 text-muted">
                {gallery.caption.replace(/[.]$/, "")}. Select an image to enlarge it.
              </figcaption>
            </figure>
          ) : null}

          {/* The screening facts in one card: status, numbers, stack, links. */}
          <div className="container-page mt-10 sm:mt-12">
            <dl className="grid gap-x-10 gap-y-6 rounded-2xl border border-line bg-surface p-6 sm:grid-cols-2 sm:p-8 lg:grid-cols-12">
              {project.context ? (
                <div className="lg:col-span-7">
                  <dt className="t-label text-muted">Where and when</dt>
                  <dd className="mt-2 text-fg">{project.context}</dd>
                </div>
              ) : null}
              <div className={project.context ? "lg:col-span-5" : "sm:col-span-2 lg:col-span-12"}>
                <dt className="t-label text-muted">Status</dt>
                <dd className="mt-2 text-fg">{project.status}</dd>
              </div>
              {project.facts ? (
                <div className="lg:col-span-7">
                  <dt className="t-label text-muted">At a glance</dt>
                  <dd className="mt-3">
                    <Facts facts={project.facts} />
                  </dd>
                </div>
              ) : null}
              {project.quality ? (
                <div className="lg:col-span-5">
                  <dt className="t-label text-muted">Quality</dt>
                  <dd className="t-meta mt-2 text-fg2">{project.quality}</dd>
                </div>
              ) : null}
              <div className="sm:col-span-2 lg:col-span-12">
                <dt className="t-label text-muted">Built with</dt>
                <dd className="mt-3">
                  <ul className="flex flex-wrap gap-1.5">
                    {project.stack.map((s) => (
                      <li key={s}>
                        <Tag>{s}</Tag>
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
              <div className="sm:col-span-2 lg:col-span-12">
                <dt className="sr-only">Links</dt>
                <dd>
                  <ProjectLinks links={project.links} />
                </dd>
              </div>
            </dl>
          </div>

          <div className="container-page section-y grid gap-14 lg:grid-cols-12 lg:gap-12">
            <div className="min-w-0 space-y-14 lg:col-span-8">
              <section aria-labelledby="problem">
                <h2 id="problem" className="t-h3">
                  The problem
                </h2>
                <p className="mt-4 max-w-[42rem] text-[1.0625rem] leading-[1.7] text-fg2">{project.problem}</p>
              </section>

              <section aria-labelledby="built">
                <h2 id="built" className="t-h3">
                  What I built
                </h2>
                <ul className="mt-5 max-w-[42rem] space-y-3">
                  {project.built.map((b) => (
                    <li key={b} className="li-rule text-fg2">
                      {b}
                    </li>
                  ))}
                </ul>
              </section>

              {project.architecture ? (
                <section aria-labelledby="how">
                  <h2 id="how" className="t-h3">
                    How it works
                  </h2>
                  <div className="mt-6 rounded-xl border border-line bg-subtle p-5 sm:p-6">
                    <ArchitectureDiagram data={project.architecture} />
                  </div>
                </section>
              ) : null}

              <section aria-labelledby="decisions">
                <h2 id="decisions" className="t-h3">
                  What I decided, and why
                </h2>
                <ol className="mt-5 max-w-[42rem]">
                  {project.decisions.map((d, i) => (
                    <li key={d} className="flex gap-5 border-t border-line py-5 last:border-b">
                      <span className="t-meta pt-0.5 text-accent">{String(i + 1).padStart(2, "0")}</span>
                      <p className="text-fg2">{d}</p>
                    </li>
                  ))}
                </ol>
              </section>

              {output ? (
                <section aria-labelledby="output">
                  <h2 id="output" className="t-h3">
                    What it prints
                  </h2>
                  <div className="mt-5 max-w-xl">
                    <Terminal output={output} />
                  </div>
                </section>
              ) : null}
            </div>

            <aside aria-label="Other projects" className="lg:col-span-4">
              <div className="lg:sticky lg:top-28">
                {projectGroups.map((g) => {
                  const others = projects.filter((p) => p.kind === g.kind && p.slug !== project.slug);
                  if (!others.length) return null;
                  return (
                    <div key={g.kind} className="mb-8">
                      <h2 className="t-label text-muted">{g.title}</h2>
                      <ul className="mt-3 border-t border-line">
                        {others.map((p) => (
                          <li key={p.slug} className="border-b border-line">
                            <Link href={projectHref(p)} className="group block py-3">
                              <span className="block font-medium text-fg transition-colors group-hover:text-accent">{p.name}</span>
                              <span className="t-small block text-muted">{p.tagline}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </aside>
          </div>
        </article>

        <nav aria-label="More projects" className="border-t border-line">
          <div className="container-page grid sm:grid-cols-2">
            <Link href={projectHref(prev)} className="group flex flex-col gap-1.5 py-8 sm:border-r sm:border-line sm:pr-8">
              <span className="t-label flex items-center gap-2 text-muted">
                <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5" aria-hidden /> Previous
              </span>
              <span className="t-h3 transition-colors group-hover:text-accent">{prev.name}</span>
            </Link>
            <Link
              href={projectHref(next)}
              className="group flex flex-col gap-1.5 border-t border-line py-8 sm:items-end sm:border-t-0 sm:pl-8 sm:text-right"
            >
              <span className="t-label flex items-center gap-2 text-muted">
                Next <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
              <span className="t-h3 transition-colors group-hover:text-accent">{next.name}</span>
            </Link>
          </div>
        </nav>
    </>
  );
}
