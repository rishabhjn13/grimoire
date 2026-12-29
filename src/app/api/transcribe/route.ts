import { NextRequest, NextResponse } from "next/server";
import { groq } from "@/utils/model.config";

export async function POST(req: NextRequest) {
    try {
        const formData = await req.formData();
        const audio = formData.get("audio") as File | null;

        if (!audio || audio.size === 0) {
            return NextResponse.json(
                { error: "No audio file received" },
                { status: 400 }
            );
        }

        const transcription = await groq.audio.transcriptions.create({
            file: audio,
            model: "whisper-large-v3-turbo",
            response_format: "json",
        });

        const text = transcription.text?.trim() ?? "";

        return NextResponse.json({ text });
    } catch (error) {
        console.error("Transcription error:", error);
        return NextResponse.json(
            {
                error:
                    error instanceof Error
                        ? error.message
                        : "Failed to transcribe audio",
            },
            { status: 500 }
        );
    }
}
