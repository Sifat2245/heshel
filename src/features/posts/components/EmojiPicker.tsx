import { useId, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { Search, Smile } from "lucide-react";

const emojiGroups = [
  {
    title: "Smileys",
    items: [
      ["😀", "Grinning"], ["😄", "Happy"], ["😁", "Grin"], ["😂", "Tears of joy laugh"],
      ["🤣", "Rolling laugh"], ["😊", "Blush smile"], ["🥰", "Smiling with hearts"], ["😍", "Heart eyes love"],
      ["😘", "Blowing a kiss"], ["😋", "Yum delicious"], ["😎", "Cool sunglasses"], ["🤩", "Star struck"],
      ["😮", "Surprised wow"], ["🤔", "Thinking"], ["🥹", "Holding back tears"], ["😭", "Crying sad"],
      ["😅", "Nervous laugh"], ["😉", "Wink"], ["😌", "Relieved"], ["🤤", "Drooling hungry"],
      ["🥳", "Party celebration"], ["🙃", "Upside down"], ["😇", "Angel halo"], ["😠", "Angry"],
    ],
  },
  {
    title: "Gestures and hearts",
    items: [
      ["👍", "Thumbs up like"], ["👎", "Thumbs down"], ["👏", "Clapping"], ["🙌", "Raised hands"],
      ["🙏", "Thanks prayer"], ["🤝", "Handshake"], ["✌️", "Peace"], ["👌", "OK perfect"],
      ["💪", "Strong"], ["👋", "Wave hello"], ["🫶", "Heart hands"], ["❤️", "Red heart love"],
      ["💛", "Yellow heart"], ["💚", "Green heart"], ["💙", "Blue heart"], ["💕", "Two hearts"],
    ],
  },
  {
    title: "Food and celebrations",
    items: [
      ["🍚", "Rice"], ["🍛", "Curry rice"], ["🍜", "Noodles ramen"], ["🍗", "Chicken"],
      ["🍕", "Pizza"], ["🥗", "Salad"], ["🌶️", "Chili spicy"], ["🍋", "Lemon"],
      ["🍰", "Cake"], ["🍪", "Cookie"], ["🍫", "Chocolate"], ["☕", "Coffee tea"],
      ["🍴", "Fork knife"], ["🧑‍🍳", "Cook chef"], ["🔥", "Fire hot"], ["✨", "Sparkles"],
      ["🎉", "Party popper"], ["🎂", "Birthday cake"], ["💯", "Hundred perfect"], ["⭐", "Star"],
    ],
  },
];
const emojiBySymbol = new Map(emojiGroups.flatMap(({ items }) => items.map(([symbol, label]) => [symbol, label])));
const recentKey = "heshel:recent-comment-emoji";

function getRecentEmoji(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(recentKey) ?? "[]");
    return Array.isArray(saved) ? saved.filter((item) => typeof item === "string" && emojiBySymbol.has(item)).slice(0, 8) : [];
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

export default function EmojiPicker({
  inputRef, value, onChange, align = "start", disabled,
}: EmojiPickerProps) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const focusSearch = useRef(false);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [recent, setRecent] = useState(getRecentEmoji);
  const query = search.trim().toLowerCase();

  useLayoutEffect(() => {
    const picker = panel.current;
    const anchor = trigger.current;
    if (!open || !picker || !anchor) return;
    picker.showPopover();
    const position = () => {
      const rect = anchor.getBoundingClientRect();
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
      const viewportTop = window.visualViewport?.offsetTop ?? 0;
      const below = rect.bottom + 8;
      const above = rect.top - picker.offsetHeight - 8;
      const left = align === "end" ? rect.right - picker.offsetWidth : rect.left;
      picker.style.left = `${Math.max(8, Math.min(left, window.innerWidth - picker.offsetWidth - 8))}px`;
      picker.style.top = `${Math.max(viewportTop + 8, Math.min(
        above >= viewportTop + 8 ? above : below,
        viewportTop + viewportHeight - picker.offsetHeight - 8,
      ))}px`;
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(picker);
    if (focusSearch.current) searchInput.current?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !picker.contains(event.target) && !anchor.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", position);
    window.visualViewport?.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      observer.disconnect();
      picker.hidePopover();
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", position);
      window.visualViewport?.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [align, open]);

  const select = (symbol: string) => {
    const next = [symbol, ...recent.filter((emoji) => emoji !== symbol)].slice(0, 8);
    setRecent(next);
    try { localStorage.setItem(recentKey, JSON.stringify(next)); } catch { /* Storage is optional. */ }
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
  const visibleGroups = emojiGroups.map(({ title, items }) => ({
    title,
    items: items.filter(([symbol, label]) => symbol.includes(query) || label.toLowerCase().includes(query)),
  })).filter(({ items }) => items.length > 0);
  if (!query && recent.length) visibleGroups.unshift({
    title: "Recently used",
    items: recent.map((symbol) => [symbol, emojiBySymbol.get(symbol)!]),
  });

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
          }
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
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            trigger.current?.focus({ preventScroll: true });
          }
        }}
        className="fixed inset-auto m-0 w-80 max-w-[calc(100vw-1rem)] rounded-2xl border border-gray-200 bg-white p-2.5 text-gray-900 shadow-xl dark:border-gray-700 dark:bg-[#242526] dark:text-gray-100"
      >
        <div className="flex items-center gap-2 rounded-xl bg-gray-100 px-2.5 dark:bg-[#3a3b3c]">
          <Search size={16} aria-hidden="true" className="shrink-0 text-gray-500 dark:text-gray-400" />
          <input
            ref={searchInput}
            type="search"
            aria-label="Search emoji"
            placeholder="Search emoji"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="min-h-9 w-full bg-transparent text-sm"
          />
        </div>
        <div className="mt-2 max-h-[min(16rem,40dvh)] space-y-2 overflow-y-auto overscroll-contain">
          {visibleGroups.length ? visibleGroups.map(({ title, items }) => (
            <div key={title}>
              <p className="px-1 pb-1 text-xs font-semibold text-gray-500 dark:text-gray-400">{title}</p>
              <div className="grid grid-cols-8">
                {items.map(([symbol, label]) => (
                  <button
                    key={symbol}
                    type="button"
                    aria-label={label}
                    title={label}
                    onClick={() => select(symbol)}
                    className="aspect-square min-w-0 rounded-lg text-xl hover:bg-gray-100 dark:hover:bg-[#3a3b3c]"
                  >{symbol}</button>
                ))}
              </div>
            </div>
          )) : <p className="px-2 py-3 text-sm text-gray-500 dark:text-gray-400">No matching emoji</p>}
        </div>
      </div>
    </>
  );
}
