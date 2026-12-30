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
import {
  LuArrowUp,
  LuBookOpen,
  LuBug,
  LuCalendarDays,
  LuCheck,
  LuDownload,
  LuEllipsis,
  LuEllipsisVertical,
  LuEye,
  LuExternalLink,
  LuLayers,
  LuLightbulb,
  LuListChecks,
  LuMic,
  LuPanelLeft,
  LuSparkles,
  LuSquare,
  LuTrash2,
  LuUpload,
  LuX,
} from "react-icons/lu";
import { FaGithub } from "react-icons/fa6";
import {
  FOCUS_RING,
  FileIcon,
  Spinner,
  ThemeToggle,
  formatBytes,
  getExtension,
  usePersistedFlag,
  useTheme,
} from "@/components/ui";
import { Menu } from "@/components/Menu";
import { DocumentPreview } from "@/components/DocumentPreview";
import { AssistantMessage } from "@/components/AssistantMessage";
import { useDocumentsStore } from "@/store/useDocumentsStore";

import { speakText, startListening, stopSpeaking } from "@/lib/voice";
import { ProfileButton } from "@/components/ProfileButton";

import { browserClient } from "@/utils/supabase-browser";

import "../apple-theme.css";

const ACCEPTED_EXTENSIONS = [".pdf", ".txt", ".md", ".docx"];
const isSupportedFile = (file: File) =>
  ACCEPTED_EXTENSIONS.some((ext) => file.name.toLowerCase().endsWith(ext));

const APP_NAME = "Grimoire";
// TODO: replace with the real repository URL
const REPO_URL = "https://github.com/rishabhjn13/grimoire";

const APP_LINKS = [
  {
    label: "GitHub repository",
    icon: <FaGithub className="text-[#bf5af2]" />,
    href: REPO_URL,
  },
  {
    label: "Documentation",
    icon: <LuBookOpen className="text-[#0a84ff]" />,
    href: `${REPO_URL}#/blob/master/README.md`,
  },
  {
    label: "Report an issue",
    icon: <LuBug className="text-[#ff453a]" />,
    href: `https://forms.gle/hj8TBUpmKemf8Cqz7`,
  },
];

const STARTER_ICONS = [
  <LuSparkles key="a" className="text-[#bf5af2]" />,
  <LuLightbulb key="b" className="text-[#ffb000]" />,
  <LuCalendarDays key="c" className="text-[#ff453a]" />,
  <LuListChecks key="d" className="text-[#30b14f]" />,
];

const STARTER_QUESTIONS = [
  "Summarize the key points of this document.",
  "What are the main conclusions or recommendations?",
  "List the important dates, figures, and names.",
  "Which terms or concepts are defined here?",
];

const ICON_BUTTON = `flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--label-2)] transition hover:bg-[var(--fill)] hover:text-[var(--label)] active:scale-95 ${FOCUS_RING}`;
const PILL = `flex items-center justify-center gap-1.5 rounded-full bg-[var(--fill)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--link)] transition hover:bg-[var(--fill-hover)] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING}`;
const FROSTED = "bg-[var(--bar)] backdrop-blur-xl backdrop-saturate-150";

export default function HomePage() {
  const { theme, toggleTheme } = useTheme();
  const [isCollapsed, toggleCollapsed] = usePersistedFlag("doc-rag-sidebar-collapsed");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [feedback, setFeedback] = useState<UploadFeedback>(null);
  const [activeFileName, setActiveFileName] = useState<string | null>(null);
  const [deletingFileName, setDeletingFileName] = useState<string | null>(null);

  const documents = useDocumentsStore((s) => s.documents);
  const setDocuments = useDocumentsStore((s) => s.setDocuments);
  const addDocument = useDocumentsStore((s) => s.addDocument);
  const removeDocument = useDocumentsStore((s) => s.removeDocument);

  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<
    { id: string; title: string; updated_at: string }[]
  >([]);

  const [question, setQuestion] = useState("");
  const [isAsking, setIsAsking] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [suggestedQuestions, setSuggestedQuestions] = useState<string[]>([]);
  const [previewDoc, setPreviewDoc] = useState<{
    fileName: string;
    url: string;
    page?: number;
  } | null>(null);

  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const recognitionRef = useRef<{ stop: () => void; abort: () => void } | null>(null);



  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const nextId = useRef(0);
  const [speakingMessageId, setSpeakingMessageId] = useState<number | null>(null);

  const handleToggleSpeak = (msg: ChatMessage) => {
    // If the same message is already speaking, stop it
    if (speakingMessageId === msg.id) {
      stopSpeaking();
      setIsSpeaking(false);
      setSpeakingMessageId(null);
      return;
    }

    // Otherwise stop anything currently playing and speak this message
    stopSpeaking();
    setSpeakingMessageId(msg.id);
    speakText(msg.content, {
      onStart: () => setIsSpeaking(true),
      onEnd: () => {
        setIsSpeaking(false);
        setSpeakingMessageId(null);
      },
    });
  };


  const loadConversations = async () => {
    const { data, error } = await browserClient
      .from("conversations")
      .select("id, title, updated_at")
      .order("updated_at", { ascending: false });

    if (!error && data) {
      setConversations(data);
    }
  };

  useEffect(() => {
    void loadConversations();
  }, []);


  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      stopSpeaking();
    };
  }, []);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isAsking]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [question]);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleCollapsed();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleCollapsed]);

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
            fileUrl?: string;
          }>;
        };

        const docs: UploadedDoc[] = (data.documents ?? [])
          .map((d) => ({
            fileName: d.fileName ?? d.file_name ?? "",
            totalPages: Number(d.totalPages ?? d.total_pages ?? 0),
            totalChunks: Number(d.totalChunks ?? d.total_chunks ?? 0),
            fileUrl: d.fileUrl ?? "",
          }))
          .filter((d) => d.fileName);

        setDocuments(docs);
      } catch {
        // Silent fail so the cached Zustand list stays visible
      }
    };

    void syncDocuments();
  }, [setDocuments]);

  // Voice results arrive later, so read the newest askQuestion (scope, history) from a ref
  const askQuestionRef = useRef<((text: string, fromVoice?: boolean) => Promise<void>) | null>(null);
  useEffect(() => {
    askQuestionRef.current = askQuestion;
  });

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    // Don't let the mic pick up the spoken answer
    stopSpeaking();
    setIsSpeaking(false);

    recognitionRef.current = startListening({
      onStart: () => setIsListening(true),
      onEnd: () => setIsListening(false),
      onInterim: setQuestion,
      onResult: (transcript) => void askQuestionRef.current?.(transcript, true),
      onError: (text) => {
        setFeedback({ type: "error", text });
        setSidebarOpen(true);
        if (isCollapsed) toggleCollapsed();
      },
      onUnsupported: () =>
        setFeedback({
          type: "error",
          text: "Voice input isn't supported in this browser. Try Chrome or Edge.",
        }),
    });
  };

  const chooseFiles = (fileList: FileList | File[] | null | undefined) => {
    if (!fileList || isUploading) return;
    const incoming = Array.from(fileList);
    const valid = incoming.filter(isSupportedFile);
    const skipped = incoming.length - valid.length;

    if (valid.length === 0) {
      setFeedback({
        type: "error",
        text: "Only PDF, TXT, MD, and DOCX files are supported.",
      });
      return;
    }

    setSelectedFiles((prev) => {
      const existingNames = new Set(prev.map((f) => `${f.name}-${f.size}`));
      const uniqueNew = valid.filter((f) => !existingNames.has(`${f.name}-${f.size}`));
      return [...prev, ...uniqueNew];
    });

    if (skipped > 0) {
      setFeedback({
        type: "error",
        text: `Skipped ${skipped} unsupported file(s). Allowed: PDF, TXT, MD, DOCX.`,
      });
    } else {
      setFeedback(null);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    chooseFiles(e.target.files);
    e.target.value = "";
  };

  const handleDrop = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragging(false);
    chooseFiles(e.dataTransfer.files);
  };

  const handleUpload = async () => {
    if (selectedFiles.length === 0 || isUploading) return;
    setIsUploading(true);
    setFeedback(null);

    let succeeded = 0;
    const errors: string[] = [];

    for (const file of selectedFiles) {
      try {
        const formData = new FormData();
        formData.append("document", file);
        const res = await fetch("/api/ingest", { method: "POST", body: formData });
        const data = (await res.json().catch(() => ({}))) as IngestResponse;

        if (!res.ok || data.error) {
          errors.push(`${file.name}: ${data.error || `Failed (${res.status})`}`);
          continue;
        }

        const doc: UploadedDoc = {
          fileName: file.name,
          totalPages: data.totalPages ?? 0,
          totalChunks: data.totalChunks ?? 0,
          fileUrl: data.fileUrl ?? "",
        };
        addDocument(doc);
        setSuggestedQuestions(data.suggestedQuestions ?? []);
        setActiveFileName(doc.fileName);
        succeeded++;
      } catch (err) {
        errors.push(
          `${file.name}: ${err instanceof Error ? err.message : "Upload failed"}`
        );
      }
    }

    setSelectedFiles([]);
    setIsUploading(false);

    if (errors.length > 0 && succeeded === 0) {
      setFeedback({ type: "error", text: errors[0] });
    } else if (errors.length > 0) {
      setFeedback({
        type: "success",
        text: `Indexed ${succeeded} file(s). ${errors.length} skipped (${errors[0]}).`,
      });
    } else {
      setFeedback({
        type: "success",
        text: `Indexed ${succeeded} file${succeeded === 1 ? "" : "s"} successfully.`,
      });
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
        setSuggestedQuestions([]);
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

  const askQuestion = async (text: string, fromVoice?: boolean) => {
    const trimmed = text.trim();
    if (!trimmed || isAsking) return;

    const controller = new AbortController();
    abortRef.current = controller;
    const userMessage: ChatMessage = { id: nextId.current++, role: "user", content: trimmed };
    setMessages((prev) => [...prev, userMessage]);
    setQuestion("");
    setIsAsking(true);
    stopSpeaking();
    setIsSpeaking(false);

    try {
      const history = messages
        .filter((m) => !m.isError && m.content.trim())
        .slice(-4)
        .map((m) => ({
          role: m.role,
          content: m.content,
        }));
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed, fileName: activeFileName, history }),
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
      if (fromVoice && !controller.signal.aborted && fullText.trim()) {
        speakText(fullText, {
          onStart: () => setIsSpeaking(true),
          onEnd: () => setIsSpeaking(false),
        });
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
    stopSpeaking();
    setIsSpeaking(false);
    setMessages([]);
    setConversationId(null); // <-- reset thread
    setIsAsking(false);
    setSidebarOpen(false);
  };

  const openConversation = async (id: string) => {
    abortRef.current?.abort();
    stopSpeaking();
    setIsSpeaking(false);
    setIsAsking(false);
    setConversationId(id);
    setSidebarOpen(false);

    const { data, error } = await browserClient
      .from("messages")
      .select("role, content")
      .eq("conversation_id", id)
      .order("created_at", { ascending: true });

    if (!error && data) {
      setMessages(
        data.map((m) => ({
          id: nextId.current++,
          role: m.role as "user" | "assistant",
          content: m.content,
        }))
      );
    }
  };

  const deleteConversation = async (id: string) => {
    const { error } = await browserClient
      .from("conversations")
      .delete()
      .eq("id", id);

    if (!error) {
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (conversationId === id) clearChat();
    }
  };



  const formatChatTranscript = () => {
    const scopeLabel = activeFileName ?? "All documents";
    const header = `${APP_NAME} Chat Export\nScope: ${scopeLabel}\nDate: ${new Date().toLocaleString()}\n${"─".repeat(40)}\n\n`;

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

    const safeName = (activeFileName ?? "all-documents")
      .replace(/\.(pdf|docx|md|txt)$/i, "")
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

  // macOS / iPadOS style: the selected row is filled with the accent color.
  const scopeClass = (active: boolean) =>
    `flex w-full min-w-0 items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left transition ${FOCUS_RING} ${active
      ? "bg-[var(--accent)] text-white"
      : "text-[var(--label)] hover:bg-[var(--fill)]"
    }`;

  return (
    <main
      data-theme={theme}
      className="flex h-screen overflow-hidden bg-[var(--bg)] text-[var(--label)] transition-colors duration-300 supports-[height:100dvh]:h-[100dvh]"
    >
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-20 bg-black/40 backdrop-blur-sm md:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-30 w-[280px] shrink-0 overflow-hidden border-r border-[var(--sep)] bg-[var(--sidebar)] backdrop-blur-2xl transition-all duration-300 md:static md:translate-x-0 ${sidebarOpen ? "visible translate-x-0" : "invisible -translate-x-full"
          } ${isCollapsed ? "md:invisible md:w-0 md:border-r-0" : "md:visible"}`}
      >
        {/* Fixed width, so content doesn't reflow while the sidebar animates */}
        <div className="flex h-full w-[280px] flex-col">
          <div className="flex h-14 shrink-0 items-center justify-between px-4">
            <h1 className="text-[22px] font-bold tracking-tight">{APP_NAME}</h1>
            <button
              type="button"
              aria-label="Close sidebar"
              onClick={() => setSidebarOpen(false)}
              className={`${ICON_BUTTON} md:hidden`}
            >
              <LuX aria-hidden="true" className="h-4 w-4 text-[#ff453a]" />
            </button>
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-3">
            <section className="flex flex-col gap-2">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.txt,.md,.docx,application/pdf,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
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
                className={`flex flex-col items-center gap-1 rounded-2xl border px-3 py-5 text-center transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING} ${isDragging
                  ? "border-[var(--accent)] bg-[var(--tint)]"
                  : "border-transparent bg-[var(--fill)] hover:bg-[var(--fill-hover)]"
                  }`}
              >
                <LuUpload aria-hidden="true" className="mb-1 h-6 w-6 text-[#0a84ff]" />
                <span className="text-sm font-semibold">Drop files here</span>
                <span className="text-xs text-[var(--label-2)]">PDF, DOCX, TXT, MD</span>
              </button>

              {selectedFiles.length > 0 && (
                <div className="rounded-2xl bg-[var(--fill)] p-3">
                  <div className="flex max-h-36 flex-col gap-1.5 overflow-y-auto">
                    {selectedFiles.map((file, idx) => (
                      <div key={`${file.name}-${file.size}`} className="flex items-center gap-2">
                        <FileIcon fileName={file.name} className="h-3.5 w-3.5" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs" title={file.name}>
                            {file.name}
                          </p>
                          <p className="text-[11px] tabular-nums text-[var(--label-3)]">
                            {formatBytes(file.size)}
                          </p>
                        </div>
                        {!isUploading && (
                          <button
                            type="button"
                            aria-label={`Remove ${file.name}`}
                            onClick={() =>
                              setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className={ICON_BUTTON}
                          >
                            <LuX aria-hidden="true" className="h-4 w-4 text-[#ff453a]" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleUpload()}
                    disabled={isUploading}
                    className={`mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] py-2 text-[13px] font-semibold text-white transition hover:bg-[var(--accent-hover)] active:scale-95 disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`}
                  >
                    {isUploading && <Spinner />}
                    {isUploading
                      ? `Indexing ${selectedFiles.length} file${selectedFiles.length === 1 ? "" : "s"}...`
                      : `Upload & Index (${selectedFiles.length})`}
                  </button>
                </div>
              )}

              {feedback && (
                <p
                  role="status"
                  className={`break-words rounded-xl bg-[var(--fill)] px-3 py-2 text-xs ${feedback.type === "success" ? "text-[var(--green)]" : "text-[var(--red)]"
                    }`}
                >
                  {feedback.text}
                </p>
              )}
            </section>

            <nav aria-label="Session documents" className="flex flex-col gap-1">
              <h2 className="px-2.5 pb-1 text-xs font-semibold text-[var(--label-3)]">
                Session documents
              </h2>
              <button
                type="button"
                aria-pressed={activeFileName === null}
                onClick={() => selectScope(null)}
                className={scopeClass(activeFileName === null)}
              >
                <LuLayers aria-hidden="true" className={`h-4 w-4 shrink-0 ${activeFileName === null ? "" : "text-[#ff9f0a]"}`} />
                <span className="flex-1 text-sm">Search all documents</span>
                {activeFileName === null && <LuCheck aria-hidden="true" className="h-3.5 w-3.5" />}
              </button>

              {documents.map((doc) => {
                const active = activeFileName === doc.fileName;
                const isDeleting = deletingFileName === doc.fileName;
                return (
                  <div key={doc.fileName} className="group flex items-center gap-0.5">
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => selectScope(doc.fileName)}
                      className={scopeClass(active)}
                    >
                      <FileIcon fileName={doc.fileName} mono={active} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm" title={doc.fileName}>
                          {doc.fileName}
                        </span>
                        <span
                          className={`block text-xs tabular-nums ${active ? "text-white/80" : "text-[var(--label-3)]"
                            }`}
                        >
                          {doc.totalPages} pages · {doc.totalChunks} chunks
                        </span>
                      </span>
                    </button>
                    <Menu
                      label={`Options for ${doc.fileName}`}
                      triggerClassName={ICON_BUTTON}
                      trigger={
                        isDeleting ? (
                          <Spinner />
                        ) : (
                          <LuEllipsisVertical aria-hidden="true" className="h-4 w-4 text-[#0a84ff]" />
                        )
                      }
                      items={[
                        {
                          label: "Preview",
                          icon: <LuEye className="text-[#0a84ff]" />,
                          disabled: !doc.fileUrl,
                          onSelect: () => {
                            setSidebarOpen(false);
                            setPreviewDoc({ fileName: doc.fileName, url: doc.fileUrl!, page: 1 });
                          },
                        },
                        {
                          label: "Open in new tab",
                          icon: <LuExternalLink className="text-[#30b14f]" />,
                          disabled: !doc.fileUrl,
                          href: doc.fileUrl,
                        },
                        {
                          label: "Delete",
                          icon: <LuTrash2 className="text-[var(--red)]" />,
                          danger: true,
                          disabled: deletingFileName !== null,
                          onSelect: () => void handleDeleteDocument(doc.fileName),
                        },
                      ]}
                    />
                  </div>
                );
              })}

              {documents.length === 0 && (
                <p className="px-2.5 py-2 text-xs text-[var(--label-3)]">
                  No documents uploaded this session.
                </p>
              )}
            </nav>

            {conversations.length > 0 && (
              <nav aria-label="Recent chats" className="flex flex-col gap-1">
                <h2 className="px-2.5 pb-1 text-xs font-semibold text-[var(--label-3)]">
                  Recent chats
                </h2>
                {conversations.map((conv) => {
                  const active = conversationId === conv.id;
                  return (
                    <div key={conv.id} className="group flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => void openConversation(conv.id)}
                        className={scopeClass(active)}
                      >
                        <span className="min-w-0 flex-1 truncate text-sm" title={conv.title}>
                          {conv.title}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete chat ${conv.title}`}
                        onClick={() => void deleteConversation(conv.id)}
                        className={`${ICON_BUTTON} opacity-0 group-hover:opacity-100`}
                      >
                        <LuTrash2 aria-hidden="true" className="h-3.5 w-3.5 text-[var(--red)]" />
                      </button>
                    </div>
                  );
                })}
              </nav>
            )}
          </div>

          <div className="shrink-0 border-t border-[var(--sep)] p-3">
            <button
              type="button"
              onClick={clearChat}
              disabled={messages.length === 0}
              className={`${PILL} w-full !text-[var(--red)]`}
            >
              <LuTrash2 aria-hidden="true" className="h-4 w-4" />
              Clear Chat
            </button>
          </div>
        </div>
      </aside>

      {/* Single scroll area, so messages blur behind the sticky bars */}
      <section className="flex min-w-0 flex-1 flex-col overflow-y-auto">
        <header
          className={`sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--sep)] px-4 ${FROSTED}`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              aria-label="Open sidebar"
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen(true)}
              className={`${ICON_BUTTON} md:hidden`}
            >
              <LuPanelLeft aria-hidden="true" className="h-5 w-5 text-[#0a84ff]" />
            </button>
            <button
              type="button"
              aria-label={isCollapsed ? "Show sidebar" : "Hide sidebar"}
              aria-expanded={!isCollapsed}
              title="Toggle sidebar (Ctrl/Cmd + B)"
              onClick={toggleCollapsed}
              className={`${ICON_BUTTON} !hidden md:!flex`}
            >
              <LuPanelLeft aria-hidden="true" className="h-5 w-5 text-[#0a84ff]" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] leading-tight text-[var(--label-3)]">Searching</p>
              <p className="truncate text-sm font-semibold leading-tight">
                {activeFileName ?? "All documents"}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              aria-label="Export chat"
              onClick={handleExportChat}
              disabled={messages.length === 0}
              className={PILL}
            >
              <LuDownload aria-hidden="true" className="h-3.5 w-3.5 text-[#30b14f]" />
              <span className="hidden sm:inline">Export</span>
            </button>
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
            <ProfileButton />
            <Menu
              label="More options"
              triggerClassName={ICON_BUTTON}
              trigger={<LuEllipsis aria-hidden="true" className="h-5 w-5 text-[#0a84ff]" />}
              items={APP_LINKS}
            />
          </div>
        </header>

        <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-6 md:px-6">
          {messages.length === 0 ? (
            <div className="m-auto w-full max-w-xl text-center">
              <h2 className="text-[32px] font-bold leading-tight tracking-tight md:text-[40px]">
                What would you like to know?
              </h2>
              <p className="mt-3 text-[17px] text-[var(--label-2)]">
                Upload a PDF, DOCX, Markdown or text file, then ask a question or pick one below.
              </p>
              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                {(suggestedQuestions.length > 0 ? suggestedQuestions : STARTER_QUESTIONS).map(
                  (starter, i) => (
                    <button
                      key={starter}
                      type="button"
                      disabled={isUploading}
                      onClick={() => void askQuestion(starter)}
                      className={`rounded-[18px] bg-[var(--surface)] p-4 text-left text-sm leading-relaxed text-[var(--label)] transition duration-200 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-40 ${FOCUS_RING}`}
                    >
                      <span aria-hidden="true" className="mb-2 block text-xl">
                        {STARTER_ICONS[i % STARTER_ICONS.length]}
                      </span>
                      {starter}
                    </button>
                  )
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-6" aria-live="polite">
              {messages.map((message) =>
                message.role === "user" ? (
                  <div
                    key={message.id}
                    className="max-w-[80%] self-end whitespace-pre-wrap break-words rounded-[20px] rounded-br-md bg-[var(--accent)] px-4 py-2.5 text-[15px] leading-relaxed text-white"
                  >
                    {message.content}
                  </div>
                ) : (
                  <AssistantMessage
                    key={message.id}
                    message={message}
                    isSpeaking={isSpeaking && speakingMessageId === message.id}
                    onToggleSpeak={handleToggleSpeak}
                  />

                )
              )}
              {isAsking && (
                <div
                  role="status"
                  className="flex items-center gap-2.5 text-sm text-[var(--label-2)]"
                >
                  <Spinner />
                  <span className="animate-pulse">Searching document chunks...</span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className={`sticky bottom-0 z-10 shrink-0 px-4 pb-3 pt-3 md:px-6 ${FROSTED}`}>
          <form onSubmit={handleSubmit} className="mx-auto w-full max-w-3xl">
            <div className="flex items-end gap-2 rounded-[24px] border border-[var(--sep)] bg-[var(--raised)] p-1.5 transition focus-within:border-[var(--accent)]">
              <textarea
                ref={textareaRef}
                rows={1}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={handleKeyDown}
                aria-label="Question"
                placeholder={isListening ? "Listening..." : "Ask or tap the mic..."}
                className="max-h-[180px] min-w-0 flex-1 resize-none bg-transparent px-3 py-1 text-base leading-6 text-[var(--label)] placeholder:text-[var(--label-3)] focus:outline-none md:text-[15px]"
              />
              {isSpeaking && (
                <button
                  type="button"
                  onClick={() => {
                    stopSpeaking();
                    setIsSpeaking(false);
                  }}
                  aria-label="Stop speaking"
                  title="Stop speaking"
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--fill)] text-[var(--red)] transition hover:bg-[var(--fill-hover)] active:scale-90 ${FOCUS_RING}`}
                >
                  <LuSquare aria-hidden="true" className="h-3.5 w-3.5 fill-current" />
                </button>
              )}
              <button
                type="button"
                onClick={toggleListening}
                disabled={isAsking}
                aria-label={isListening ? "Stop listening" : "Ask by voice"}
                title={isListening ? "Stop listening" : "Ask by voice"}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition active:scale-90 disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING} ${isListening
                  ? "animate-pulse bg-red-600 text-white"
                  : "bg-[var(--fill)] text-[#0a84ff] hover:bg-[var(--fill-hover)]"
                  }`}
              >
                <LuMic aria-hidden="true" className="h-4 w-4" />
              </button>
              <button
                type="submit"
                aria-label="Send question"
                disabled={!question.trim() || isAsking}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white transition hover:bg-[var(--accent-hover)] active:scale-90 disabled:cursor-not-allowed disabled:bg-[var(--fill)] disabled:text-[var(--label-3)] ${FOCUS_RING}`}
              >
                <LuArrowUp aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-center text-xs text-[var(--label-3)]">
              Answers are grounded only in your uploaded documents.
            </p>
          </form>
        </div>
        <div ref={bottomRef} />
      </section>

      {previewDoc && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-sm">
          <div className="flex h-full w-full max-w-3xl flex-col overflow-hidden bg-[var(--bg)] shadow-[var(--shadow)] md:rounded-l-[20px]">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--sep)] px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{previewDoc.fileName}</p>
                {getExtension(previewDoc.fileName) === "pdf" && previewDoc.page && (
                  <p className="text-xs text-[var(--label-2)]">Page {previewDoc.page}</p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <a
                  href={`${previewDoc.url}#page=${previewDoc.page ?? 1}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={PILL}
                >
                  Open in new tab
                </a>
                <button
                  type="button"
                  aria-label="Close preview"
                  onClick={() => setPreviewDoc(null)}
                  className={ICON_BUTTON}
                >
                  <LuX aria-hidden="true" className="h-4 w-4 text-[#ff453a]" />
                </button>
              </div>
            </div>

            <DocumentPreview
              key={previewDoc.url}
              fileName={previewDoc.fileName}
              url={previewDoc.url}
              page={previewDoc.page}
            />
          </div>
        </div>
      )}
    </main>
  );
}