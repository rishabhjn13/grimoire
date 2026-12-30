"use client";

import { ReactNode, useEffect, useRef, useState } from "react";
import { ChatMessage } from "@/interfaces/chat";
import {
  LuCheck,
  LuChevronDown,
  LuCopy,
  LuLibrary,
  LuSquare,
  LuVolume2,
} from "react-icons/lu";
import { FOCUS_RING, FileIcon } from "@/components/ui";

type AssistantMessageProps = {
  message: ChatMessage;
  isSpeaking?: boolean;
  onToggleSpeak?: (message: ChatMessage) => void;
};

export function AssistantMessage({
  message,
  isSpeaking = false,
  onToggleSpeak,
}: AssistantMessageProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activePage, setActivePage] = useState<number | null>(null);
  const [jump, setJump] = useState(0);
  const [copied, setCopied] = useState(false);
  const firstMatchRef = useRef<HTMLLIElement>(null);
  const copyTimer = useRef<number | undefined>(undefined);

  const sources = message.sources ?? [];
  const firstMatchIndex = sources.findIndex((s) => s.page_number === activePage);

  useEffect(() => {
    if (jump > 0) {
      firstMatchRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [jump]);

  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  const showPage = (page: number) => {
    setIsOpen(true);
    setActivePage(page);
    setJump((n) => n + 1);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  // Handles [Page 2] as well as grouped forms such as [Page 2, Page 5].
  const renderAnswer = (): ReactNode[] =>
    message.content
      .split(/(\[Pages?\s+\d+(?:\s*,\s*(?:Page\s+)?\d+)*\])/gi)
      .map((part, i) => {
        if (i % 2 === 0) return part;
        return (part.match(/\d+/g) ?? []).map((value) => {
          const page = Number(value);
          const available = sources.some((s) => s.page_number === page);
          return (
            <button
              key={`${i}-${value}`}
              type="button"
              disabled={!available}
              onClick={() => showPage(page)}
              title={
                available ? `Show source from page ${page}` : "No source chunk for this page"
              }
              className={`mx-0.5 inline-flex items-center rounded-full px-2 align-baseline text-xs font-medium leading-5 tabular-nums transition ${FOCUS_RING} ${!available
                  ? "cursor-default bg-[var(--fill)] text-[var(--label-3)]"
                  : isOpen && activePage === page
                    ? "bg-[var(--accent)] text-white"
                    : "bg-[var(--tint)] text-[var(--link)] hover:brightness-125"
                }`}
            >
              Page {page}
            </button>
          );
        });
      });

  if (message.isError) {
    return (
      <div
        role="alert"
        className="rounded-2xl bg-[var(--red-tint)] px-4 py-3 text-sm text-[var(--red)]"
      >
        {message.content}
      </div>
    );
  }

  const actionClass = `flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[var(--label-2)] transition hover:bg-[var(--fill)] hover:text-[var(--label)] active:scale-95 ${FOCUS_RING}`;

  return (
    <article className="min-w-0">
      <div className="whitespace-pre-wrap break-words text-[17px] leading-relaxed text-[var(--label)]">
        {renderAnswer()}
      </div>

      <div className="-ml-3 mt-2 flex items-center gap-1">
        <button type="button" onClick={handleCopy} className={actionClass}>
          {copied ? (
            <LuCheck aria-hidden="true" className="h-3.5 w-3.5 text-[var(--green)]" />
          ) : (
            <LuCopy aria-hidden="true" className="h-3.5 w-3.5 text-[#0a84ff]" />
          )}
          {copied ? "Copied" : "Copy"}
        </button>

        {onToggleSpeak && message.content.trim() && (
          <button
            type="button"
            onClick={() => onToggleSpeak(message)}
            aria-label={isSpeaking ? "Stop reading message" : "Read message aloud"}
            aria-pressed={isSpeaking}
            className={`${actionClass} ${isSpeaking ? "text-[var(--red)]" : ""}`}
          >
            {isSpeaking ? (
              <LuSquare aria-hidden="true" className="h-3 w-3 fill-current text-[var(--red)]" />
            ) : (
              <LuVolume2 aria-hidden="true" className="h-3.5 w-3.5 text-[#30b14f]" />
            )}
            {isSpeaking ? "Stop" : "Listen"}
          </button>
        )}

        {sources.length > 0 && (
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => {
              setIsOpen((open) => !open);
              setActivePage(null);
            }}
            className={actionClass}
          >
            <LuLibrary aria-hidden="true" className="h-3.5 w-3.5 text-[#ff9f0a]" />
            <span className="tabular-nums">Sources ({sources.length})</span>
            <LuChevronDown
              aria-hidden="true"
              className={`h-3.5 w-3.5 text-[#bf5af2] transition-transform ${isOpen ? "rotate-180" : ""}`}
            />
          </button>
        )}
      </div>

      {isOpen && sources.length > 0 && (
        <ul className="mt-2 grid gap-2">
          {sources.map((source, i) => {
            const highlighted = source.page_number === activePage;
            const percent = Math.min(100, Math.max(0, source.similarity * 100));
            return (
              <li
                key={`${source.id}-${i}`}
                ref={i === firstMatchIndex ? firstMatchRef : undefined}
                className={`scroll-mb-40 scroll-mt-20 rounded-2xl border p-4 transition ${highlighted
                    ? "border-[var(--accent)] bg-[var(--tint)]"
                    : "border-transparent bg-[var(--surface)]"
                  }`}
              >
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <FileIcon fileName={source.file_name} className="h-3.5 w-3.5" />
                    <span
                      className="truncate font-semibold text-[var(--label)]"
                      title={source.file_name}
                    >
                      {source.file_name}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums text-[var(--label-2)]">
                    Page {source.page_number}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--fill)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent)]"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                  <span className="w-12 text-right text-xs tabular-nums text-[var(--label-2)]">
                    {(source.similarity * 100).toFixed(1)}%
                  </span>
                </div>
                <p
                  className={`mt-2 break-words text-[13px] leading-relaxed text-[var(--label-2)] ${highlighted ? "whitespace-pre-wrap" : "line-clamp-3"
                    }`}
                >
                  {source.content}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}
