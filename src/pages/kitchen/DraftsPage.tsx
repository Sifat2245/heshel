import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Clock, FilePenLine, Image, Plus, Search, Trash2 } from "lucide-react";
import KitchenLayout from "../../features/kitchen/components/KitchenLayout";
import { kitchenId, useKitchen, type Draft } from "../../features/kitchen/model/kitchen-store";
import {
  listDeviceDrafts, removeDeviceDraft, saveDeviceDraft, subscribeToDeviceDrafts, type DeviceDraft,
} from "../../features/kitchen/model/device-drafts";
import { draftLegacyImages, postDraftApi, type DraftSummary } from "../../features/kitchen/api/post-drafts.api";
import CreatePostModal from "../../features/posts/components/CreatePostModal";
import UploadProgressFeedCard from "../../features/posts/components/UploadProgressFeedCard";
import { draftListKey } from "../../features/posts/hooks/useDraftPersistence";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import { useToast } from "../../context/ToastContext";
import { useAuth } from "../../context/AuthContext";
import { useSession } from "../../lib/auth-client";
import { isDemoMode } from "../../lib/demo/demo-store";

type DraftCard = Omit<DraftSummary, "version"> & { version?: number; device?: DeviceDraft; legacy?: Draft };
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function summarize(draft: Draft): DraftCard {
  return {
    id: draft.id, mode: draft.mode, title: draft.title, version: draft.version,
    preview: draft.caption.slice(0, 240), pollQuestion: draft.poll?.question || "",
    updatedAt: draft.updatedAt, group: draft.group ?? null, groupId: draft.groupId ?? null,
    hasPhotos: Boolean(draft.photoIds?.length || draftLegacyImages(draft).length),
  };
}

export default function DraftsPage() {
  const { data: session } = useSession();
  const { user } = useAuth();
  const owner = session?.user?.id || user?.id;
  return owner ? <AccountDrafts key={owner} owner={owner} token={session?.session?.token} /> : null;
}

function AccountDrafts({ owner, token }: { owner: string; token?: string | null }) {
  const { state, update } = useKitchen();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const demo = isDemoMode();
  const api = postDraftApi(token, owner);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [composer, setComposer] = useState<{ draft: Draft | null; files?: Record<string, File>; device?: boolean; publishVersion?: number } | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<DraftCard | null>(null);
  const [removing, setRemoving] = useState(false);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setTerm(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const deviceQuery = useQuery({
    queryKey: ["devicePostDrafts", owner],
    queryFn: () => listDeviceDrafts(owner),
    staleTime: Infinity,
    retry: false,
  });
  useEffect(() => subscribeToDeviceDrafts(() => {
    void queryClient.invalidateQueries({ queryKey: ["devicePostDrafts", owner] });
  }), [owner, queryClient]);

  const cloud = useInfiniteQuery({
    queryKey: [draftListKey, owner, term],
    enabled: !demo,
    queryFn: async ({ pageParam, signal }) => {
      await Promise.resolve();
      signal.throwIfAborted();
      return api.list(term, pageParam, signal);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.endCursor ?? undefined,
    staleTime: 30_000,
    retry: false,
  });

  const importedDrafts = new Set(deviceQuery.data?.map(({ draft }) => draft.id));
  const deviceDrafts = (deviceQuery.data ?? []).map((record) => ({ ...summarize(record.draft), device: record }));
  const legacy = state.drafts.filter(({ id }) => (demo || uuid.test(id)) && !importedDrafts.has(id));
  const remoteRows = new Map((cloud.data?.pages.flatMap((page) => page.nodes) ?? []).map((row) => [row.id, row]));
  const rows = new Map<string, DraftCard>(remoteRows);
  if (demo) for (const draft of legacy) rows.set(draft.id, { ...summarize(draft), legacy: draft });
  for (const row of deviceDrafts) {
    const matches = `${row.title} ${row.device.draft.caption} ${row.pollQuestion}`.toLowerCase().includes(term.toLowerCase());
    if (matches) rows.set(row.id, row);
    else rows.delete(row.id);
  }
  const drafts = [...rows.values()].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  const loading = (deviceQuery.isPending && !deviceQuery.isError) || (!demo && cloud.isPending && !cloud.isError && !drafts.length);

  const refresh = () => queryClient.invalidateQueries({ queryKey: [draftListKey, owner] });

  const open = async (row: DraftCard) => {
    if (opening) return;
    setOpening(row.id);
    try {
      if (row.device) {
        setComposer({ draft: row.device.draft, files: row.device.files, device: true, publishVersion: row.device.publishVersion });
        return;
      }
      if (row.legacy) {
        setComposer({ draft: row.legacy });
        return;
      }
      const draft = await api.detail(row.id);
      if (draft) setComposer({ draft });
      else {
        await refresh();
        notify.info("This draft is no longer available.");
      }
    } catch {
      notify.error("Couldn’t open this draft. Try again.");
    } finally {
      setOpening(null);
    }
  };

  const remove = async () => {
    if (!deleting || removing) return;
    setRemoving(true);
    try {
      if (!demo) {
        const version = deleting.version ?? (await api.detail(deleting.id))?.version;
        if (version) await api.remove(deleting.id, version);
      }
      await removeDeviceDraft(owner, deleting.id);
      if (deleting.legacy) update((current) => {
        current.drafts = current.drafts.filter((draft) => draft.id !== deleting.id);
      });
      setDeleting(null);
      await refresh();
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "Couldn’t delete this draft.");
      void refresh();
    } finally {
      setRemoving(false);
    }
  };

  const importLegacy = async () => {
    if (importing) return;
    setImporting(true);
    let imported = 0;
    let unavailable = 0;
    try {
      for (const draft of legacy) {
        const images = draftLegacyImages(draft);
        const originalImages = draft.images?.length ? draft.images : [draft.image].filter(Boolean);
        const files: Record<string, File> = {};
        for (const [index, source] of originalImages.entries()) {
          if (images.includes(source)) continue;
          try {
            if (!/^(blob:|data:image\/(jpeg|png|webp|gif);base64,)/.test(source)) throw new Error("Unavailable image");
            const blob = await (await fetch(source)).blob();
            if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(blob.type) ||
                !blob.size || blob.size > 10 * 1024 * 1024) throw new Error("Unsupported image");
            const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${draft.id}:${index}`)));
            const hex = Array.from(digest.slice(0, 16), (byte) => byte.toString(16).padStart(2, "0")).join("");
            const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
            files[id] = new File([blob], "draft-photo", { type: blob.type });
          } catch {
            unavailable++;
          }
        }
        const copy = { ...draft, images, image: images[0] || "", photoIds: Object.keys(files) };
        const result = await api.import(copy);
        for (const [id, file] of Object.entries(files)) {
          if (result.photoIds?.includes(id)) await api.uploadPhoto(copy.id, id, file);
        }
        update((current) => {
          current.drafts = current.drafts.filter(({ id }) => id !== draft.id);
        });
        imported++;
      }
      if (unavailable) notify.info(`${unavailable} older draft ${unavailable === 1 ? "photo had" : "photos had"} expired. Reattach ${unavailable === 1 ? "it" : "them"} from your device.`);
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "Couldn’t import your device drafts.");
    } finally {
      setImporting(false);
      if (imported) void refresh();
    }
  };

  const recoverCopy = async (record: DeviceDraft) => {
    if (opening) return;
    setOpening(record.draft.id);
    try {
      const draft = record.draft;
      const files: Record<string, File> = {};
      let missing = 0;
      for (const id of draft.photoIds ?? []) {
        try {
          const blob = record.files[id] || await api.photo(draft.id, id);
          files[kitchenId()] = new File([blob], "draft-photo", { type: blob.type });
        } catch {
          missing++;
        }
      }
      const copy = { ...draft, id: kitchenId(), version: undefined, photoIds: Object.keys(files), updatedAt: new Date().toISOString() };
      await saveDeviceDraft({ owner, draft: copy, files });
      setComposer({ draft: copy, files, device: true });
      if (missing) notify.info("Some photos couldn’t be recovered. You can reattach them to the copy.");
    } catch {
      notify.error("Couldn’t save a recovery copy on this device.");
    } finally {
      setOpening(null);
    }
  };

  return (
    <KitchenLayout
      title="Recipe drafts"
      description={demo ? "Pick up where you left off. Drafts are saved on this device." : "Pick up where you left off. Your drafts are private and sync to your account."}
      action={<Button icon={Plus} onClick={() => setComposer({ draft: null })}>Write a recipe</Button>}
    >
      <UploadProgressFeedCard draftsOnly />
      {!demo && legacy.length > 0 && (
        <div className="kitchen-panel flex flex-wrap items-center justify-between gap-3 p-4">
          <p>{legacy.length} {legacy.length === 1 ? "draft is" : "drafts are"} saved by an earlier version on this device.</p>
          <Button variant="secondary" disabled={importing} onClick={() => void importLegacy()}>
            {importing ? "Importing…" : "Import device drafts"}
          </Button>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Your drafts</h2>
        <label className="relative w-full sm:w-72">
          <Search size={17} className="pointer-events-none absolute left-3 top-3 text-gray-400" />
          <input aria-label="Search drafts" value={search} onChange={(event) => setSearch(event.target.value)}
            placeholder="Search your drafts" className="kitchen-input w-full pl-10!" />
        </label>
      </div>
      {cloud.isError && (
        <div className="kitchen-panel flex flex-wrap items-center gap-3 p-4" role="status">
          Couldn’t load drafts from your account.
          <Button variant="secondary" onClick={() => void cloud.refetch()}>Try again</Button>
        </div>
      )}
      {deviceQuery.isError && <p role="status">Couldn’t read drafts saved on this device.</p>}
      {loading && (
        <div className="grid gap-4 lg:grid-cols-2" role="status" aria-label="Loading drafts">
          {[0, 1].map((index) => <div key={index} className="kitchen-panel h-40 animate-pulse opacity-60" />)}
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {drafts.map((row) => {
          const remote = remoteRows.get(row.id);
          const conflict = row.device && remote && remote.version > (row.device.draft.version ?? 0);
          return (
            <article key={row.id} className="kitchen-panel flex min-w-0 flex-col gap-3 p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="kitchen-kicker">
                  <FilePenLine size={15} />
                  {row.mode === "RECIPE" ? "Recipe" : row.mode === "POLL" ? "Poll" : "Kitchen story"}
                </span>
                <button type="button" aria-label={`Delete draft ${row.title || row.pollQuestion || "Untitled post"}`}
                  className="rounded-full p-2 text-gray-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                  onClick={() => setDeleting(row)}><Trash2 size={17} /></button>
              </div>
              <div className="flex min-w-0 items-start gap-3">
                {row.hasPhotos && <Image aria-label="Has photos" size={20} className="mt-1 shrink-0 text-gray-500" />}
                <div className="min-w-0">
                  <h3 className="break-words text-lg font-semibold">{row.title || row.pollQuestion || "Untitled draft"}</h3>
                  {row.preview && <p className="mt-1 line-clamp-2 break-words text-gray-600 dark:text-gray-300">{row.preview}</p>}
                  {row.groupId && <p className="mt-1 break-words text-sm text-gray-500">{row.group?.name || "Group post"}</p>}
                </div>
              </div>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3 dark:border-gray-700">
                <span className="flex items-center gap-1.5 text-sm text-gray-500">
                  <Clock size={14} /> Saved {new Date(row.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                  {row.device && !demo && " · On this device"}
                </span>
                <button type="button" disabled={Boolean(opening)} onClick={() => void open(row)}
                  className="flex items-center gap-1.5 font-semibold text-[#e02f21]">
                  {opening === row.id ? "Opening…" : row.device?.publishVersion ? "Retry publishing" : "Continue writing"}
                  <ArrowRight size={16} />
                </button>
              </div>
              {conflict && row.device && (
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <span>Your account has a newer version.</span>
                  <button type="button" className="font-semibold text-[#e02f21]" onClick={() => void open(remote)}>Open account version</button>
                  <button type="button" className="font-semibold text-[#e02f21]" onClick={() => void recoverCopy(row.device!)}>Recover as a copy</button>
                </div>
              )}
            </article>
          );
        })}
      </div>
      {!drafts.length && !loading && !cloud.isError && (
        <div className="kitchen-panel px-6 py-12 text-center">
          <FilePenLine size={30} className="mx-auto mb-4 text-gray-400" />
          <h2 className="text-lg font-semibold">{term ? "No matching drafts" : "No drafts yet"}</h2>
          {term ? <p className="mt-2 text-gray-500">Try another search.</p> :
            <button type="button" onClick={() => setComposer({ draft: null })} className="mt-3 font-semibold text-[#e02f21]">Start writing</button>}
        </div>
      )}
      {cloud.hasNextPage && (
        <Button variant="secondary" disabled={cloud.isFetchingNextPage} onClick={() => void cloud.fetchNextPage()}>
          {cloud.isFetchingNextPage ? "Loading…" : "Show more drafts"}
        </Button>
      )}
      <Link to="/" className="inline-flex text-sm text-gray-600 dark:text-gray-300">Back to the feed</Link>
      {composer && (
        <CreatePostModal isOpen initialMode="RECIPE" initialDraft={composer.draft} initialFiles={composer.files}
          initialDeviceDraft={composer.device} initialPublishVersion={composer.publishVersion} onClose={() => setComposer(null)} />
      )}
      {deleting && (
        <Modal isOpen title="Delete this draft?" onClose={() => { if (!removing) setDeleting(null); }} maxWidth="max-w-sm">
          <div className="space-y-5 p-5">
            <p>Delete “{deleting.title || deleting.pollQuestion || "Untitled draft"}”?</p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={removing} onClick={() => setDeleting(null)}>Keep draft</Button>
              <Button variant="danger" disabled={removing} onClick={() => void remove()}>{removing ? "Deleting…" : "Delete draft"}</Button>
            </div>
          </div>
        </Modal>
      )}
    </KitchenLayout>
  );
}
