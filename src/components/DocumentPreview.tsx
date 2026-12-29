"use client";

import { useEffect, useState } from "react";
import { FileIcon, Spinner, getExtension } from "@/components/ui";

export function DocumentPreview({
  fileName,
  url,
  page = 1,
}: {
  fileName: string;
  url: string;
  page?: number;
}) {
  const type = getExtension(fileName);
  const isText = type === "txt" || type === "md";
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!isText) return;
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.text();
      })
      .then(setText)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [isText, url]);

  if (type === "pdf") {
    return (
      <iframe
        src={`${url}#page=${page}`}
        title={fileName}
        className="w-full flex-1 bg-[var(--surface)]"
      />
    );
  }

  if (isText && !failed) {
    return text === null ? (
      <div className="flex flex-1 items-center justify-center text-[var(--label-2)]">
        <Spinner />
      </div>
    ) : (
      <pre className="flex-1 overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-[13px] leading-relaxed">
        {text}
      </pre>
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <FileIcon fileName={fileName} className="h-12 w-12" />
      <p className="text-sm text-[var(--label-2)]">
        Preview isn&apos;t available for this file.
      </p>
      <a href={url} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-[var(--link)]">
        Open or download
      </a>
    </div>
  );
}