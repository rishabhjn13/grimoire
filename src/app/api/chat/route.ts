import { groq, gemini, supabaseClient } from "@/utils/model.config";
import { NextRequest, NextResponse } from "next/server";
import { DocumentMatch } from "@/interfaces/document";
import { createServerSupabaseClient } from "@/utils/supabase-server";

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
    // 1. Authenticate user via SSR cookies
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { question, fileName, history = [], conversationId } =
      (await req.json()) as {
        question: string;
        fileName?: string | null;
        history?: HistoryMessage[];
        conversationId?: string | null;
      };

    if (!question || typeof question !== "string" || !question.trim()) {
      return NextResponse.json(
        { error: "No question provided for chat" },
        { status: 400 }
      );
    }

    // 2. Ensure a conversation exists for this user (RLS enforced)
    let activeConversationId: string;

    if (conversationId) {
      activeConversationId = conversationId;
    } else {
      const { data: conv, error: convErr } = await supabase
        .from("conversations")
        .insert({
          user_id: user.id,
          title: question.trim().slice(0, 60),
        })
        .select("id")
        .single();

      if (convErr) throw convErr;
      activeConversationId = conv.id;
    }

    // 3. Save the user's message
    const { error: userMsgErr } = await supabase.from("messages").insert({
      conversation_id: activeConversationId,
      user_id: user.id,
      role: "user",
      content: question.trim(),
    });
    if (userMsgErr) throw userMsgErr;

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
        filter_user_id: user.id,
      }
    );

    if (error) {
      throw error;
    }

    const matchedDocs = (matches ?? []) as DocumentMatch[];

    if (matchedDocs.length === 0) {
      const fallbackText =
        "I couldn't find any relevant information in the uploaded documents.";

      await supabase.from("messages").insert({
        conversation_id: activeConversationId,
        user_id: user.id,
        role: "assistant",
        content: fallbackText,
      });

      await supabase
        .from("conversations")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", activeConversationId);

      return new Response(fallbackText, {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "x-sources": encodeURIComponent(JSON.stringify([])),
          "x-conversation-id": activeConversationId,
        },
      });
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
    let fullAssistantReply = "";

    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of completion) {
            const token = chunk.choices[0]?.delta?.content ?? "";
            if (token) {
              fullAssistantReply += token;
              controller.enqueue(encoder.encode(token));
            }
          }

          // 4. Save assistant reply & bump conversation timestamp once stream completes
          if (fullAssistantReply.trim()) {
            const { error: assistantMsgErr } = await supabase
              .from("messages")
              .insert({
                conversation_id: activeConversationId,
                user_id: user.id,
                role: "assistant",
                content: fullAssistantReply,
              });
            if (assistantMsgErr) {
              console.error("Failed to save assistant message:", assistantMsgErr);
            }

            await supabase
              .from("conversations")
              .update({ updated_at: new Date().toISOString() })
              .eq("id", activeConversationId);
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
        "x-conversation-id": activeConversationId,
      },
    });
  } catch (error) {
    console.error("Chat error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Error in POST /api/chat",
      },
      { status: 500 }
    );
  }
}
