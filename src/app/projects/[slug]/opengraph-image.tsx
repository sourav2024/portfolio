import { notFound } from "next/navigation";
import { ImageResponse } from "next/og";
import { profile, projectGroups, projects } from "@/content/site";

export const alt = `Project case study — ${profile.name}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

export default async function OpengraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const project = projects.find((p) => p.slug === slug);
  if (!project) notFound();
  const group = projectGroups.find((g) => g.kind === project.kind)!;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: "#0e0f11",
          color: "#ecebe6",
        }}
      >
        <div style={{ display: "flex", fontSize: 26, color: "#7cc4ac", letterSpacing: 4 }}>
          {`CASE STUDY · ${group.title.toUpperCase()}`}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontSize: 96, lineHeight: 1, letterSpacing: -2 }}>{project.name}</div>
          <div style={{ fontSize: 36, color: "#a4a7ad", lineHeight: 1.3, maxWidth: 1000 }}>{project.tagline}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24, color: "#7d8086" }}>
          <span>{profile.name}</span>
          <span>{project.stack.slice(0, 4).join("  ·  ")}</span>
        </div>
      </div>
    ),
    size,
  );
}
