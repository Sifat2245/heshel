import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { postDraftApi } from "../../kitchen/api/post-drafts.api";
import {
  reconcileDeviceDraft, saveDeviceDraft, type DeviceDraft,
} from "../../kitchen/model/device-drafts";

export const draftListKey = "postDrafts";

export function useDraftPersistence(owner: string, token: string | null | undefined, demo: boolean, initialVersion?: number) {
  const queryClient = useQueryClient();
  const version = useRef(initialVersion);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const synced = useRef("");
  const uploaded = useRef(new Set<string>());
  const [status, setStatus] = useState<"idle" | "device" | "saved" | "failed" | "conflict" | "device-error">(
    initialVersion ? "saved" : "idle",
  );

  const saveLocal = useCallback(async (record: DeviceDraft) => {
    await saveDeviceDraft({ ...record, draft: { ...record.draft, version: version.current } });
  }, []);

  const sync = useCallback((record: DeviceDraft, refresh = false) => {
    const task = async () => {
      if (demo) return undefined;
      if (synced.current === record.draft.updatedAt) {
        if (refresh) void queryClient.invalidateQueries({ queryKey: [draftListKey, owner] });
        return version.current;
      }
      const api = postDraftApi(token, owner);
      const saved = await api.save({ ...record.draft, version: version.current });
      version.current = saved.version;
      await reconcileDeviceDraft(record, saved.version, false).catch(() => {});
      for (const [photoId, file] of Object.entries(record.files)) {
        if (uploaded.current.has(photoId)) continue;
        await api.uploadPhoto(record.draft.id, photoId, file);
        uploaded.current.add(photoId);
      }
      synced.current = record.draft.updatedAt;
      await reconcileDeviceDraft(record, saved.version, true).catch(() => {});
      void queryClient.invalidateQueries({ queryKey: [draftListKey, owner], refetchType: refresh ? "active" : "none" });
      return saved.version;
    };
    const next = queue.current.then(task, task);
    queue.current = next;
    return next;
  }, [demo, owner, queryClient, token]);

  return { saveLocal, sync, status, setStatus };
}
