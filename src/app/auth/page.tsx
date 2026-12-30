"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { IconType } from "react-icons";
import { FaDiscord, FaGithub } from "react-icons/fa6";
import { FcGoogle } from "react-icons/fc";
import { FOCUS_RING, Spinner, ThemeToggle, useTheme } from "@/components/ui";
import { browserClient } from "@/utils/supabase-browser";
import "../apple-theme.css";

type Provider = "google" | "github" | "discord";

// STUB: delete this function and import the real one instead:
// import { signInWithProvider } from "@/lib/supabase/client";
// The real helper must throw if Supabase returns an error.
async function signInWithProvider(provider: Provider): Promise<void> {
    const { error } = await browserClient.auth.signInWithOAuth({
        provider, // "google" | "github" | "discord"
        options: {
            redirectTo: `${window.location.origin}/auth/callback?next=/chat`,
        },
    });
    if (error) {
        throw error;
    }
}


const PROVIDERS: { id: Provider; name: string; Icon: IconType; color: string }[] = [
    { id: "google", name: "Google", Icon: FcGoogle, color: "" },
    { id: "github", name: "GitHub", Icon: FaGithub, color: "text-[var(--label)]" },
    { id: "discord", name: "Discord", Icon: FaDiscord, color: "text-[#5865f2]" },
];

const AUTH_FAILED = "We couldn't sign you in. Please try again.";

function SignInCard() {
    const searchParams = useSearchParams();
    const [pending, setPending] = useState<Provider | null>(null);
    const [error, setError] = useState<string | null>(
        searchParams.get("error") === "auth_failed" ? AUTH_FAILED : null
    );

    // Clears the spinner if the user comes back from the provider with the Back button
    useEffect(() => {
        const reset = (e: PageTransitionEvent) => {
            if (e.persisted) setPending(null);
        };
        window.addEventListener("pageshow", reset);
        return () => window.removeEventListener("pageshow", reset);
    }, []);

    const handleSignIn = async (provider: Provider) => {
        setPending(provider);
        setError(null);
        try {
            await signInWithProvider(provider);
            // On success the browser is redirecting, so keep the spinner
        } catch (err) {
            setError(err instanceof Error ? err.message : AUTH_FAILED);
            setPending(null);
        }
    };

    return (
        <section
            aria-labelledby="login-title"
            className="w-full max-w-sm rounded-3xl border border-[var(--sep)] bg-[var(--surface)] px-6 py-10 text-center shadow-[var(--shadow)] transition-colors duration-300 sm:px-8"
        >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.svg" alt="" width={72} height={72} className="mx-auto" />
            <h1 id="login-title" className="mt-4 text-[32px] font-bold leading-tight tracking-tight">
                Grimoire
            </h1>
            <p className="mt-1 text-[17px] text-[var(--label-2)]">Ask your documents anything.</p>

            {error && (
                <p
                    role="alert"
                    className="mt-6 rounded-xl bg-[var(--red-tint)] px-3 py-2 text-sm text-[var(--red)]"
                >
                    {error}
                </p>
            )}

            <div className="mt-8 flex flex-col gap-3">
                {PROVIDERS.map(({ id, name, Icon, color }) => (
                    <button
                        key={id}
                        type="button"
                        onClick={() => void handleSignIn(id)}
                        disabled={pending !== null}
                        aria-busy={pending === id}
                        aria-label={`Continue with ${name}`}
                        className={`flex h-12 w-full items-center justify-center gap-3 rounded-full border border-[var(--sep)] bg-[var(--raised)] text-[15px] font-semibold transition duration-300 enabled:hover:scale-[1.02] enabled:active:scale-[0.98] disabled:cursor-wait ${FOCUS_RING} ${pending && pending !== id ? "opacity-40" : ""
                            }`}
                    >
                        {pending === id ? (
                            <Spinner />
                        ) : (
                            <Icon aria-hidden="true" className={`h-5 w-5 ${color}`} />
                        )}
                        {pending === id ? "Redirecting..." : `Continue with ${name}`}
                    </button>
                ))}
            </div>

            <p className="mt-8 text-xs text-[var(--label-3)]">
                New here? Signing in creates your account automatically.
            </p>
        </section>
    );
}

export default function LoginPage() {
    const { theme, toggleTheme } = useTheme();

    return (
        <main
            data-theme={theme}
            className="relative flex min-h-screen items-center justify-center bg-[var(--bg)] px-4 py-20 text-[var(--label)] transition-colors duration-300 supports-[height:100dvh]:min-h-[100dvh]"
        >
            <div className="absolute right-4 top-4">
                <ThemeToggle theme={theme} onToggle={toggleTheme} />
            </div>
            {/* useSearchParams needs a Suspense boundary */}
            <Suspense fallback={<Spinner />}>
                <SignInCard />
            </Suspense>
        </main>
    );
}