

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const env = {
  GEMINI_API_KEY: requireEnv("GEMINI_API_KEY"),
  NEXT_SUPABASE_URL: requireEnv("NEXT_SUPABASE_URL"),
  NEXT_SUPABASE_SECRET_KEY: requireEnv("NEXT_SUPABASE_SECRET_KEY"),
  GROQ_API_KEY: requireEnv("GROQ_API_KEY"),
} as const;

