import { useId, useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, RefObject } from "react";
import { useQuery } from "@tanstack/react-query";
import { Clock3, Dog, Flag, Gamepad2, Hand, Lightbulb, MapPin, Palette, Search, Shapes, Smile, Utensils } from "lucide-react";
import type { Emoji } from "../model/emoji-catalog";

const recentKey = "heshel:recent-comment-emoji";
const recentTitle = "Recently used";
const groupIcons = {
  [recentTitle]: Clock3,
  "Smileys & Emotion": Smile,
  "People & Body": Hand,
  "Skin Tones & Hair": Palette,
  "Animals & Nature": Dog,
  "Food & Drink": Utensils,
  "Travel & Places": MapPin,
  Activities: Gamepad2,
  Objects: Lightbulb,
  Symbols: Shapes,
  Flags: Flag,
};

const emojiButtonClass = "grid aspect-square min-w-0 touch-pan-y select-none place-items-center rounded-lg text-[1.5rem] leading-none hover:bg-gray-100 focus-visible:bg-red-50 dark:hover:bg-[#3a3b3c] dark:focus-visible:bg-red-950/40 [-webkit-touch-callout:none]";

function getRecentEmoji(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(recentKey) ?? "[]");
    return Array.isArray(saved) ? saved.filter((item) => typeof item === "string").slice(0, 8) : [];
  } catch {
    return [];
  }
}

interface EmojiPickerProps {
  inputRef: RefObject<HTMLInputElement | HTMLTextAreaElement | null>;
  value: string;
  onChange: (value: string) => void;
  align?: "start" | "end";
  disabled?: boolean;
}

interface ToneMenu {
  anchor: HTMLButtonElement;
  items: Emoji[];
}

interface EmojiPress {
  pointerId: number;
  x: number;
  y: number;
  timer: number;
}

export default function EmojiPicker({
  inputRef, value, onChange, align = "start", disabled,
}: EmojiPickerProps) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const tonePanel = useRef<HTMLDivElement>(null);
  const sections = useRef(new Map<string, HTMLElement>());
  const focusSearch = useRef(false);
  const press = useRef<EmojiPress | null>(null);
  const heldButton = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [recent, setRecent] = useState(getRecentEmoji);
  const [activeSection, setActiveSection] = useState("");
  const [toneMenu, setToneMenu] = useState<ToneMenu | null>(null);
  const catalog = useQuery({
    queryKey: ["emojiCatalog"],
    queryFn: () => import("../model/emoji-catalog"),
    enabled: open,
    staleTime: Infinity,
  });
  const query = search.trim();
  const groups = catalog.data?.emojiGroups ?? [];
  const matches = open && query ? catalog.data?.searchEmojis(query) : undefined;
  const recentItems = recent.flatMap((symbol) => {
    const emoji = catalog.data?.emojiBySymbol.get(symbol);
    return emoji ? [emoji] : [];
  });
  const browseSections = recentItems.length ? [{ title: recentTitle, items: recentItems }, ...groups] : groups;

  const cancelPress = (pointerId?: number) => {
    if (press.current && (pointerId === undefined || pointerId === press.current.pointerId)) {
      window.clearTimeout(press.current.timer);
      press.current = null;
    }
  };

  useLayoutEffect(() => {
    const picker = panel.current;
    const anchor = trigger.current;
    if (!open || !picker || !anchor) return;
    picker.showPopover();
    const position = (event?: Event) => {
      if (event?.target instanceof Node && picker.contains(event.target)) return;
      const rect = anchor.getBoundingClientRect();
      const viewport = window.visualViewport;
      const top = viewport?.offsetTop ?? 0;
      const bottom = top + (viewport?.height ?? window.innerHeight);
      const above = rect.top - top - 16;
      const below = bottom - rect.bottom - 16;
      const opensUp = above >= 360 || above >= below;
      picker.style.maxHeight = `${Math.max(0, opensUp ? above : below)}px`;
      const left = align === "end" ? rect.right - picker.offsetWidth : rect.left;
      picker.style.left = `${Math.max(8, Math.min(left, window.innerWidth - picker.offsetWidth - 8))}px`;
      picker.style.top = `${opensUp ? rect.top - picker.offsetHeight - 8 : rect.bottom + 8}px`;
    };
    position();
    const observer = new ResizeObserver(() => position());
    observer.observe(picker);
    if (focusSearch.current) searchInput.current?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !picker.contains(event.target) && !anchor.contains(event.target)) {
        setToneMenu(null);
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", position);
    window.visualViewport?.addEventListener("resize", position);
    window.visualViewport?.addEventListener("scroll", position);
    window.addEventListener("scroll", position, true);
    return () => {
      cancelPress();
      heldButton.current = null;
      observer.disconnect();
      picker.hidePopover();
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", position);
      window.visualViewport?.removeEventListener("resize", position);
      window.visualViewport?.removeEventListener("scroll", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [align, open]);

  useLayoutEffect(() => {
    const menu = tonePanel.current;
    const picker = panel.current;
    const scroll = scrollArea.current;
    if (!toneMenu || !menu || !picker || !scroll) return;
    const rect = toneMenu.anchor.getBoundingClientRect();
    const bounds = picker.getBoundingClientRect();
    const area = scroll.getBoundingClientRect();
    menu.style.maxHeight = `${area.height}px`;
    const height = menu.offsetHeight;
    const top = rect.bottom + height + 4 <= area.bottom
      ? rect.bottom + 4
      : Math.max(area.top, rect.top - height - 4);
    const left = rect.left + (rect.width - menu.offsetWidth) / 2;
    menu.style.top = `${top - bounds.top}px`;
    menu.style.left = `${Math.max(6, Math.min(left - bounds.left, bounds.width - menu.offsetWidth - 6))}px`;
    menu.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  }, [toneMenu]);

  const select = (symbol: string) => {
    const next = [symbol, ...recent.filter((emoji) => emoji !== symbol)].slice(0, 8);
    setRecent(next);
    try { localStorage.setItem(recentKey, JSON.stringify(next)); } catch { /* Storage is optional. */ }
    setToneMenu(null);
    setOpen(false);
    const input = inputRef.current;
    const start = input?.selectionStart ?? value.length;
    const end = input?.selectionEnd ?? start;
    onChange(value.slice(0, start) + symbol + value.slice(end));
    requestAnimationFrame(() => {
      if (!input?.isConnected) return;
      input.focus({ preventScroll: true });
      const caret = start + symbol.length;
      input.setSelectionRange(caret, caret);
    });
  };

  const startPress = (event: ReactPointerEvent<HTMLButtonElement>, items?: Emoji[]) => {
    if (!event.isPrimary || event.button !== 0) return;
    cancelPress();
    heldButton.current = null;
    if (!items) return;
    const anchor = event.currentTarget;
    press.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      timer: window.setTimeout(() => {
        press.current = null;
        heldButton.current = anchor;
        setToneMenu({ anchor, items });
      }, 450),
    };
  };

  const handleScroll = () => {
    const area = scrollArea.current;
    if (!area) return;
    cancelPress();
    setToneMenu(null);
    const top = area.getBoundingClientRect().top;
    let current = browseSections[0]?.title;
    for (const { title } of browseSections) {
      if (sections.current.get(title)?.getBoundingClientRect().top <= top + 12) current = title;
      else break;
    }
    setActiveSection(current ?? "");
  };

  const jumpTo = (title: string, keyboard: boolean) => {
    const section = sections.current.get(title);
    const area = scrollArea.current;
    if (!section || !area) return;
    setToneMenu(null);
    area.scrollTop += section.getBoundingClientRect().top - area.getBoundingClientRect().top;
    setActiveSection(title);
    if (keyboard) section.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  };

  const renderGrid = (items: Emoji[], title?: string) => (
    <div className="grid grid-cols-8 gap-px">
      {items.map(({ symbol, label }) => {
        const tones = catalog.data?.emojiSkinTones(symbol);
        const expanded = toneMenu?.anchor.dataset.emoji === symbol && toneMenu?.anchor.dataset.section === title;
        return (
          <button
            key={symbol}
            type="button"
            aria-label={label}
            aria-haspopup={tones ? "dialog" : undefined}
            aria-expanded={tones ? expanded : undefined}
            aria-controls={expanded ? `${id}-tones` : undefined}
            aria-keyshortcuts={tones ? "ArrowDown" : undefined}
            data-emoji={symbol}
            data-section={title}
            title={tones ? `${label} · Hold for skin tones` : label}
            onPointerDown={(event) => startPress(event, tones)}
            onPointerMove={(event) => {
              const start = press.current;
              if (start?.pointerId === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 9) cancelPress(event.pointerId);
            }}
            onPointerUp={(event) => cancelPress(event.pointerId)}
            onPointerCancel={(event) => cancelPress(event.pointerId)}
            onPointerLeave={(event) => cancelPress(event.pointerId)}
            onContextMenu={(event) => {
              if (!tones) return;
              event.preventDefault();
              cancelPress();
              if (event.button === 0) heldButton.current = event.currentTarget;
              setToneMenu({ anchor: event.currentTarget, items: tones });
            }}
            onKeyDown={(event) => {
              if (!tones || event.key !== "ArrowDown") return;
              event.preventDefault();
              setToneMenu({ anchor: event.currentTarget, items: tones });
            }}
            onClick={(event) => {
              if (heldButton.current === event.currentTarget) {
                heldButton.current = null;
                return;
              }
              select(symbol);
            }}
            className={emojiButtonClass}
          >{symbol}</button>
        );
      })}
    </div>
  );

  return (
    <>
      <button
        type="button"
        ref={trigger}
        aria-label="Add emoji"
        aria-controls={id}
        aria-expanded={open}
        title="Add emoji"
        disabled={disabled}
        onClick={(event) => {
          if (!open) {
            setSearch("");
            setRecent(getRecentEmoji());
            setActiveSection("");
          }
          setToneMenu(null);
          focusSearch.current = event.detail === 0 || window.matchMedia("(pointer: fine)").matches;
          setOpen(!open);
        }}
        className="grid size-9 place-items-center rounded-lg text-gray-600 hover:bg-gray-200 focus-visible:bg-gray-200 disabled:opacity-50 dark:text-gray-300 dark:hover:bg-[#3a3b3c] dark:focus-visible:bg-[#3a3b3c]"
      >
        <Smile size={19} aria-hidden="true" />
      </button>
      <div
        ref={panel}
        id={id}
        role="group"
        aria-label="Emoji picker"
        popover="manual"
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.target === searchInput.current) event.preventDefault();
          if (event.key !== "Escape") return;
          event.preventDefault();
          event.stopPropagation();
          if (toneMenu) {
            toneMenu.anchor.focus({ preventScroll: true });
            heldButton.current = null;
            setToneMenu(null);
          } else {
            setOpen(false);
            trigger.current?.focus({ preventScroll: true });
          }
        }}
        className="fixed inset-auto m-0 w-[23rem] max-w-[calc(100vw-1rem)] overflow-hidden rounded-2xl border border-gray-200 bg-white p-0 text-gray-900 shadow-xl dark:border-gray-700 dark:bg-[#242526] dark:text-gray-100"
      >
        <div className="flex max-h-[inherit] flex-col">
          <label className="mx-3 mt-3 mb-2 flex shrink-0 items-center gap-2 rounded-xl border border-transparent bg-gray-100 px-3 focus-within:border-red-300 dark:bg-[#3a3b3c]">
            <Search size={17} aria-hidden="true" className="shrink-0 text-gray-500 dark:text-gray-400" />
            <input
              ref={searchInput}
              type="search"
              aria-label="Search emoji"
              placeholder="Search emoji"
              value={search}
              onFocus={() => setToneMenu(null)}
              onChange={(event) => {
                setSearch(event.target.value);
                setActiveSection("");
                if (scrollArea.current) scrollArea.current.scrollTop = 0;
              }}
              className="min-h-9 w-full bg-transparent text-sm focus-visible:outline-none"
            />
          </label>
          {open && catalog.isPending && (
            <p role="status" className="px-3 py-3 text-sm text-gray-500 dark:text-gray-400">Loading emojis…</p>
          )}
          {open && catalog.isError && (
            <button type="button" className="px-3 py-3 text-sm font-semibold" onClick={() => void catalog.refetch()}>
              Couldn’t load emojis. Try again
            </button>
          )}
          {open && groups.length > 0 && (
            <>
              {!query && (
                <div role="group" aria-label="Emoji categories" className="order-last flex shrink-0 border-t border-gray-200 px-1 dark:border-gray-700">
                  {browseSections.map(({ title }) => {
                    const Icon = groupIcons[title] ?? Smile;
                    const active = title === (activeSection || browseSections[0]?.title);
                    return (
                      <button
                        key={title}
                        type="button"
                        aria-label={title}
                        title={title}
                        aria-current={active ? "true" : undefined}
                        onClick={(event) => jumpTo(title, event.detail === 0)}
                        className={`grid h-10 min-w-0 flex-1 place-items-center border-b-2 transition-colors hover:bg-gray-100 dark:hover:bg-[#3a3b3c] ${active ? "border-[#e02f21] text-[#e02f21]" : "border-transparent text-gray-500 dark:text-gray-400"}`}
                      ><Icon size={16} aria-hidden="true" /></button>
                    );
                  })}
                </div>
              )}
              <div ref={scrollArea} aria-label={query ? "Emoji search results" : "All emojis"}
                onScroll={handleScroll} className="min-h-0 max-h-[min(19rem,42dvh)] space-y-3 overflow-y-auto overscroll-contain px-2.5 pb-2">
                {query ? (
                  matches?.length ? renderGrid(matches) : <p className="px-1 py-3 text-sm text-gray-500 dark:text-gray-400">No matching emoji</p>
                ) : browseSections.map(({ title, items }) => (
                  <section key={title} aria-label={title} ref={(node) => {
                    if (node) sections.current.set(title, node);
                    else sections.current.delete(title);
                  }}>
                    <h3 className="px-1 pb-1 text-xs font-semibold text-gray-500 dark:text-gray-400">{title}</h3>
                    {renderGrid(items, title)}
                  </section>
                ))}
              </div>
            </>
          )}
        </div>
        {toneMenu && (
          <div
            ref={tonePanel}
            id={`${id}-tones`}
            role="dialog"
            aria-label={`Skin tones for ${toneMenu.items[0].label}`}
            className="absolute z-10 grid w-max max-w-[calc(100%-0.75rem)] grid-cols-6 gap-0.5 overflow-y-auto rounded-xl border border-gray-200 bg-white p-1 shadow-lg dark:border-gray-700 dark:bg-[#313233]"
          >
            {toneMenu.items.map(({ symbol, label }) => (
              <button
                key={symbol}
                type="button"
                aria-label={label}
                title={label}
                onClick={() => select(symbol)}
                className={`${emojiButtonClass} w-9 sm:w-10`}
              >{symbol}</button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
