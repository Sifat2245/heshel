import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useSession } from "../../../lib/auth-client";
import { useToast } from "../../../context/ToastContext";
import { useAuth } from "../../../context/AuthContext";
import postsApi from "../api/posts.api";
import type { Post, PostReaction, PostReactionSummary } from "../types/post.types";
import { changePostReaction, readPostReactions } from "./post-reactions";

const eventName = "heshel:post-reaction";
const overrides = new Map<string, PostReactionSummary>();
const pending = new Map<string, { desired: PostReaction | null }>();

function publish(key: string, summary: PostReactionSummary) {
  overrides.set(key, summary);
  window.dispatchEvent(new CustomEvent(eventName, { detail: key }));
}

export function usePostReaction(post: Post, onRequireAuth?: () => void) {
  const { data: session } = useSession();
  const { user: authUser } = useAuth();
  const userId = session?.user?.id || authUser?.id;
  const { notify } = useToast();
  const key = JSON.stringify([userId, post.id]);
  const { likeCount, hasLiked, reactionSummary } = post;
  const incoming = useMemo(
    () => readPostReactions({ likeCount, hasLiked, reactionSummary }),
    [likeCount, hasLiked, reactionSummary],
  );
  const signature = JSON.stringify({
    ...incoming,
    counts: [...incoming.counts].sort((left, right) => left.type.localeCompare(right.type)),
  });
  const previous = useRef({ key, signature });
  useEffect(() => {
    const changed = previous.current.key === key && previous.current.signature !== signature;
    previous.current = { key, signature };
    if (changed && overrides.has(key) && !pending.has(key)) publish(key, incoming);
  }, [incoming, key, signature]);

  const subscribe = useCallback((update: () => void) => {
    const listener = (event: Event) => {
      if ((event as CustomEvent<string>).detail === key) update();
    };
    window.addEventListener(eventName, listener);
    return () => window.removeEventListener(eventName, listener);
  }, [key]);
  const summary = useSyncExternalStore(subscribe, () => overrides.get(key) ?? incoming);

  const react = async (type: PostReaction | null) => {
    if (!userId) {
      onRequireAuth?.();
      return;
    }
    const current = overrides.get(key) ?? incoming;
    if (type === current.myReaction) return;
    const active = pending.get(key);
    const change = active ?? { desired: type };
    change.desired = type;
    pending.set(key, change);
    publish(key, changePostReaction(current, type));
    if (active) return;

    let saved = current;
    while (true) {
      const requested = change.desired;
      try {
        saved = await postsApi.setPostReaction(post.id, requested, session?.session?.token, userId);
      } catch (error) {
        if (requested === change.desired) {
          notify.error(error instanceof Error ? error.message : "Your reaction could not be saved.");
          break;
        }
      }
      if (requested === change.desired || saved.myReaction === change.desired) break;
      publish(key, changePostReaction(saved, change.desired));
    }
    pending.delete(key);
    publish(key, saved);
  };
  return { summary, react };
}
