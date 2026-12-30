import { NextRequest, NextResponse } from "next/server";
import { groq } from "@/utils/model.config";

const ALLOWED_VOICES = [
    "autumn",
    "diana",
    "hannah",
    "austin",
    "daniel",
    "troy",
] as const;

type OrpheusVoice = (typeof ALLOWED_VOICES)[number];

export async function POST(req: NextRequest) {
    try {
        const body = (await req.json().catch(() => ({}))) as {
            text?: string;
            voice?: string;
        };
        const text = body.text?.trim() ?? "";

        if (!text) {
            return NextResponse.json({ error: "Text is required" }, { status: 400 });
        }

        const requestedVoice = body.voice?.toLowerCase() ?? "troy";
        const voice: OrpheusVoice = ALLOWED_VOICES.includes(
            requestedVoice as OrpheusVoice
        )
            ? (requestedVoice as OrpheusVoice)
            : "troy";

        // Orpheus works best on shorter chunks; keep it concise and fast
        const maxLen = 800;
        let trimmed = text.slice(0, maxLen);
        if (text.length > maxLen) {
            const lastPeriod = trimmed.lastIndexOf(".");
            if (lastPeriod > 200) {
                trimmed = trimmed.slice(0, lastPeriod + 1);
            }
        }

        const response = await groq.audio.speech.create({
            model: "canopylabs/orpheus-v1-english",
            voice,
            input: trimmed,
            response_format: "wav",
        });

        const buffer = Buffer.from(await response.arrayBuffer());

        return new NextResponse(buffer, {
            status: 200,
            headers: {
                "Content-Type": "audio/wav",
                "Cache-Control": "no-store",
            },
        });
    } catch (error) {
        console.error("TTS error:", error);
        return NextResponse.json(
            {
                error:
                    error instanceof Error ? error.message : "Failed to generate speech",
            },
            { status: 500 }
        );
    }
}
