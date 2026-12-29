"use client";

import { ReactNode, useEffect, useRef, useState } from "react";
import { ChatMessage } from "@/interfaces/chat";
import { FOCUS_RING, ICONS, Icon } from "@/components/ui";

export function AssistantMessage({ message }: { message: ChatMessage }) {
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
              className={`mx-0.5 inline-flex items-center rounded-full border px-2 align-baseline text-xs font-medium leading-5 tabular-nums transition ${FOCUS_RING} ${
                !available
                  ? "cursor-default border-zinc-800 text-zinc-500"
                  : isOpen && activePage === page
                  ? "border-indigo-500 bg-indigo-500 text-white"
                  : "border-indigo-500/30 bg-indigo-500/10 text-indigo-300 hover:border-indigo-500 hover:bg-indigo-500/20"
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
        className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
      >
        {message.content}
      </div>
    );
  }

  const actionClass = `flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-100 ${FOCUS_RING}`;

  return (
    <article className="min-w-0">
      <div className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-zinc-100">
        {renderAnswer()}
      </div>

      <div className="-ml-2.5 mt-2 flex items-center gap-1">
        <button type="button" onClick={handleCopy} className={actionClass}>
          <Icon
            path={copied ? ICONS.check : ICONS.copy}
            className={`h-3.5 w-3.5 ${copied ? "text-emerald-400" : ""}`}
          />
          {copied ? "Copied" : "Copy"}
        </button>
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
            <span className="tabular-nums">Sources ({sources.length})</span>
            <Icon
              path={ICONS.chevron}
              className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`}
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
                className={`rounded-xl border p-3 transition ${
                  highlighted
                    ? "border-indigo-500 bg-indigo-500/10"
                    : "border-zinc-800 bg-zinc-900/60 hover:border-zinc-700"
                }`}
              >
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="truncate font-medium text-zinc-200" title={source.file_name}>
                    {source.file_name}
                  </span>
                  <span className="shrink-0 tabular-nums text-zinc-400">
                    Page {source.page_number}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-indigo-500"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                  <span className="w-12 text-right text-xs tabular-nums text-zinc-400">
                    {(source.similarity * 100).toFixed(1)}%
                  </span>
                </div>
                <p
                  className={`mt-2 break-words text-xs leading-relaxed text-zinc-400 ${
                    highlighted ? "whitespace-pre-wrap" : "line-clamp-3"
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
