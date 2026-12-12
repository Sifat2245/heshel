import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  getCommentMediaConfig, hasProvider, mediaKey, resolveCommentMedia,
  type CommentMediaProvider, type MediaItem,
} from "../api/comment-media.api";
import type { Comment, CommentMediaReference } from "../types/post.types";

function visibleMedia(comments: Comment[], expandedReplies: Record<string, boolean>) {
  const references = new Map<string, CommentMediaReference>();
  for (const comment of comments) {
    if (comment.media) references.set(mediaKey(comment.media), comment.media);
    if (!expandedReplies[comment.id]) continue;
    for (const reply of comment.replies ?? []) {
      if (reply.media) references.set(mediaKey(reply.media), reply.media);
    }
  }
  return [...references.values()].sort((a, b) => mediaKey(a).localeCompare(mediaKey(b)))
    .map(({ provider, id }) => ({ provider, id }));
}

export function useCommentMedia(
  isOpen: boolean,
  comments: Comment[],
  expandedReplies: Record<string, boolean>,
  pickerOpen: boolean,
  actorId?: string,
  token?: string,
) {
  const references = isOpen ? visibleMedia(comments, expandedReplies) : [];
  const requested = JSON.stringify(references);
  const config = useQuery({
    queryKey: ["commentMediaConfig", actorId],
    queryFn: () => getCommentMediaConfig(token),
    enabled: Boolean(actorId && isOpen && (pickerOpen || references.length)),
    staleTime: 60_000,
  });
  const [lookup, setLookup] = useState<{ key: string; items: Map<string, MediaItem> }>();
  const [retryCount, setRetryCount] = useState(0);
  const lookupKey = JSON.stringify([actorId, requested, retryCount]);

  useEffect(() => {
    const settings = config.data;
    if (!settings || requested === "[]") {
      setLookup(undefined);
      return;
    }
    const references: CommentMediaReference[] = JSON.parse(requested);
    const request = new AbortController();
    const lookups = (["GIPHY", "KLIPY"] as CommentMediaProvider[]).flatMap((provider) => {
      if (!hasProvider(settings, provider)) return [];
      const ids = references.filter((reference) => reference.provider === provider).map(({ id }) => id);
      const results: Promise<MediaItem[]>[] = [];
      for (let start = 0; start < ids.length; start += 25) {
        results.push(resolveCommentMedia(provider, settings, ids.slice(start, start + 25), request.signal));
      }
      return results;
    });
    void Promise.allSettled(lookups).then((results) => {
      if (request.signal.aborted) return;
      const items = results.flatMap((result) => result.status === "fulfilled" ? result.value : []);
      setLookup({ key: lookupKey, items: new Map(items.map((item) => [mediaKey(item), item])) });
    });
    return () => request.abort();
  }, [config.data, lookupKey, requested]);

  return {
    config,
    lookup: lookup?.key === lookupKey ? lookup.items : undefined,
    loading: config.isFetching || Boolean(config.data && requested !== "[]" && lookup?.key !== lookupKey),
    retry: () => {
      if (config.isError) void config.refetch();
      else setRetryCount((count) => count + 1);
    },
  };
}
