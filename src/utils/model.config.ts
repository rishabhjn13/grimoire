import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import { createBrowserClient } from "@supabase/ssr";
import Groq from "groq-sdk";
import { env } from "./env.config";

export const gemini = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

export const supabaseClient = createClient(
  env.NEXT_SUPABASE_URL,
  env.NEXT_SUPABASE_SECRET_KEY
);
export const groq = new Groq({ apiKey: env.GROQ_API_KEY });
