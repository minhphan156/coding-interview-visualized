"use client";

import { useEffect, useRef, type MouseEvent } from "react";

type ApiScenarioNavProps = {
  items: { id: string; title: string }[];
  activeId: string | null;
  onSelect: (id: string) => void;
};

export function ApiScenarioNav({ items, activeId, onSelect }: ApiScenarioNavProps) {
  const currentLink = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const link = currentLink.current;
    const nav = link?.closest<HTMLElement>('nav[aria-label="Curriculum"]');
    if (!link || !nav || nav.clientHeight === 0) return;
    const item = link.getBoundingClientRect();
    const viewport = nav.getBoundingClientRect();
    if (item.bottom > viewport.bottom) nav.scrollTop += item.top - viewport.top - 104;
    if (item.top < viewport.top) nav.scrollTop -= viewport.top - item.top + 12;
  }, [activeId]);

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
    <ul className="mt-1 ml-[30px] min-w-0 border-l border-white/10 py-1 pl-2 space-y-1">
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
  );
}
