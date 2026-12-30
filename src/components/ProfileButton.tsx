"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { LuUser } from "react-icons/lu";
import { browserClient } from "@/utils/supabase-browser";
import { FOCUS_RING } from "@/components/ui";

// Works whether browserClient is exported as a client or as a function that creates one
export const getSupabase = (): SupabaseClient => {
  const client = browserClient as unknown as SupabaseClient | (() => SupabaseClient);
  return typeof client === "function" ? client() : client;
};

// undefined = still loading, null = signed out
export function useAuthUser() {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    const supabase = getSupabase();
    let active = true;

    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (active) setUser(data.user);
      })
      .catch(() => {
        if (active) setUser(null);
      });

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "INITIAL_SESSION") setUser(session?.user ?? null);
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return user;
}

export function getDisplayName(user: User): string {
  const meta = user.user_metadata;
  return (
    meta.full_name || meta.name || meta.user_name || meta.preferred_username ||
    user.email?.split("@")[0] || "Account"
  );
}

export function Avatar({
  user,
  className = "h-8 w-8 text-xs",
}: {
  user: User | null | undefined;
  className?: string;
}) {
  const src: string | undefined =
    user?.user_metadata.avatar_url || user?.user_metadata.picture;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const initials = user
    ? getDisplayName(user)
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0].toUpperCase())
        .join("")
    : "";

  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--fill)] font-semibold text-[var(--label-2)] ${className}`}
    >
      {src && src !== failedSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src)}
          className="h-full w-full object-cover"
        />
      ) : (
        initials || <LuUser aria-hidden="true" className="h-1/2 w-1/2" />
      )}
    </span>
  );
}

export function ProfileButton() {
  const user = useAuthUser();
  return (
    <Link
      href="/dashboard"
      aria-label="Open your profile"
      title={user ? getDisplayName(user) : "Profile"}
      className={`shrink-0 rounded-full border border-[var(--sep)] transition duration-300 hover:scale-105 active:scale-95 ${FOCUS_RING}`}
    >
      <Avatar user={user} />
    </Link>
  );
}