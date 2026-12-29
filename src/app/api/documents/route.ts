import { NextRequest, NextResponse } from "next/server";
import { supabaseClient } from "@/utils/model.config";

export async function GET() {
  try {
    const { data, error } = await supabaseClient
      .from("documents")
      .select("file_name, page_number");

    if (error) throw error;

    const docMap = new Map<string, { file_name: string; chunks: number; pages: Set<number> }>();

    for (const row of data ?? []) {
      const existing = docMap.get(row.file_name);
      if (existing) {
        existing.chunks += 1;
        existing.pages.add(row.page_number);
      } else {
        docMap.set(row.file_name, {
          file_name: row.file_name,
          chunks: 1,
          pages: new Set([row.page_number]),
        });
      }
    }

    const documents = Array.from(docMap.values()).map((doc) => ({
      fileName: doc.file_name,
      totalChunks: doc.chunks,
      totalPages: doc.pages.size,
    }));

    return NextResponse.json({ documents });
  } catch (error) {
    console.error("Documents fetch error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to fetch documents" },
      { status: 500 }
    );
  }
}
export async function DELETE(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const fileName =
      typeof body.fileName === "string" ? body.fileName.trim() : "";

    if (!fileName) {
      return NextResponse.json(
        { error: "fileName is required" },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseClient
      .from("documents")
      .delete()
      .eq("file_name", fileName)
      .select("id");

    if (error) {
      throw error;
    }

    if (!data || data.length === 0) {
      return NextResponse.json(
        { error: `No document found with name "${fileName}"` },
        { status: 404 }
      );
    }

    return NextResponse.json({
      msg: `Deleted "${fileName}"`,
      deletedChunks: data.length,
    });
  } catch (error) {
    console.error("Document delete error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to delete document",
      },
      { status: 500 }
    );
  }
}