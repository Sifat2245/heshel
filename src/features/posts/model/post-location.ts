import { matchPath, type Location } from "react-router";

export type PostView = "comments" | { mediaIndex: number };

export function postUrl(id: string, view?: PostView): string {
  const url = `/post/${encodeURIComponent(id)}`;
  if (view === "comments") return `${url}?view=comments`;
  if (view) return `${url}?media=${view.mediaIndex + 1}`;
  return url;
}

export function postPermalink(location: Location, id: string) {
  const to = postUrl(id);
  const state = !location.mask && location.pathname === "/"
    ? { openedFromFeed: true }
    : location.pathname === to ? location.state : undefined;
  return { to, state };
}

export function readPostView(search: string): PostView | undefined {
  const params = new URLSearchParams(search);
  const media = params.get("media");
  if (media && /^[1-9]\d{0,5}$/.test(media)) return { mediaIndex: Number(media) - 1 };
  if (params.get("view") === "comments" || params.has("comment")) return "comments";
}

export function maskedPost(location: Location) {
  const mask = location.mask;
  if (!mask) return null;
  const id = matchPath("/post/:id", mask.pathname)?.params.id;
  return id && readPostView(mask.search) ? { id, search: mask.search } : null;
}

export function postViewLink(location: Location, id: string, view: PostView) {
  const url = postUrl(id, view);
  if (!location.mask && matchPath("/post/:id", location.pathname)) {
    return { to: url, state: { fromPost: true } };
  }
  return {
    to: { pathname: location.pathname, search: location.search, hash: location.hash },
    mask: url,
    // The actual route stays the same, so Link would otherwise replace the feed entry.
    replace: false,
    preventScrollReset: true,
  };
}
