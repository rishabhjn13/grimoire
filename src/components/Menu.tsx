"use client";

import { KeyboardEvent, ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FOCUS_RING, useTheme } from "@/components/ui";

export type MenuItem = {
  label: string;
  icon: ReactNode;
  onSelect?: () => void;
  href?: string;
  danger?: boolean;
  disabled?: boolean;
};

const WIDTH = 220;

// Popover on larger screens, iOS-style bottom sheet on phones.
export function Menu({
  label,
  trigger,
  triggerClassName,
  items,
}: {
  label: string;
  trigger: ReactNode;
  triggerClassName: string;
  items: MenuItem[];
}) {
  const { theme } = useTheme();
  const [position, setPosition] = useState<{ top: number; left: number; sheet: boolean } | null>(
    null
  );
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const isOpen = position !== null;

  const close = () => {
    setPosition(null);
    buttonRef.current?.focus();
  };

  const open = () => {
    const rect = buttonRef.current!.getBoundingClientRect();
    const height = items.length * 40 + 12;
    const below = rect.bottom + 6;
    setPosition({
      sheet: window.innerWidth < 640,
      top: below + height > window.innerHeight ? Math.max(8, rect.top - height - 6) : below,
      left: Math.max(8, Math.min(rect.right - WIDTH, window.innerWidth - WIDTH - 8)),
    });
  };

  useEffect(() => {
    if (!isOpen) return;
    panelRef.current?.querySelector<HTMLElement>("[role=menuitem]:not([aria-disabled=true])")?.focus();
    const dismiss = () => setPosition(null);
    window.addEventListener("resize", dismiss);
    return () => window.removeEventListener("resize", dismiss);
  }, [isOpen]);

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape" || e.key === "Tab") {
      e.preventDefault();
      close();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const nodes = Array.from(
      panelRef.current?.querySelectorAll<HTMLElement>("[role=menuitem]:not([aria-disabled=true])") ?? []
    );
    const current = nodes.indexOf(document.activeElement as HTMLElement);
    const step = e.key === "ArrowDown" ? 1 : -1;
    nodes[(current + step + nodes.length) % nodes.length]?.focus();
  };

  const itemClass = (item: MenuItem) =>
    `flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-[var(--fill)] max-sm:py-3 max-sm:text-base ${FOCUS_RING} ${
      item.danger ? "text-[var(--red)]" : "text-[var(--label)]"
    } ${item.disabled ? "pointer-events-none opacity-40" : ""}`;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => (isOpen ? close() : open())}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {position &&
        createPortal(
          // Portal keeps the menu from being clipped by the sidebar's scroll area
          <div data-theme={theme} className="fixed inset-0 z-[60]">
            <div
              aria-hidden="true"
              onClick={close}
              className={`absolute inset-0 ${position.sheet ? "bg-black/40" : ""}`}
            />
            <div
              ref={panelRef}
              role="menu"
              aria-label={label}
              onKeyDown={handleKeyDown}
              style={position.sheet ? undefined : { top: position.top, left: position.left, width: WIDTH }}
              className={`absolute border border-[var(--sep)] bg-[var(--raised)] p-1.5 text-[var(--label)] shadow-[var(--shadow)] ${
                position.sheet
                  ? "inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] rounded-2xl"
                  : "rounded-xl"
              }`}
            >
              {items.map((item) => {
                const content = (
                  <>
                    <span aria-hidden="true" className="flex text-base">
                      {item.icon}
                    </span>
                    {item.label}
                  </>
                );
                return item.href && !item.disabled ? (
                  <a
                    key={item.label}
                    role="menuitem"
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={close}
                    className={itemClass(item)}
                  >
                    {content}
                  </a>
                ) : (
                  <button
                    key={item.label}
                    type="button"
                    role="menuitem"
                    aria-disabled={item.disabled}
                    disabled={item.disabled}
                    onClick={() => {
                      close();
                      item.onSelect?.();
                    }}
                    className={itemClass(item)}
                  >
                    {content}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}