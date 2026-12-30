"use client";

import { MouseEvent, useState } from "react";
import Link from "next/link";
import type { IconType } from "react-icons";
import { FaDiscord, FaGithub } from "react-icons/fa6";
import { FcGoogle } from "react-icons/fc";
import {
  LuArrowRight,
  LuAudioLines,
  LuFileStack,
  LuHistory,
  LuQuote,
  LuSearch,
  LuShieldCheck,
} from "react-icons/lu";
import { FOCUS_RING, ThemeToggle, useTheme } from "@/components/ui";
import "./apple-theme.css";
import { ProfileButton, useAuthUser } from "@/components/ProfileButton";

const REPO_URL = "https://github.com/rishabhjn13/grimoire";

const NAV = [
  { id: "features", label: "Features" },
  { id: "how-it-works", label: "How it works" },
  { id: "privacy", label: "Privacy" },
];

const FEATURES: { Icon: IconType; color: string; title: string; text: string }[] = [
  {
    Icon: LuFileStack,
    color: "text-[#ff9f0a]",
    title: "Bring any document",
    text: "Drop in PDF, DOCX, TXT or Markdown. Grimoire splits files intelligently, catches duplicates and suggests questions to start with.",
  },
  {
    Icon: LuSearch,
    color: "text-[#0a84ff]",
    title: "Search that understands",
    text: "Meaning-based and keyword search are combined, so answers are drawn from the right passages in your own files.",
  },
  {
    Icon: LuQuote,
    color: "text-[#bf5af2]",
    title: "Citations you can check",
    text: "Tap a page citation to see the source passage and its match score, or open the document in a side preview.",
  },
  {
    Icon: LuAudioLines,
    color: "text-[#ff453a]",
    title: "Ask out loud",
    text: "Speak your question and listen to the answer. Choose from six voices, set the speed and turn auto-speak on or off.",
  },
  {
    Icon: LuShieldCheck,
    color: "text-[#30b14f]",
    title: "Yours alone",
    text: "Your documents, files and chats are tied to your account and kept separate from every other user's.",
  },
  {
    Icon: LuHistory,
    color: "text-[#5e5ce6]",
    title: "Pick up where you left off",
    text: "Chats are saved automatically. Search one file or all of them, and export a transcript with its sources.",
  },
];

const STEPS = [
  { title: "Upload", text: "Drop in PDFs, DOCX, TXT or Markdown files." },
  { title: "Ask", text: "Type or speak a question about one file or your whole library." },
  { title: "Verify", text: "Read the answer as it arrives and check every page it cites." },
];

const SOURCES: Record<number, { score: string; text: string }> = {
  4: {
    score: "91.4%",
    text: "Either party may end this agreement by giving thirty (30) days' written notice to the other.",
  },
  7: {
    score: "84.2%",
    text: "The security deposit is returned within fourteen days of handover, less any documented damage.",
  },
};

const PRIMARY = `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[var(--accent)] font-semibold text-white transition duration-300 hover:scale-[1.03] hover:bg-[var(--accent-hover)] active:scale-[0.97] ${FOCUS_RING}`;
const SECONDARY = `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[var(--fill)] font-semibold text-[var(--link)] transition duration-300 hover:scale-[1.03] hover:bg-[var(--fill-hover)] active:scale-[0.97] ${FOCUS_RING}`;
const TEXT_LINK = `rounded-md text-[var(--label-2)] transition duration-300 hover:text-[var(--label)] ${FOCUS_RING}`;
const CARD = "rounded-3xl border border-[var(--sep)] bg-[var(--surface)] transition duration-300";
const HEADING = "text-center text-[32px] font-bold leading-tight tracking-tight sm:text-[44px]";

function scrollToSection(e: MouseEvent, id: string) {
  e.preventDefault();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(id)?.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  window.history.replaceState(null, "", `#${id}`);
}

function DemoCard() {
  const [page, setPage] = useState(4);

  const citation = (n: number) => (
    <button
      type="button"
      onClick={() => setPage(n)}
      aria-pressed={page === n}
      className={`mx-0.5 rounded-full px-2 align-baseline text-xs font-semibold leading-5 transition duration-300 ${FOCUS_RING} ${page === n ? "bg-[var(--accent)] text-white" : "bg-[var(--tint)] text-[var(--link)]"
        }`}
    >
      Page {n}
    </button>
  );

  return (
    <figure className="mx-auto mt-14 w-full max-w-2xl rounded-3xl border border-[var(--sep)] bg-[var(--raised)] p-4 text-left shadow-[var(--shadow)] sm:p-6">
      <figcaption className="mb-4 flex items-center justify-between gap-3 text-xs text-[var(--label-3)]">
        <span className="truncate">Example · rental-agreement.pdf</span>
        <span aria-hidden="true" className="flex h-4 items-center gap-[3px]">
          {[6, 12, 16, 9, 14, 7].map((height, i) => (
            <span
              key={i}
              style={{ height, animationDelay: `${i * 150}ms` }}
              className="w-[3px] rounded-full bg-[var(--accent)] motion-safe:animate-pulse"
            />
          ))}
        </span>
      </figcaption>

      <p className="ml-auto w-fit max-w-[85%] rounded-[20px] rounded-br-md bg-[var(--accent)] px-4 py-2.5 text-[15px] text-white">
        How do I end the lease, and when is my deposit back?
      </p>
      <p className="mt-4 text-[15px] leading-7 sm:text-base">
        Give 30 days&apos; written notice {citation(4)}. Your deposit is returned within 14 days of
        handover, minus any documented damage {citation(7)}.
      </p>

      <div aria-live="polite" className="mt-4 rounded-2xl bg-[var(--surface)] p-4">
        <div className="flex justify-between gap-3 text-xs">
          <span className="font-semibold">Source · Page {page}</span>
          <span className="tabular-nums text-[var(--label-2)]">{SOURCES[page].score} match</span>
        </div>
        <p className="mt-2 text-[13px] leading-relaxed text-[var(--label-2)]">{SOURCES[page].text}</p>
      </div>
    </figure>
  );
}

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const user = useAuthUser();
  const isSignedIn = Boolean(user);

  return (
    <div
      data-theme={theme}
      className="min-h-screen bg-[var(--bg)] text-[var(--label)] transition-colors duration-300"
    >
      <header className="sticky top-0 z-20 border-b border-[var(--sep)] bg-[var(--bar)] backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4">
          <Link href="/" className={`rounded-md text-lg font-bold tracking-tight ${FOCUS_RING}`}>
            Grimoire
          </Link>
          <nav aria-label="Page sections" className="hidden gap-7 text-[13px] md:flex">
            {NAV.map(({ id, label }) => (
              <a key={id} href={`#${id}`} onClick={(e) => scrollToSection(e, id)} className={TEXT_LINK}>
                {label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
            {isSignedIn ? (
              <>
                <Link href="/chat" className={`${PRIMARY} px-3.5 py-1.5 text-[13px]`}>
                  Open App
                </Link>
                <ProfileButton />
              </>
            ) : (
              <>
                <Link href="/auth" className={`${TEXT_LINK} whitespace-nowrap text-[13px]`}>
                  Sign in
                </Link>
                <Link href="/auth" className={`${PRIMARY} px-3.5 py-1.5 text-[13px]`}>
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4">
        <section className="pt-20 text-center sm:pt-28">
          <h1 className="mx-auto max-w-3xl text-[44px] font-bold leading-[1.05] tracking-tight sm:text-[68px]">
            Talk to your documents.{" "}
            <span className="text-[var(--link)]">Every answer cited.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-[var(--label-2)] sm:text-xl">
            Upload your files, ask in plain words or by voice, and see exactly which page each
            answer came from.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href={isSignedIn ? "/chat" : "/auth"} className={`${PRIMARY} px-7 py-3 text-[17px]`}>
              Launch Grimoire <LuArrowRight aria-hidden="true" />
            </Link>
            <a
              href="#how-it-works"
              onClick={(e) => scrollToSection(e, "how-it-works")}
              className={`${SECONDARY} px-7 py-3 text-[17px]`}
            >
              See how it works
            </a>
          </div>
          <DemoCard />
        </section>

        <section id="features" aria-labelledby="features-title" className="scroll-mt-14 pt-28">
          <h2 id="features-title" className={HEADING}>Everything, in one book.</h2>
          <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ Icon, color, title, text }) => (
              <li key={title} className={`${CARD} p-6 hover:scale-[1.02]`}>
                <Icon aria-hidden="true" className={`h-8 w-8 ${color}`} />
                <h3 className="mt-5 text-lg font-semibold tracking-tight">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--label-2)]">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="how-it-works" aria-labelledby="how-title" className="scroll-mt-14 pt-28">
          <h2 id="how-title" className={HEADING}>Three steps to an answer.</h2>
          <ol className="mt-12 grid gap-4 md:grid-cols-3">
            {STEPS.map(({ title, text }, i) => (
              <li key={title} className={`${CARD} p-6`}>
                <span className="text-4xl font-bold tabular-nums text-[var(--label-3)]">0{i + 1}</span>
                <h3 className="mt-4 text-xl font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--label-2)]">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="privacy" aria-labelledby="privacy-title" className="scroll-mt-14 pt-28">
          <div className={`${CARD} px-6 py-14 text-center`}>
            <LuShieldCheck aria-hidden="true" className="mx-auto h-11 w-11 text-[var(--green)]" />
            <h2 id="privacy-title" className={`${HEADING} mt-5`}>Your library stays yours.</h2>
            <p className="mx-auto mt-4 max-w-xl text-[17px] leading-relaxed text-[var(--label-2)]">
              Every document and chat is isolated to your account with Supabase Row Level
              Security. Sign in with a provider you already use.
            </p>
            <ul className="mt-7 flex flex-wrap justify-center gap-3 text-sm font-semibold">
              {[
                { name: "Google", Icon: FcGoogle, color: "" },
                { name: "GitHub", Icon: FaGithub, color: "" },
                { name: "Discord", Icon: FaDiscord, color: "text-[#5865f2]" },
              ].map(({ name, Icon, color }) => (
                <li key={name} className="flex items-center gap-2 rounded-full bg-[var(--fill)] px-4 py-2">
                  <Icon aria-hidden="true" className={`h-4 w-4 ${color}`} />
                  {name}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="py-28 text-center">
          <h2 className={HEADING}>Open your Grimoire.</h2>
          <p className="mt-4 text-[17px] text-[var(--label-2)]">Ask, and the pages answer.</p>
          <Link href={isSignedIn ? "/chat" : "/auth"} className={`${PRIMARY} mt-8 px-8 py-3.5 text-[17px]`}>
            {isSignedIn ? "Open Grimoire" : "Start using Grimoire free"}
          </Link>
        </section>
      </main>

      <footer className="border-t border-[var(--sep)]">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 px-4 py-8 text-[13px] sm:flex-row">
          <p className="text-[var(--label-3)]">Grimoire</p>
          <ul className="flex flex-wrap justify-center gap-6">
            {[
              { label: "GitHub", href: REPO_URL },
              { label: "Documentation", href: `${REPO_URL}/blob/master/README.md` },
              { label: "Report an issue", href: "https://forms.gle/hj8TBUpmKemf8Cqz7" },
            ].map(({ label, href }) => (
              <li key={label}>
                <a href={href} target="_blank" rel="noopener noreferrer" className={TEXT_LINK}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </footer>
    </div>
  );
}