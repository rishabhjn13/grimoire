import { groq, gemini, supabaseClient } from "@/utils/model.config";
import { NextRequest, NextResponse } from "next/server";
import { DocumentMatch } from "@/interfaces/document";

type HistoryMessage = { role: "user" | "assistant"; content: string };

async function rewriteQuery(
  question: string,
  history: HistoryMessage[]
): Promise<string> {
  if (history.length === 0) return question;

  const recentText = history
    .slice(-4)
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n");

  const rewrite = await groq.chat.completions.create({
    model: "openai/gpt-oss-20b",
    temperature: 0,
    max_tokens: 100,
    messages: [
      {
        role: "system",
        content:
          "Rewrite the user's latest question into a single, standalone search query using the conversation history to resolve pronouns or references (like 'it', 'that', 'its'). If the question is already standalone, return it unchanged. Output ONLY the rewritten query with no quotes or explanation.",
      },
      {
        role: "user",
        content: `Conversation history:\n${recentText}\n\nLatest question: ${question}\n\nStandalone query:`,
      },
    ],
  });

  return rewrite.choices[0]?.message?.content?.trim() || question;
}

export async function POST(req: NextRequest) {
  try {
    const { question, fileName, history = [] } = (await req.json()) as {
      question: string;
      fileName?: string | null;
      history?: HistoryMessage[];
    };

    if (!question || typeof question !== "string" || !question.trim()) {
      return NextResponse.json(
        { error: "No question provided for chat" },
        { status: 400 }
      );
    }

    const safeHistory = Array.isArray(history) ? history.slice(-4) : [];
    const searchQuery = await rewriteQuery(question, safeHistory);

    const results = await gemini.models.embedContent({
      model: "gemini-embedding-001",
      contents: searchQuery,
      config: { outputDimensionality: 768 },
    });

    const queryEmbedding = results.embeddings?.[0]?.values;
    if (!queryEmbedding) {
      throw new Error("Failed to generate embedding for the question");
    }

    const { data: matches, error } = await supabaseClient.rpc(
      "match_documents_hybrid",
      {
        query_text: searchQuery,
        query_embedding: queryEmbedding,
        match_count: 5,
        filter_file_name: fileName ?? null,
      }
    );


    if (error) {
      throw error;
    }

    const matchedDocs = (matches ?? []) as DocumentMatch[];

    if (matchedDocs.length === 0) {
      return new Response(
        "I couldn't find any relevant information in the uploaded documents.",
        {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "x-sources": encodeURIComponent(JSON.stringify([])),
          },
        }
      );
    }

    const context = matchedDocs
      .map((m) => `[Page ${m.page_number} | ${m.file_name}]: ${m.content}`)
      .join("\n\n---\n\n");

    const completion = await groq.chat.completions.create({
      model: "openai/gpt-oss-20b",
      stream: true,
      messages: [
        {
          role: "system",
          content:
            'You are a helpful document assistant. Answer the user\'s question using ONLY the provided context. Cite page numbers inline like [Page 2]. If the answer is not in the context, say "I couldn\'t find that in the uploaded document." Do not make things up. IMPORTANT: Respond strictly in plain text only. Do NOT use any Markdown formatting—no bold (**), italics (*), headings (#), tables (|), code blocks (```), or Markdown bullet lists (- or *). Write clean paragraphs, or use simple numbered lines like 1. 2. 3. when listing items.',
        },
        ...safeHistory,
        {
          role: "user",
          content: `Context:\n${context}\n\nQuestion: ${question}`,
        },
      ],
      temperature: 0.2,
    });

    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of completion) {
            const token = chunk.choices[0]?.delta?.content ?? "";
            if (token) {
              controller.enqueue(encoder.encode(token));
            }
          }
        } catch (err) {
          controller.error(err);
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
        "x-sources": encodeURIComponent(JSON.stringify(matchedDocs)),
      },
    });
  } catch (error) {
    console.error("Chat error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error in POST /api/chat" },
      { status: 500 }
    );
  }
}
