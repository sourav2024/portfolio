import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { profile } from "@/content/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What this site and my personal publishing tool collect: nothing about you.",
  alternates: { canonical: "/privacy" },
};

const sections = [
  {
    title: "This website",
    body: [
      "This site has no analytics, no advertising and no tracking cookies. It does not ask you to sign in and has no forms.",
      "Your light or dark theme choice is saved in your own browser and is never sent anywhere.",
      "The company that hosts the site keeps standard server logs, such as IP address and time of request, to run and protect the service. I do not use them to identify visitors.",
    ],
  },
  {
    title: "Growth Engine",
    body: [
      "Growth Engine is a private tool I wrote to publish my own videos and posts to my own accounts on YouTube, Instagram and LinkedIn. I am its only user.",
      "It uses the YouTube API Services to upload videos to my channel and to read my channel's public subscriber count. It does not access, store or share data from any other person's Google, YouTube, Meta or LinkedIn account.",
      "Because it uses YouTube API Services, the YouTube Terms of Service and the Google Privacy Policy apply to that use.",
    ],
  },
  {
    title: "My apps and packages",
    body: [
      "Each app and package I publish states what it does with data in its own listing or README. Where one says it works offline or collects nothing, that is how it is built.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <>
      <Header />
      <main id="main" className="container-page max-w-3xl py-24">
        <p className="t-label text-accent">Privacy</p>
        <h1 className="t-display mt-5">Nothing about you is collected.</h1>
        <p className="t-lede mt-5 text-fg2">Last updated 26 December 2026.</p>
        {sections.map((s) => (
          <section key={s.title} className="mt-12">
            <h2 className="t-h2">{s.title}</h2>
            {s.body.map((p) => (
              <p key={p} className="t-body mt-4 text-fg2">
                {p}
              </p>
            ))}
          </section>
        ))}
        <section className="mt-12">
          <h2 className="t-h2">Links and contact</h2>
          <p className="t-body mt-4 text-fg2">
            <a className="underline" href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>
            {" · "}
            <a className="underline" href="https://policies.google.com/privacy">Google Privacy Policy</a>
          </p>
          <p className="t-body mt-4 text-fg2">
            Questions: <a className="underline" href={`mailto:${profile.email}`}>{profile.email}</a>
          </p>
        </section>
      </main>
      <Footer />
    </>
  );
}
