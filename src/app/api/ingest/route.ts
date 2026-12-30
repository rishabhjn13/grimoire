import { NextRequest, NextResponse } from "next/server";
import { getDocumentProxy, extractText } from "unpdf";
import { chunkText } from "@/lib/chunk";
import { groq, gemini, supabaseClient } from "@/utils/model.config";
import { createServerSupabaseClient } from "@/utils/supabase-server";

import crypto from "crypto";
import mammoth from "mammoth";

const SUPPORTED_EXTENSIONS = [".pdf", ".txt", ".md", ".docx"];

function getExtension(fileName: string): string {
    const idx = fileName.lastIndexOf(".");
    return idx === -1 ? "" : fileName.slice(idx).toLowerCase();
}

async function extractPages(
    fileName: string,
    arrayBuffer: ArrayBuffer,
    buffer: Buffer
): Promise<string[]> {
    const ext = getExtension(fileName);

    if (ext === ".pdf") {
        const pdfProxy = await getDocumentProxy(new Uint8Array(arrayBuffer));
        const { text: pages } = await extractText(pdfProxy, { mergePages: false });
        return pages;
    }

    if (ext === ".docx") {
        const result = await mammoth.extractRawText({ buffer });
        return [result.value];
    }

    if (ext === ".txt" || ext === ".md") {
        return [buffer.toString("utf-8")];
    }

    throw new Error(`Unsupported file type: ${ext || "unknown"}`);
}

async function generateStarterQuestions(
    fileName: string,
    sampleChunks: string[]
): Promise<string[]> {
    try {
        const sampleText = sampleChunks.join("\n\n---\n\n").slice(0, 3000);
        const completion = await groq.chat.completions.create({
            model: "openai/gpt-oss-20b",
            temperature: 0.4,
            max_tokens: 600,
            messages: [
                {
                    role: "system",
                    content:
                        "Based on the document excerpt, generate exactly 3 short, specific questions a user would naturally ask about this document. Return ONLY a JSON array of 3 strings, with no markdown, backticks, or extra text. Example: [\"Question 1?\", \"Question 2?\", \"Question 3?\"]",
                },
                {
                    role: "user",
                    content: `File: ${fileName}\n\nExcerpt:\n${sampleText}`,
                },
            ],
        });

        const raw = completion.choices[0]?.message?.content?.trim() ?? "";
        if (!raw) return [];

        const cleaned = raw.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
        const parsed = JSON.parse(cleaned);

        if (Array.isArray(parsed)) {
            return parsed
                .filter((q): q is string => typeof q === "string" && q.trim().length > 0)
                .slice(0, 3);
        }
        return [];
    } catch (err) {
        console.warn("Starter question generation skipped:", err);
        return [];
    }
}

export async function POST(req: NextRequest) {
    try {
        // 1. Authenticate user via SSR cookies
        const supabase = await createServerSupabaseClient();
        const {
            data: { user },
            error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const data = await req.formData();

        const file = data.get("document") as File | null;
        if (!file) {
            return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
        }

        const ext = getExtension(file.name);
        if (!SUPPORTED_EXTENSIONS.includes(ext)) {
            return NextResponse.json(
                { error: `Unsupported file type. Allowed: ${SUPPORTED_EXTENSIONS.join(", ")}` },
                { status: 400 }
            );
        }

        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        const fileHash = crypto
            .createHash("sha256")
            .update(buffer)
            .digest("hex");

        // 2. Check for duplicates ONLY within this user's documents
        const { data: existing, error: lookupError } = await supabaseClient
            .from("documents")
            .select("file_name")
            .eq("user_id", user.id)
            .eq("file_hash", fileHash)
            .limit(1);

        if (lookupError) throw lookupError;

        if (existing && existing.length > 0) {
            return NextResponse.json(
                {
                    error: `This exact file is already indexed as "${existing[0].file_name}".`,
                    duplicate: true,
                    existingFileName: existing[0].file_name,
                },
                { status: 409 }
            );
        }

        // 3. Isolate storage path per user
        const storagePath = `${user.id}/${fileHash}${ext}`;

        const { error: uploadError } = await supabaseClient.storage
            .from("documents")
            .upload(storagePath, buffer, {
                contentType: file.type || "application/pdf",
                upsert: true,
            });

        if (uploadError) {
            console.warn("Storage upload skipped:", uploadError);
        }

        const { data: publicUrlData } = supabaseClient.storage
            .from("documents")
            .getPublicUrl(storagePath);

        const fileUrl = publicUrlData.publicUrl;

        const pages = await extractPages(file.name, arrayBuffer, buffer);
        const allChunks: {
            user_id: string;
            content: string;
            page_number: number;
            file_name: string;
            file_hash: string;
            file_url: string;
        }[] = [];

        pages.forEach((pageText, index) => {
            const pageChunks = chunkText(pageText);
            pageChunks.forEach((chunk) => {
                allChunks.push({
                    user_id: user.id,
                    content: chunk,
                    page_number: index + 1,
                    file_name: file.name,
                    file_hash: fileHash,
                    file_url: fileUrl,
                });
            });
        });

        if (allChunks.length === 0) {
            return NextResponse.json(
                { error: `No extractable text found in ${file.name}` },
                { status: 400 }
            );
        }

        const rows = await Promise.all(
            allChunks.map(async (item) => {
                const result = await gemini.models.embedContent({
                    model: "gemini-embedding-001",
                    contents: item.content,
                    config: { outputDimensionality: 768 },
                });
                const embedding = result.embeddings?.[0].values;

                return {
                    ...item,
                    embedding,
                };
            })
        );

        const { error: dbError } = await supabaseClient.from("documents").insert(rows);
        if (dbError) throw dbError;

        const suggestedQuestions = await generateStarterQuestions(
            file.name,
            allChunks.slice(0, 2).map((c) => c.content)
        );

        return NextResponse.json({
            msg: `Indexed ${file.name}`,
            totalPages: pages.length,
            totalChunks: allChunks.length,
            fileUrl,
            suggestedQuestions,
        });
    } catch (error) {
        console.error("Ingest error:", error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Failed to ingest file" },
            { status: 500 }
        );
    }
}
