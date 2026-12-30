import { NextRequest, NextResponse } from "next/server";
import { supabaseClient } from "@/utils/model.config";
import { createServerSupabaseClient } from "@/utils/supabase-server";

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data, error } = await supabaseClient
      .from("documents")
      .select("file_name, page_number, file_url")
      .eq("user_id", user.id);

    if (error) throw error;

    const docMap = new Map<
      string,
      { file_name: string; chunks: number; pages: Set<number>; fileUrl: string }
    >();

    for (const row of data ?? []) {
      const existing = docMap.get(row.file_name);
      if (existing) {
        existing.chunks += 1;
        existing.pages.add(row.page_number);
        if (!existing.fileUrl && row.file_url) {
          existing.fileUrl = row.file_url;
        }
      } else {
        docMap.set(row.file_name, {
          file_name: row.file_name,
          chunks: 1,
          pages: new Set([row.page_number]),
          fileUrl: row.file_url ?? "",
        });
      }
    }

    const documents = Array.from(docMap.values()).map((doc) => ({
      fileName: doc.file_name,
      totalChunks: doc.chunks,
      totalPages: doc.pages.size,
      fileUrl: doc.fileUrl,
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
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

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
      .eq("user_id", user.id)
      .eq("file_name", fileName)
      .select("id, file_hash");

    if (error) {
      throw error;
    }

    if (!data || data.length === 0) {
      return NextResponse.json(
        { error: `No document found with name "${fileName}"` },
        { status: 404 }
      );
    }

    // Delete only this user's file(s) from Supabase Storage
    const extIdx = fileName.lastIndexOf(".");
    const ext = extIdx === -1 ? "" : fileName.slice(extIdx).toLowerCase();

    const storagePaths = Array.from(
      new Set(
        data
          .map((row) => row.file_hash)
          .filter((hash): hash is string => typeof hash === "string" && hash.length > 0)
          .map((hash) => `${user.id}/${hash}${ext}`)
      )
    );

    if (storagePaths.length > 0) {
      const { error: storageError } = await supabaseClient.storage
        .from("documents")
        .remove(storagePaths);

      if (storageError) {
        console.warn("Storage cleanup skipped:", storageError);
      }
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
