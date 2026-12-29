"use client";

import {
  ChangeEvent,
  DragEvent,
  FormEvent,
  KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ChatMessage,
  ChatResponse,
  IngestResponse,
  SourceChunk,
  UploadFeedback,
  UploadedDoc,
} from "@/interfaces/chat";
import { FOCUS_RING, ICONS, Icon, Spinner, formatBytes } from "@/components/ui";
import { AssistantMessage } from "@/components/AssistantMessage";
import { useDocumentsStore } from "@/store/useDocumentsStore";

const STARTER_QUESTIONS = [
  "Summarize the key points of this document.",
  "What are the main conclusions or recommendations?",
  "List the important dates, figures, and names.",
  "Which terms or concepts are defined here?",
];

export default function HomePage() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [feedback, setFeedback] = useState<UploadFeedback>(null);
  const [activeFileName, setActiveFileName] = useState<string | null>(null);

  const documents = useDocumentsStore((s) => s.documents);
  const setDocuments = useDocumentsStore((s) => s.setDocuments);
  const addDocument = useDocumentsStore((s) => s.addDocument);
  const removeDocument = useDocumentsStore((s) => s.removeDocument);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [isAsking, setIsAsking] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [deletingFileName, setDeletingFileName] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const nextId = useRef(0);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isAsking]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [question]);

  // Stops the browser from opening a PDF dropped outside the upload zone.
  useEffect(() => {
    const prevent = (e: Event) => e.preventDefault();
    window.addEventListener("dragover", prevent);
    window.addEventListener("drop", prevent);
    return () => {
      window.removeEventListener("dragover", prevent);
      window.removeEventListener("drop", prevent);
    };
  }, []);

  useEffect(() => {
    const syncDocuments = async () => {
      try {
        const res = await fetch("/api/documents");
        if (!res.ok) return;
        const data = (await res.json()) as {
          documents?: Array<{
            fileName?: string;
            file_name?: string;
            totalPages?: number;
            total_pages?: number;
            totalChunks?: number;
            total_chunks?: number;
          }>;
        };

        const docs: UploadedDoc[] = (data.documents ?? [])
          .map((d) => ({
            fileName: d.fileName ?? d.file_name ?? "",
            totalPages: Number(d.totalPages ?? d.total_pages ?? 0),
            totalChunks: Number(d.totalChunks ?? d.total_chunks ?? 0),
          }))
          .filter((d) => d.fileName);

        setDocuments(docs);
      } catch {
        // Silent fail so the cached Zustand list stays visible
      }
    };

    void syncDocuments();
  }, [setDocuments]);

  const chooseFile = (file: File | undefined) => {
    if (!file || isUploading) return;
    if (file.type !== "application/pdf") {
      setSelectedFile(null);
      setFeedback({ type: "error", text: "Only PDF files are supported." });
      return;
    }
    setSelectedFile(file);
    setFeedback(null);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    chooseFile(e.target.files?.[0]);
    e.target.value = "";
  };

  const handleDrop = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragging(false);
    chooseFile(e.dataTransfer.files?.[0]);
  };

  const handleUpload = async () => {
    if (!selectedFile || isUploading) return;
    const file = selectedFile;
    setIsUploading(true);
    setFeedback(null);

    try {
      const formData = new FormData();
      formData.append("document", file);
      const res = await fetch("/api/ingest", { method: "POST", body: formData });
      const data = (await res.json().catch(() => ({}))) as IngestResponse;
      if (!res.ok || data.error) {
        throw new Error(data.error || `Upload failed (${res.status})`);
      }

      const doc: UploadedDoc = {
        fileName: file.name,
        totalPages: data.totalPages ?? 0,
        totalChunks: data.totalChunks ?? 0,
      };
      addDocument(doc);
      setActiveFileName(doc.fileName);
      setSelectedFile(null);
      setFeedback({ type: "success", text: data.msg || `Indexed ${file.name}` });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Something went wrong.",
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteDocument = async (fileName: string) => {
    if (deletingFileName) return;
    if (!window.confirm(`Delete "${fileName}" and all its indexed chunks?`)) return;

    setDeletingFileName(fileName);
    setFeedback(null);

    try {
      const res = await fetch("/api/documents", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        msg?: string;
        error?: string;
      };

      if (!res.ok || data.error) {
        throw new Error(data.error || `Delete failed (${res.status})`);
      }

      removeDocument(fileName);

      if (activeFileName === fileName) {
        setActiveFileName(null);
      }

      setFeedback({ type: "success", text: data.msg || `Deleted ${fileName}` });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to delete document.",
      });
    } finally {
      setDeletingFileName(null);
    }
  };

  const askQuestion = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isAsking) return;

    const controller = new AbortController();
    abortRef.current = controller;
    const userMessage: ChatMessage = { id: nextId.current++, role: "user", content: trimmed };
    setMessages((prev) => [...prev, userMessage]);
    setQuestion("");
    setIsAsking(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed, fileName: activeFileName }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const errData = (await res.json().catch(() => ({}))) as ChatResponse;
        throw new Error(errData.error || `Failed to get an answer (${res.status})`);
      }

      const rawSources = res.headers.get("x-sources");
      const sources: SourceChunk[] = rawSources
        ? JSON.parse(decodeURIComponent(rawSources))
        : [];

      const assistantId = nextId.current++;
      setMessages((prev) => [
        ...prev,
        { id: assistantId, role: "assistant", content: "", sources },
      ]);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let fullText = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        fullText += decoder.decode(value, { stream: true });
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: fullText } : m))
        );
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      const errorMessage: ChatMessage = {
        id: nextId.current++,
        role: "assistant",
        content: err instanceof Error ? err.message : "Request failed.",
        isError: true,
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      if (!controller.signal.aborted) {
        setIsAsking(false);
      }
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void askQuestion(question);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void askQuestion(question);
    }
  };

  const clearChat = () => {
    abortRef.current?.abort();
    setMessages([]);
    setIsAsking(false);
    setSidebarOpen(false);
  };

  const formatChatTranscript = () => {
    const scopeLabel = activeFileName ?? "All PDFs";
    const header = `PDF RAG Chat Export\nScope: ${scopeLabel}\nDate: ${new Date().toLocaleString()}\n${"─".repeat(40)}\n\n`;

    const body = messages
      .filter((m) => !m.isError)
      .map((m) => {
        const speaker = m.role === "user" ? "You" : "Assistant";
        let block = `${speaker}:\n${m.content}`;

        if (m.role === "assistant" && m.sources && m.sources.length > 0) {
          const sourceLines = m.sources
            .map(
              (s) =>
                `  - ${s.file_name} (Page ${s.page_number}, ${(s.similarity * 100).toFixed(1)}%)`
            )
            .join("\n");
          block += `\nSources:\n${sourceLines}`;
        }
        return block;
      })
      .join("\n\n");

    return header + body + "\n";
  };
  const handleExportChat = () => {
    if (messages.length === 0) return;
    const text = formatChatTranscript();
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);

    const safeName = (activeFileName ?? "all-pdfs")
      .replace(/\.pdf$/i, "")
      .replace(/[^a-z0-9-_]+/gi, "-");

    const a = document.createElement("a");
    a.href = url;
    a.download = `chat-${safeName}-${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };
  const selectScope = (fileName: string | null) => {
    setActiveFileName(fileName);
    setSidebarOpen(false);
  };

  const scopeClass = (active: boolean) =>
    `flex w-full min-w-0 items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition ${FOCUS_RING} ${active
      ? "border-zinc-700 bg-zinc-800 text-zinc-100"
      : "border-transparent text-zinc-400 hover:border-zinc-800 hover:bg-zinc-800/50 hover:text-zinc-100"
    }`;

  return (
    <main
      style={{ colorScheme: "dark" }}
      className="flex h-screen overflow-hidden bg-zinc-950 text-zinc-100 antialiased supports-[height:100dvh]:h-[100dvh]"
    >
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-20 bg-black/60 md:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-[280px] shrink-0 flex-col border-r border-zinc-800 bg-zinc-900 transition-all duration-200 md:visible md:static md:translate-x-0 ${sidebarOpen ? "visible translate-x-0" : "invisible -translate-x-full"
          }`}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-zinc-800 px-4">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600">
              <Icon path={ICONS.file} />
            </span>
            <h1 className="text-sm font-semibold tracking-tight">PDF RAG</h1>
          </div>
          <button
            type="button"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
            className={`rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 md:hidden ${FOCUS_RING}`}
          >
            <Icon path={ICONS.close} />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
          <section className="flex flex-col gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setIsDragging(false);
                }
              }}
              onDrop={handleDrop}
              className={`flex flex-col items-center gap-1.5 rounded-xl border border-dashed px-3 py-5 text-center transition disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING} ${isDragging
                ? "border-indigo-500 bg-indigo-500/10"
                : "border-zinc-700 bg-zinc-950/40 hover:border-zinc-500"
                }`}
            >
              <Icon path={ICONS.upload} className="h-5 w-5 text-zinc-400" />
              <span className="text-sm text-zinc-100">Drop a PDF here</span>
              <span className="text-xs text-zinc-400">or click to browse</span>
            </button>

            {selectedFile && (
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-2.5">
                <div className="flex items-center gap-2">
                  <Icon path={ICONS.file} className="h-4 w-4 text-zinc-400" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs text-zinc-100" title={selectedFile.name}>
                      {selectedFile.name}
                    </p>
                    <p className="text-xs tabular-nums text-zinc-400">
                      {formatBytes(selectedFile.size)}
                    </p>
                  </div>
                  {!isUploading && (
                    <button
                      type="button"
                      aria-label="Remove selected file"
                      onClick={() => setSelectedFile(null)}
                      className={`rounded p-1 text-zinc-400 hover:text-zinc-100 ${FOCUS_RING}`}
                    >
                      <Icon path={ICONS.close} className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleUpload}
                  disabled={isUploading}
                  className={`mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:cursor-wait disabled:opacity-70 ${FOCUS_RING}`}
                >
                  {isUploading && <Spinner />}
                  {isUploading ? "Indexing..." : "Upload & Index"}
                </button>
              </div>
            )}

            {feedback && (
              <p
                role="status"
                className={`break-words rounded-lg border px-2.5 py-2 text-xs ${feedback.type === "success"
                  ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-300"
                  : "border-red-500/30 bg-red-500/10 text-red-300"
                  }`}
              >
                {feedback.text}
              </p>
            )}
          </section>

          <nav aria-label="Session documents" className="flex flex-col gap-1">
            <h2 className="px-2.5 pb-1 text-xs font-medium text-zinc-400">Session documents</h2>
            <button
              type="button"
              aria-pressed={activeFileName === null}
              onClick={() => selectScope(null)}
              className={scopeClass(activeFileName === null)}
            >
              <Icon path={ICONS.stack} />
              <span className="flex-1 text-sm">Search All PDFs</span>
              {activeFileName === null && (
                <Icon path={ICONS.check} className="h-3.5 w-3.5 text-indigo-400" />
              )}
            </button>

            {documents.map((doc) => {
              const active = activeFileName === doc.fileName;
              const isDeleting = deletingFileName === doc.fileName;
              return (
                <div key={doc.fileName} className="group flex items-center gap-1">
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => selectScope(doc.fileName)}
                    className={scopeClass(active)}
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm" title={doc.fileName}>
                        {doc.fileName}
                      </span>
                      <span className="block text-xs tabular-nums text-zinc-500">
                        {doc.totalPages} pages · {doc.totalChunks} chunks
                      </span>
                    </span>
                    {active && (
                      <Icon path={ICONS.check} className="h-3.5 w-3.5 text-indigo-400" />
                    )}
                  </button>

                  <button
                    type="button"
                    aria-label={`Delete ${doc.fileName}`}
                    disabled={isDeleting}
                    onClick={() => void handleDeleteDocument(doc.fileName)}
                    className={`shrink-0 rounded-lg p-2 text-zinc-500 opacity-70 transition hover:bg-red-500/10 hover:text-red-400 hover:opacity-100 disabled:cursor-wait disabled:opacity-40 md:opacity-0 md:group-hover:opacity-100 ${FOCUS_RING}`}
                  >
                    {isDeleting ? <Spinner /> : <Icon path={ICONS.trash} className="h-3.5 w-3.5" />}
                  </button>
                </div>
              );
            })}

            {documents.length === 0 && (
              <p className="px-2.5 py-2 text-xs text-zinc-500">No PDFs uploaded this session.</p>
            )}
          </nav>
        </div>

        <div className="shrink-0 border-t border-zinc-800 p-3">
          <button
            type="button"
            onClick={clearChat}
            disabled={messages.length === 0}
            className={`flex w-full items-center justify-center gap-2 rounded-lg border border-zinc-800 py-2 text-sm text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING}`}
          >
            <Icon path={ICONS.trash} />
            Clear Chat
          </button>
        </div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-zinc-800 px-4">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open sidebar"
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen(true)}
              className={`rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 md:hidden ${FOCUS_RING}`}
            >
              <Icon path={ICONS.menu} className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/60 px-3 py-1 text-xs">
              <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
              <span className="truncate text-zinc-400">
                Searching: <span className="text-zinc-100">{activeFileName ?? "All PDFs"}</span>
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportChat}
              disabled={messages.length === 0}
              className={`flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/60 px-2.5 py-1.5 text-xs text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING}`}
            >
              <Icon path={ICONS.upload} className="h-3.5 w-3.5 rotate-180" />
              <span className="hidden sm:inline">Export</span>
            </button>
          </div>
        </header>


        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 py-6 md:px-6">
            {messages.length === 0 ? (
              <div className="m-auto w-full max-w-xl text-center">
                <h2 className="text-2xl font-semibold tracking-tight">
                  What would you like to know?
                </h2>
                <p className="mt-2 text-sm text-zinc-400">
                  Upload a PDF, then ask a question or pick one below.
                </p>
                <div className="mt-8 grid gap-2 sm:grid-cols-2">
                  {STARTER_QUESTIONS.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      disabled={isUploading}
                      onClick={() => void askQuestion(starter)}
                      className={`rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 text-left text-sm leading-relaxed text-zinc-400 transition hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-100 disabled:opacity-40 ${FOCUS_RING}`}
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-6" aria-live="polite">
                {messages.map((message) =>
                  message.role === "user" ? (
                    <div
                      key={message.id}
                      className="max-w-[80%] self-end whitespace-pre-wrap break-words rounded-2xl rounded-br-md border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-sm leading-relaxed"
                    >
                      {message.content}
                    </div>
                  ) : (
                    <AssistantMessage key={message.id} message={message} />
                  )
                )}
                {isAsking && (
                  <div role="status" className="flex items-center gap-2.5 text-sm text-zinc-400">
                    <Spinner />
                    <span className="animate-pulse">Searching document chunks...</span>
                  </div>
                )}
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </div>

        <div className="shrink-0 px-4 pb-3 pt-2 md:px-6">
          <form onSubmit={handleSubmit} className="mx-auto w-full max-w-3xl">
            <div className="flex items-end gap-2 rounded-2xl border border-zinc-800 bg-zinc-900 p-2 transition focus-within:border-indigo-500">
              <textarea
                ref={textareaRef}
                rows={1}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={handleKeyDown}
                aria-label="Question"
                placeholder="Ask a question about your PDF..."
                className="max-h-[180px] flex-1 resize-none bg-transparent px-2 py-1.5 text-base leading-6 text-zinc-100 placeholder:text-zinc-500 focus:outline-none md:text-sm md:leading-6"
              />
              <button
                type="submit"
                aria-label="Send question"
                disabled={!question.trim() || isAsking}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 ${FOCUS_RING}`}
              >
                <Icon path={ICONS.send} />
              </button>
            </div>
            <p className="mt-2 text-center text-xs text-zinc-500">
              Answers are grounded only in your uploaded PDFs.
            </p>
          </form>
        </div>
      </section>
    </main>
  );
}
