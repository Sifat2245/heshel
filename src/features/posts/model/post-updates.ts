import type { Post } from "../types/post.types";

type PostUpdate = Partial<Post> & { id: string };
const updates = new EventTarget();

export function publishPostUpdate(post: PostUpdate) {
  updates.dispatchEvent(new CustomEvent<PostUpdate>("post-update", { detail: post }));
}

export function subscribeToPostUpdates(listener: (post: PostUpdate) => void) {
  const handler = (event: Event) => listener((event as CustomEvent<PostUpdate>).detail);
  updates.addEventListener("post-update", handler);
  return () => updates.removeEventListener("post-update", handler);
}
