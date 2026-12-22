"use client";

import { useEffect, useRef, type MouseEvent } from "react";
import { ChevronDown, PanelLeftClose, PanelLeftOpen } from "lucide-react";

type ApiScenarioNavProps = {
  items: { id: string; title: string }[];
  activeId: string | null;
  expanded: boolean;
  controlsId: string;
  onToggle: () => void;
  onSelect: (id: string) => void;
};

export function ApiScenarioNav({
  items,
  activeId,
  expanded,
  controlsId,
  onToggle,
  onSelect,
}: ApiScenarioNavProps) {
  const currentLink = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const link = currentLink.current;
    const nav = link?.closest<HTMLElement>('nav[aria-label="Curriculum"]');
    if (!expanded || !link || !nav || nav.clientHeight === 0) return;
    const item = link.getBoundingClientRect();
    const viewport = nav.getBoundingClientRect();
    if (item.bottom > viewport.bottom) nav.scrollTop += item.top - viewport.top - 104;
    if (item.top < viewport.top) nav.scrollTop -= viewport.top - item.top + 12;
  }, [activeId, expanded]);

  function handleClick(event: MouseEvent<HTMLAnchorElement>, id: string) {
    const isPlainClick =
      event.button === 0 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey;

    if (isPlainClick) {
      event.preventDefault();
      onSelect(id);
    }
  }

  return (
    <div className="mt-1 ml-[30px] min-w-0 border-l border-white/10 pl-2">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={controlsId}
        onClick={onToggle}
        className="sticky top-0 z-10 flex min-h-10 w-full min-w-0 items-center gap-2 rounded-md bg-zinc-950 px-3 py-2 text-left text-sm font-medium text-zinc-300 hover:bg-zinc-900 hover:text-white focus-visible:outline-2 focus-visible:outline-violet-400"
      >
        <span className="min-w-0 flex-1 break-words">API scenarios</span>
        <ChevronDown
          aria-hidden="true"
          size={16}
          className={`shrink-0 motion-safe:transition-transform ${expanded ? "" : "-rotate-90"}`}
        />
      </button>

      <ul id={controlsId} hidden={!expanded} className="mt-1 min-w-0 space-y-1">
        {items.map((item) => {
          const isActive = item.id === activeId;

          return (
            <li key={item.id} className="min-w-0">
              <a
                ref={isActive ? currentLink : undefined}
                href={`#${item.id}`}
                aria-current={isActive ? "location" : undefined}
                onClick={(event) => handleClick(event, item.id)}
                className={`flex min-h-10 w-full min-w-0 items-center rounded-md px-2 py-1.5 text-[13px] leading-snug break-words focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                  isActive
                    ? "bg-violet-500/15 text-violet-200 ring-1 ring-inset ring-violet-400/30"
                    : "text-slate-400 hover:bg-slate-800 hover:text-slate-50"
                }`}
              >
                {item.title}
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type ApiSidebarToggleProps = {
  minimized: boolean;
  onToggle: () => void;
  controlsId: string;
};

export function ApiSidebarToggle({
  minimized,
  onToggle,
  controlsId,
}: ApiSidebarToggleProps) {
  const label = minimized ? "Restore sidebar" : "Minimize sidebar";
  const Icon = minimized ? PanelLeftOpen : PanelLeftClose;

  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={!minimized}
      aria-controls={controlsId}
      onClick={onToggle}
      className="flex size-11 shrink-0 items-center justify-center rounded-lg text-zinc-300 hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-violet-400"
    >
      <Icon aria-hidden="true" size={18} className="shrink-0" />
    </button>
  );
}
