import { gql } from "@apollo/client";
import { apolloClient } from "../../../lib/graphql/client";
import type { CommentMediaReference } from "../types/post.types";

export type CommentMediaProvider = CommentMediaReference["provider"];

export interface BrowserMediaConfig {
  giphyKey: string | null;
  klipyKey: string | null;
  giphyCustomerId: string;
  klipyCustomerId: string;
}

type GiphyAnalytics = Partial<Record<"onload" | "onclick" | "onsent", { url: string }>>;

export interface MediaItem extends CommentMediaReference {
  title: string;
  previewUrl: string;
  url: string;
  aspectRatio?: number;
  analytics?: GiphyAnalytics;
}

export interface SelectedMedia extends MediaItem {
  query: string;
}

interface GiphyResult {
  id: string;
  title?: string;
  alt_text?: string;
  rating?: string;
  images?: Record<string, { url?: string; width?: string; height?: string }>;
  analytics?: GiphyAnalytics;
}

interface KlipyResult {
  slug: string;
  type: string;
  title?: string;
  file?: Record<string, { webp?: { url: string }; gif?: { url: string }; png?: { url: string } }>;
}

const CONFIG_QUERY = gql`
  query GetCommentMediaConfig {
    commentMediaConfig { giphyKey klipyKey giphyCustomerId klipyCustomerId }
  }
`;

export async function getCommentMediaConfig(token?: string) {
  const { data } = await apolloClient.query<{ commentMediaConfig: BrowserMediaConfig | null }>({
    query: CONFIG_QUERY,
    fetchPolicy: "no-cache",
    errorPolicy: "none",
    context: token ? { headers: { authorization: `Bearer ${token}` } } : undefined,
  });
  return data.commentMediaConfig;
}

export const mediaKey = ({ provider, id }: CommentMediaReference) => `${provider}:${id}`;

export function hasProvider(config: BrowserMediaConfig, provider: CommentMediaProvider) {
  return Boolean(provider === "GIPHY" ? config.giphyKey : config.klipyKey);
}

function giphyUrl(endpoint: string, config: BrowserMediaConfig, params: Record<string, string>) {
  const url = new URL(`https://api.giphy.com/v1/gifs${endpoint}`);
  url.search = new URLSearchParams({
    api_key: config.giphyKey!,
    rating: "g",
    customer_id: config.giphyCustomerId,
    ...params,
  }).toString();
  return url;
}

function klipyUrl(endpoint: string, config: BrowserMediaConfig, params?: Record<string, string>) {
  const key = encodeURIComponent(config.klipyKey!);
  const url = new URL(`https://api.klipy.com/api/v1/${key}/stickers/${endpoint}`);
  url.search = new URLSearchParams({
    customer_id: config.klipyCustomerId,
    content_filter: "high",
    ...params,
  }).toString();
  return url;
}

async function fetchMedia<T>(url: URL, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    signal,
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
  });
  if (response.status === 429) throw new Error("Search limit reached. Try again later.");
  if (!response.ok) throw new Error("Couldn’t load media. Try again.");
  return response.json();
}

function isMediaUrl(value: string | undefined, domain: string) {
  if (!value || !URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === "https:" && !url.username && !url.password &&
    (url.hostname === domain || url.hostname.endsWith(`.${domain}`));
}

function giphyItem(item: GiphyResult): MediaItem | null {
  const url = item.images?.downsized?.url || item.images?.original?.url;
  const preview = item.images?.fixed_width_small ?? item.images?.downsized ?? item.images?.original;
  const previewUrl = preview?.url || url;
  if (!item.id || !isMediaUrl(url, "giphy.com") || !isMediaUrl(previewUrl, "giphy.com")) return null;
  const width = Number(preview?.width);
  const height = Number(preview?.height);
  return {
    provider: "GIPHY",
    id: item.id,
    title: item.alt_text || item.title || "GIF",
    url: url!,
    previewUrl: previewUrl!,
    aspectRatio: width > 0 && height > 0 ? width / height : undefined,
    analytics: item.analytics,
  };
}

function klipyItem(item: KlipyResult): MediaItem | null {
  if (item.type !== "sticker" || !item.slug) return null;
  const url = item.file?.md?.webp?.url || item.file?.md?.gif?.url || item.file?.md?.png?.url;
  const previewUrl = item.file?.sm?.webp?.url || item.file?.sm?.gif?.url || url;
  if (!isMediaUrl(url, "klipy.com") || !isMediaUrl(previewUrl, "klipy.com")) return null;
  return { provider: "KLIPY", id: item.slug, title: item.title || "Sticker", url: url!, previewUrl: previewUrl! };
}

const present = (item: MediaItem | null): item is MediaItem => item !== null;

export async function searchCommentMedia(
  provider: CommentMediaProvider,
  config: BrowserMediaConfig,
  query: string,
  cursor: number | null,
  signal: AbortSignal,
): Promise<{ items: MediaItem[]; next: number | null }> {
  const params = query ? { q: query } : {};
  const limit = 12;
  if (provider === "GIPHY") {
    const offset = cursor ?? 0;
    const payload = await fetchMedia<{
      data: GiphyResult[];
      pagination: { count: number; total_count: number };
    }>(giphyUrl(query ? "/search" : "/trending", config, { ...params, offset: String(offset), limit: String(limit) }), signal);
    const next = offset + payload.pagination.count;
    return {
      items: payload.data.map(giphyItem).filter(present),
      next: next > offset && next < payload.pagination.total_count && next <= (query ? 4999 : 499) ? next : null,
    };
  }
  const page = cursor ?? 1;
  const payload = await fetchMedia<{ result: boolean; data: { data: KlipyResult[]; has_next: boolean } }>(
    klipyUrl(query ? "search" : "trending", config, { ...params, page: String(page), per_page: String(limit) }), signal,
  );
  if (!payload.result) throw new Error("Couldn’t load stickers. Try again.");
  return { items: payload.data.data.map(klipyItem).filter(present), next: payload.data.has_next ? page + 1 : null };
}

export async function resolveCommentMedia(
  provider: CommentMediaProvider,
  config: BrowserMediaConfig,
  ids: string[],
  signal: AbortSignal,
): Promise<MediaItem[]> {
  if (provider === "GIPHY") {
    const payload = await fetchMedia<{ data: GiphyResult[] }>(giphyUrl("", config, { ids: ids.join(",") }), signal);
    return payload.data.filter((item) => item.rating === "g").map(giphyItem).filter(present);
  }
  const payload = await fetchMedia<{ result: boolean; data: { data: KlipyResult[] } }>(
    klipyUrl("items", config, { slugs: ids.join(",") }), signal,
  );
  return payload.result ? payload.data.data.map(klipyItem).filter(present) : [];
}

export function trackGiphy(item: MediaItem, event: keyof GiphyAnalytics, config: BrowserMediaConfig) {
  const value = item.analytics?.[event]?.url;
  if (!value || !URL.canParse(value)) return;
  const url = new URL(value);
  if (url.origin !== "https://giphy-analytics.giphy.com") return;
  url.searchParams.set("customer_id", config.giphyCustomerId);
  url.searchParams.set("ts", String(Date.now()));
  void fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", keepalive: true }).catch(() => {});
}

export function trackCommentMediaShare(item: SelectedMedia, config: BrowserMediaConfig) {
  if (item.provider === "GIPHY") {
    trackGiphy(item, "onsent", config);
    return;
  }
  if (!config.klipyKey) return;
  const url = klipyUrl(`share/${encodeURIComponent(item.id)}`, config);
  url.search = "";
  void fetch(url, {
    method: "POST",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    keepalive: true,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ customer_id: config.klipyCustomerId, q: item.query }),
  }).catch(() => {});
}
