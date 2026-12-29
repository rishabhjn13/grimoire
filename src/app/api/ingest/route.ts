import { NextRequest, NextResponse } from "next/server";
import { getDocumentProxy, extractText } from "unpdf";
import { chunkText } from "@/lib/chunk";
import { gemini, supabaseClient } from "@/utils/model.config";

export async function POST(req: NextRequest) {
    try {
        const data = await req.formData();

        const pdf = data.get("document") as File;
        if (!pdf || pdf.type !== "application/pdf") {
            return NextResponse.json({ error: "Invalid File Type" }, { status: 400 });
        }

        const extracted_pdf = new Uint8Array(await pdf.arrayBuffer());
        const pdfProxy = await getDocumentProxy(extracted_pdf);
        const { text: pages } = await extractText(pdfProxy, {
            mergePages: false,
        });

        const allChunks: { content: string; page_number: number; file_name: string }[] = [];

        pages.forEach((pageText, index) => {
            const pageChunks = chunkText(pageText);
            pageChunks.forEach((chunk) => {
                allChunks.push({
                    content: chunk,
                    page_number: index + 1,
                    file_name: pdf.name,
                });
            });
        });
        if (allChunks.length === 0) {
            return NextResponse.json(
                { error: "No extractable text found in PDF" },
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
                    embedding
                };
            })
        );

        const { error: dbError } = await supabaseClient.from("documents").insert(rows);
        if (dbError) {
            throw dbError;
        }

        return NextResponse.json({
            msg: "Success",
            totalPages: pages.length,
            totalChunks: allChunks.length,
        });
    } catch (error) {
        console.error("Ingest error:", error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Error in POST function" },
            { status: 500 }
        );
    }
}
