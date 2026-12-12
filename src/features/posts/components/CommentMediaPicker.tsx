import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Search } from "lucide-react";
import { SkeletonLine } from "../../../components/ui/Skeleton";
import {
  hasProvider, searchCommentMedia, trackGiphy,
  type BrowserMediaConfig, type CommentMediaProvider, type MediaItem, type SelectedMedia,
} from "../api/comment-media.api";

export function MediaAttribution({ provider }: { provider: CommentMediaProvider }) {
  if (provider === "KLIPY") {
    return <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">Powered by KLIPY</span>;
  }
  return (
    <span className="inline-flex">
      <img src="/brands/powered-by-giphy-light.png" alt="Powered by GIPHY" className="w-28 dark:hidden" />
      <img src="/brands/powered-by-giphy-dark.png" alt="Powered by GIPHY" className="hidden w-28 dark:block" />
    </span>
  );
}

interface Props {
  id: string;
  anchorRef: RefObject<HTMLButtonElement | null>;
  focusSearch: boolean;
  provider: CommentMediaProvider;
  config: BrowserMediaConfig | null | undefined;
  configLoading: boolean;
  configError: boolean;
  retryConfig: () => void;
  onClose: () => void;
  onSelect: (item: SelectedMedia) => void;
}

// Assign each result once by estimated height so appended pages keep earlier tiles in place.
function gifColumns(items: MediaItem[]) {
  const columns: [MediaItem[], MediaItem[]] = [[], []];
  const heights = [0, 0];
  for (const item of items) {
    const column = heights[0] <= heights[1] ? 0 : 1;
    columns[column].push(item);
    heights[column] += 1 / (item.aspectRatio ?? 1.3) + 0.04;
  }
  return columns;
}

const stickerCategories = [
  ["Happy", "😄"], ["Love", "💖"], ["Sad", "😢"], ["Food", "🍜"],
  ["Celebration", "🎉"], ["Animals", "🐱"], ["Sleepy", "😴"], ["Surprised", "😮"],
];

export default function CommentMediaPicker({
  id, anchorRef, focusSearch, provider, config, configLoading, configError, retryConfig, onClose, onSelect,
}: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState("");
  const [trending, setTrending] = useState(false);
  const [cursor, setCursor] = useState<number | null>(null);
  const [results, setResults] = useState<{ query: string; items: MediaItem[]; next: number | null }>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const query = search.trim();
  const isGif = provider === "GIPHY";
  const providerName = provider === "GIPHY" ? "GIPHY" : "KLIPY";
  const enabled = Boolean(config && hasProvider(config, provider));
  const showCategories = !isGif && !query && !trending;
  const current = results?.query === query ? results : undefined;

  useLayoutEffect(() => {
    const panel = panelRef.current;
    const anchor = anchorRef.current;
    if (!panel || !anchor) return;
    panel.showPopover();

    const position = (event?: Event) => {
      if (event?.target instanceof Node && panel.contains(event.target)) return;
      const rect = anchor.getBoundingClientRect();
      const viewport = window.visualViewport;
      const top = viewport?.offsetTop ?? 0;
      const bottom = top + (viewport?.height ?? window.innerHeight);
      const above = rect.top - top - 16;
      const below = bottom - rect.bottom - 16;
      const opensUp = above >= 280 || above >= below;
      panel.style.maxHeight = `${Math.max(0, opensUp ? above : below)}px`;
      const left = rect.left + (rect.width - panel.offsetWidth) / 2;
      panel.style.left = `${Math.max(8, Math.min(left, window.innerWidth - panel.offsetWidth - 8))}px`;
      panel.style.top = `${opensUp ? rect.top - panel.offsetHeight - 8 : rect.bottom + 8}px`;
    };
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !panel.contains(event.target) && !anchor.contains(event.target)) onClose();
    };

    position();
    const observer = new ResizeObserver(() => position());
    observer.observe(panel);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    window.visualViewport?.addEventListener("resize", position);
    window.visualViewport?.addEventListener("scroll", position);
    return () => {
      observer.disconnect();
      panel.hidePopover();
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      window.visualViewport?.removeEventListener("resize", position);
      window.visualViewport?.removeEventListener("scroll", position);
    };
  }, [anchorRef, onClose]);

  useEffect(() => {
    if (enabled && focusSearch) searchRef.current?.focus({ preventScroll: true });
  }, [enabled, focusSearch]);

  const changeSearch = (value: string) => {
    setSearch(value);
    if (value.trim() === query) return;
    setResults(undefined);
    setError("");
    setLoading(true);
    setCursor(null);
    resultsRef.current?.scrollTo({ top: 0 });
  };

  useEffect(() => {
    if (!config || !hasProvider(config, provider) || showCategories) return;
    const request = new AbortController();
    setLoading(true);
    setError("");
    const timer = window.setTimeout(() => {
      void searchCommentMedia(provider, config, query, cursor, request.signal)
        .then((page) => {
          if (request.signal.aborted) return;
          setResults((previous) => {
            const existing = cursor !== null && previous?.query === query ? previous.items : [];
            const seen = new Set(existing.map(({ id }) => id));
            return { query, items: [...existing, ...page.items.filter(({ id }) => !seen.has(id))], next: page.next };
          });
        })
        .catch((error: unknown) => {
          if (!request.signal.aborted) setError(error instanceof Error ? error.message : "Couldn’t load media.");
        })
        .finally(() => {
          if (!request.signal.aborted) setLoading(false);
        });
    }, cursor === null && query ? 350 : 0);
    return () => {
      window.clearTimeout(timer);
      request.abort();
    };
  }, [attempt, config, cursor, provider, query, showCategories]);

  const next = current?.next;
  const canLoadMore = enabled && !showCategories && next != null && next !== cursor && !error && !loading;

  useEffect(() => {
    const root = resultsRef.current;
    const target = moreRef.current;
    if (!canLoadMore || !root || !target) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        observer.disconnect();
        setCursor(next);
      }
    }, { root, rootMargin: "0px 0px 120px" });
    observer.observe(target);
    return () => observer.disconnect();
  }, [canLoadMore, next]);

  const renderItem = (item: MediaItem) => (
    <button
      key={item.id}
      type="button"
      aria-label={item.title}
      className={`block w-full overflow-hidden rounded-lg bg-gray-100 hover:ring-2 hover:ring-inset hover:ring-[#e02f21] dark:bg-[#3a3b3c] ${isGif ? "" : "aspect-square"}`}
      style={isGif ? { aspectRatio: item.aspectRatio ?? 1.3 } : undefined}
      onClick={() => {
        if (isGif && config) trackGiphy(item, "onclick", config);
        onSelect({ ...item, query });
      }}
    >
      <img
        src={item.previewUrl}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        className={`size-full ${isGif ? "object-cover" : "object-contain"}`}
        onLoad={() => {
          if (isGif && config) trackGiphy(item, "onload", config);
        }}
      />
    </button>
  );

  return (
    <div
      ref={panelRef}
      id={id}
      popover="manual"
      role="group"
      aria-label={isGif ? "GIF picker" : "Sticker picker"}
      className="fixed inset-auto m-0 w-80 max-w-[calc(100vw-1rem)] overflow-hidden rounded-2xl border border-gray-200 bg-white p-0 text-gray-900 shadow-xl dark:border-gray-700 dark:bg-[#242526] dark:text-gray-100"
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target === searchRef.current) event.preventDefault();
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onClose();
          anchorRef.current?.focus({ preventScroll: true });
        }
      }}
    >
      <div className="flex max-h-[inherit] flex-col gap-2 p-2.5">
        <label className="flex shrink-0 items-center gap-2 rounded-xl border border-transparent bg-gray-100 px-2.5 focus-within:border-red-300 dark:bg-[#3a3b3c]">
          <Search size={17} className="shrink-0 text-gray-500" aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            aria-label={`Search ${providerName}`}
            placeholder={isGif ? "Search GIFs" : "Search KLIPY"}
            maxLength={50}
            value={search}
            disabled={!enabled}
            className="min-h-9 w-full bg-transparent text-sm focus-visible:outline-none"
            onChange={(event) => changeSearch(event.target.value)}
          />
        </label>
        <div ref={resultsRef} aria-label={isGif ? "GIF results" : "Sticker results"} className="min-h-0 max-h-72 overflow-y-auto overscroll-contain">
          {enabled && showCategories && (
            <div className="space-y-2 p-1">
              <div className="grid grid-cols-2 gap-1.5">
                {stickerCategories.map(([category, emoji]) => (
                  <button key={category} type="button" onClick={() => changeSearch(category)}
                    className="flex items-center gap-1.5 rounded-lg bg-red-50 px-2 py-2 text-left text-sm font-semibold hover:bg-red-100 dark:bg-red-950/30 dark:hover:bg-red-900/40"
                  ><span aria-hidden="true">{emoji}</span>{category}</button>
                ))}
              </div>
              <button type="button" className="w-full rounded-lg py-2 text-sm font-semibold text-[#e02f21] hover:bg-gray-100 dark:hover:bg-[#3a3b3c]"
                onClick={() => setTrending(true)}>Trending stickers</button>
            </div>
          )}
          {!isGif && trending && !query && (
            <button type="button" onClick={() => { setTrending(false); setCursor(null); }}
              className="mb-2 text-sm font-semibold text-[#e02f21]">Sticker categories</button>
          )}
          {!showCategories && Boolean(current?.items.length) && (
            isGif ? (
              <div className="grid grid-cols-2 gap-1.5">
                {gifColumns(current.items).map((column, index) => (
                  <div key={index} className="flex min-w-0 flex-col gap-1.5">{column.map(renderItem)}</div>
                ))}
              </div>
            ) : <div className="grid grid-cols-3 gap-1.5">{current.items.map(renderItem)}</div>
          )}
          {(configLoading || (enabled && loading && !showCategories)) && (
            <div role="status" aria-label="Loading media" className="mt-2 grid grid-cols-3 gap-2">
              {Array.from({ length: 6 }, (_, index) => <SkeletonLine key={index} className="aspect-square rounded-lg" />)}
            </div>
          )}
          {configError || error ? (
            <button type="button" className="py-2 text-sm font-semibold text-[#e02f21]" onClick={() => {
              if (configError) retryConfig();
              else setAttempt((count) => count + 1);
            }}>{configError ? "Couldn’t connect to the picker." : error} Try again</button>
          ) : !configLoading && !enabled ? (
            <p className="py-3 text-sm text-gray-500">This provider is currently unavailable.</p>
          ) : enabled && !showCategories && !loading && !current?.items.length && (
            <p className="py-3 text-sm text-gray-500">No results for this search.</p>
          )}
          {canLoadMore && <div ref={moreRef} className="h-px" aria-hidden="true" />}
        </div>
        <div className="flex shrink-0 justify-end border-t border-gray-100 pt-2 dark:border-gray-700">
          <MediaAttribution provider={provider} />
        </div>
      </div>
    </div>
  );
}
