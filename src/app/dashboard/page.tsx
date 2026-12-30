"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { IconType } from "react-icons";
import { FaDiscord, FaGithub } from "react-icons/fa6";
import { FcGoogle } from "react-icons/fc";
import {
  LuAudioLines,
  LuCalendarDays,
  LuChevronLeft,
  LuGauge,
  LuLogOut,
  LuMail,
  LuPlay,
  LuShieldCheck,
  LuSquare,
  LuUser,
  LuVolume2,
} from "react-icons/lu";
import {
  DEFAULT_VOICE_SETTINGS,
  VoiceSettings,
  getVoiceSettings,
  saveVoiceSettings,
  speakText,
  stopSpeaking,
} from "@/lib/voice";
import { Avatar, getDisplayName, getSupabase, useAuthUser } from "@/components/ProfileButton";
import { FOCUS_RING, Spinner, ThemeToggle, useTheme } from "@/components/ui";
import "../apple-theme.css";

const AUTH_PATH = "/";

const PROVIDERS: Record<string, { name: string; Icon: IconType; color: string }> = {
  google: { name: "Google", Icon: FcGoogle, color: "" },
  github: { name: "GitHub", Icon: FaGithub, color: "text-[var(--label)]" },
  discord: { name: "Discord", Icon: FaDiscord, color: "text-[#5865f2]" },
};

function Row({
  Icon,
  color,
  label,
  children,
}: {
  Icon: IconType;
  color: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
      <Icon aria-hidden="true" className={`h-5 w-5 shrink-0 ${color}`} />
      <dt className="shrink-0 text-sm text-[var(--label-2)]">{label}</dt>
      <dd className="ml-auto min-w-0 break-words text-right text-sm font-medium">{children}</dd>
    </div>
  );
}
const VOICES = ["autumn", "diana", "hannah", "austin", "daniel", "troy"] as const;

function VoiceSettingsCard() {
  // Only rendered in the browser (after the user loads), so saved settings can be read directly
  const [settings, setSettings] = useState<VoiceSettings>(
    () => getVoiceSettings() ?? DEFAULT_VOICE_SETTINGS
  );
  const [isTesting, setIsTesting] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [testFailed, setTestFailed] = useState(false);

  useEffect(() => () => stopSpeaking(), []);

  const update = (changes: Partial<VoiceSettings>) => {
    const next = { ...settings, ...changes };
    setSettings(next);
    saveVoiceSettings(next);
    // A running preview would still use the old settings
    if (isTesting) {
      stopSpeaking();
      setIsTesting(false);
    }
  };

  const toggleTest = () => {
    if (isTesting) {
      stopSpeaking();
      setIsTesting(false);
      return;
    }
    // Show the stop state right away, while the audio is still being fetched
    setIsTesting(true);
    setIsLoadingAudio(true);
    setTestFailed(false);
    let started = false;
    void speakText("Hi, this is your selected Grimoire voice.", {
      onStart: () => {
        started = true;
        setIsLoadingAudio(false);
      },
      onEnd: () => {
        setIsTesting(false);
        // Ending without ever playing means the request or playback failed
        if (!started) setTestFailed(true);
      },
    });
  };

  return (
    <section
      aria-labelledby="voice-title"
      className="divide-y divide-[var(--sep)] rounded-3xl border border-[var(--sep)] bg-[var(--surface)] transition-colors duration-300"
    >
      <h2 id="voice-title" className="px-4 py-3.5 text-[15px] font-semibold">
        Voice Settings
      </h2>

      <div className="flex items-center gap-3 px-4 py-3.5">
        <LuVolume2 aria-hidden="true" className="h-5 w-5 shrink-0 text-[#0a84ff]" />
        <div className="min-w-0 flex-1">
          <p id="auto-speak-label" className="text-sm font-medium">Auto-speak replies</p>
          <p className="text-xs text-[var(--label-2)]">Read answers aloud after voice input</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.autoSpeak}
          aria-labelledby="auto-speak-label"
          onClick={() => update({ autoSpeak: !settings.autoSpeak })}
          className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-300 ${FOCUS_RING} ${
            settings.autoSpeak ? "bg-[#34c759]" : "bg-[var(--fill-hover)]"
          }`}
        >
          <span
            className={`absolute left-[2px] top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-md transition-transform duration-300 ${
              settings.autoSpeak ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </button>
      </div>

      <div className="flex items-center gap-3 px-4 py-3.5">
        <LuAudioLines aria-hidden="true" className="h-5 w-5 shrink-0 text-[#bf5af2]" />
        <label htmlFor="voice" className="flex-1 text-sm font-medium">Voice</label>
        <select
          id="voice"
          value={settings.voice}
          onChange={(e) => update({ voice: e.target.value as VoiceSettings["voice"] })}
          className={`w-36 rounded-xl border border-[var(--sep)] bg-[var(--raised)] px-3 py-2 text-sm text-[var(--label)] ${FOCUS_RING}`}
        >
          {VOICES.map((voice) => (
            <option key={voice} value={voice}>
              {voice[0].toUpperCase() + voice.slice(1)}
            </option>
          ))}
        </select>
      </div>

      <div className="px-4 py-3.5">
        <div className="flex items-center gap-3">
          <LuGauge aria-hidden="true" className="h-5 w-5 shrink-0 text-[#ff9f0a]" />
          <label htmlFor="speed" className="flex-1 text-sm font-medium">Playback speed</label>
          <span className="text-sm tabular-nums text-[var(--label-2)]">
            {settings.speed.toFixed(1)}x
          </span>
        </div>
        <input
          id="speed"
          type="range"
          min={0.8}
          max={1.5}
          step={0.1}
          value={settings.speed}
          onChange={(e) => update({ speed: Number(e.target.value) })}
          className={`mt-3 w-full rounded-full accent-[var(--accent)] ${FOCUS_RING}`}
        />
      </div>

      <div className="p-4">
        <button
          type="button"
          onClick={toggleTest}
          className={`flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--fill)] text-sm font-semibold text-[var(--link)] transition duration-300 hover:bg-[var(--fill-hover)] active:scale-[0.98] ${FOCUS_RING}`}
        >
          {isTesting && isLoadingAudio ? (
            <Spinner />
          ) : isTesting ? (
            <LuSquare aria-hidden="true" className="h-4 w-4 fill-current" />
          ) : (
            <LuPlay aria-hidden="true" className="h-4 w-4 fill-current" />
          )}
          {isTesting ? "Stop preview" : "Test voice"}
        </button>
        {testFailed && (
          <p role="alert" className="mt-2 text-center text-xs text-[var(--red)]">
            Couldn&apos;t play the preview. Please try again.
          </p>
        )}
      </div>
    </section>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const user = useAuthUser();
  const { theme, toggleTheme } = useTheme();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user === null) router.replace(AUTH_PATH);
  }, [user, router]);

  const handleSignOut = async () => {
    setIsSigningOut(true);
    setError(null);
    try {
      const { error } = await getSupabase().auth.signOut();
      if (error) throw error;
      router.replace(AUTH_PATH);
    } catch {
      setError("Couldn't sign you out. Please try again.");
      setIsSigningOut(false);
    }
  };

  const providers: string[] = user
    ? user.app_metadata.providers ?? [user.app_metadata.provider ?? ""]
    : [];

  return (
    <main
      data-theme={theme}
      className="min-h-screen bg-[var(--bg)] px-4 pb-12 text-[var(--label)] transition-colors duration-300 supports-[height:100dvh]:min-h-[100dvh]"
    >
      <header className="mx-auto flex h-16 w-full max-w-xl items-center justify-between">
        <Link
          href="/"
          className={`flex items-center gap-0.5 rounded-full py-1.5 pr-3 text-[15px] font-medium text-[var(--link)] transition active:scale-95 ${FOCUS_RING}`}
        >
          <LuChevronLeft aria-hidden="true" className="h-5 w-5" />
          Chat
        </Link>
        <ThemeToggle theme={theme} onToggle={toggleTheme} />
      </header>

      {!user ? (
        <div role="status" className="flex justify-center pt-32 text-[var(--label-2)]">
          <Spinner />
          <span className="sr-only">Loading your profile</span>
        </div>
      ) : (
        <div className="mx-auto flex w-full max-w-xl flex-col gap-4 pt-4">
          <section className="flex flex-col items-center rounded-3xl border border-[var(--sep)] bg-[var(--surface)] px-6 py-10 text-center transition-colors duration-300">
            <Avatar user={user} className="h-24 w-24 text-3xl" />
            <h1 className="mt-4 max-w-full break-words text-[28px] font-bold leading-tight tracking-tight">
              {getDisplayName(user)}
            </h1>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {providers.map((id) => {
                const provider = PROVIDERS[id];
                if (!provider) return null;
                return (
                  <span
                    key={id}
                    className="flex items-center gap-1.5 rounded-full bg-[var(--fill)] px-3 py-1 text-xs font-semibold"
                  >
                    <provider.Icon aria-hidden="true" className={`h-3.5 w-3.5 ${provider.color}`} />
                    {provider.name}
                  </span>
                );
              })}
            </div>
          </section>

          <dl className="divide-y divide-[var(--sep)] rounded-3xl border border-[var(--sep)] bg-[var(--surface)] transition-colors duration-300">
            <Row Icon={LuUser} color="text-[#0a84ff]" label="Name">
              {getDisplayName(user)}
            </Row>
            <Row Icon={LuMail} color="text-[#30b14f]" label="Email">
              <span className="break-all">{user.email ?? "Not shared"}</span>
            </Row>
            <Row Icon={LuShieldCheck} color="text-[#bf5af2]" label="Signed in with">
              {providers.map((id) => PROVIDERS[id]?.name ?? id).join(", ")}
            </Row>
            <Row Icon={LuCalendarDays} color="text-[#ff9f0a]" label="Member since">
              {new Date(user.created_at).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </Row>
          </dl>

          <VoiceSettingsCard />

          {error && (
            <p role="alert" className="rounded-xl bg-[var(--red-tint)] px-3 py-2 text-center text-sm text-[var(--red)]">
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={() => void handleSignOut()}
            disabled={isSigningOut}
            aria-busy={isSigningOut}
            className={`flex h-12 w-full items-center justify-center gap-2 rounded-full border border-[var(--sep)] bg-[var(--surface)] text-[15px] font-semibold text-[var(--red)] transition duration-300 enabled:hover:scale-[1.02] enabled:active:scale-[0.98] disabled:cursor-wait ${FOCUS_RING}`}
          >
            {isSigningOut ? <Spinner /> : <LuLogOut aria-hidden="true" className="h-4 w-4" />}
            {isSigningOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      )}
    </main>
  );
}