import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "./env.config";

export async function createServerSupabaseClient() {
  const cookieStore = await cookies();

  return createServerClient(
    env.NEXT_SUPABASE_URL,
    env.NEXT_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cookiesToSet) => {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Ignored when called from a Server Component where cookies are read-only
          }
        },
      },
    }
  );
}