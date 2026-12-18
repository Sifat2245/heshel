import { recipeCuisines } from "../model/recipe-cuisines";
import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useSession } from "../../../lib/auth-client";
import Avatar from "../../../components/ui/Avatar";
import Button from "../../../components/ui/Button";
import Modal from "../../../components/ui/Modal";
import PostPeopleFields from "./PostPeopleFields";
import type { MentionCandidate } from "./CommentMentionInput";
import postsApi from "../api/posts.api";
import {
  Globe,
  Lock,
  Image as ImageIcon,
  ChefHat,
  Clock,
  Users,
  Plus,
  Trash2,
  BarChart3,
  ChevronDown,
  Check,
  X,
} from "lucide-react";
import { useToast } from "../../../context/ToastContext";
import {
  kitchenId,
  type Draft,
} from "../../kitchen/model/kitchen-store";
import { useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { CombinedGraphQLErrors } from "@apollo/client/errors";
import { isDemoMode } from "../../../lib/demo/demo-store";
import { draftLegacyImages, postDraftApi } from "../../kitchen/api/post-drafts.api";
import { discardDeviceDraft, saveDeviceDraft, type DeviceDraft } from "../../kitchen/model/device-drafts";
import { draftListKey, useDraftPersistence } from "../hooks/useDraftPersistence";
import { FEED_QUERY_KEY } from "../hooks/useFeedQueries";
import {
  GROUP_DETAIL_QUERY_KEY, GROUP_FEED_POSTS_QUERY_KEY, GROUP_POSTS_QUERY_KEY, MY_PENDING_GROUP_POSTS_QUERY_KEY,
} from "../../groups/hooks/group-query-keys";
import type { Group } from "../../groups/types/group.types";
import type { Post } from "../types/post.types";
import PollEditor from "../../community/components/PollEditor";
import {
  emptyPoll,
  validatePoll,
} from "../../community/model/community-domain";
import { postAudience, type PostAudience } from "../model/post-policy";
import { useAuth } from "../../../context/AuthContext";
import { useUpload } from "../../../context/UploadContext";

type MediaItem = { id: string; file?: File; previewUrl?: string };

type ComposerProps = {
  isOpen: boolean;
  onClose: () => void;
  onPostCreated?: (post: Pick<Post, "id" | "status" | "groupId">) => void;
  initialMode?: string;
  defaultGroupId?: string | null;
  defaultGroup?: Group | null;
  initialDraft?: Draft | null;
  initialFiles?: Record<string, File>;
  initialDeviceDraft?: boolean;
  initialPublishVersion?: number;
};

function DraftPhotoPreview({ item, draftId, index, owner, token }: {
  item: MediaItem; draftId: string; index: number; owner: string; token?: string | null;
}) {
  const [src, setSrc] = useState(item.previewUrl || "");
  const [failed, setFailed] = useState(false);
  const { id, file, previewUrl } = item;
  useEffect(() => {
    if (previewUrl) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    const photo = file ? Promise.resolve(file) : postDraftApi(token, owner).photo(draftId, id, controller.signal);
    void photo.then((blob) => {
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setSrc(objectUrl);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [draftId, file, id, owner, previewUrl, token]);
  return src
    ? <img src={src} alt={`Preview ${index + 1}`} className="h-full w-full object-cover" />
    : <p className="grid h-full place-items-center p-6 text-sm">{failed ? "Photo unavailable. Reattach it to try again." : "Loading photo…"}</p>;
}

const CreatePostModal = (props: ComposerProps) =>
  props.isOpen ? <PostComposer key={props.initialDraft?.id || "new"} {...props} /> : null;

function PostComposer({
  onClose,
  onPostCreated,
  initialMode = "CASUAL",
  defaultGroupId = null,
  defaultGroup = null,
  initialDraft = null,
  initialFiles,
  initialDeviceDraft = false,
  initialPublishVersion,
}: ComposerProps) {
  const { data: session } = useSession();
  const { notify } = useToast();
  const { user: authUser } = useAuth();
  const { runUpload } = useUpload();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = session?.user || authUser;
  const owner = user?.id || "";
  const token = session?.session?.token;
  const demo = isDemoMode();
  const [draftId] = useState(() => initialDraft?.id || kitchenId());
  const [editorId] = useState(kitchenId);
  const { saveLocal, sync, status: saveStatus, setStatus: setSaveStatus } = useDraftPersistence(
    owner, token, demo, initialDraft?.version,
  );
  const [saveError, setSaveError] = useState("");
  const [working, setWorking] = useState(false);
  const closing = useRef(false);
  const [poll, setPoll] = useState(() => initialDraft?.poll || emptyPoll());
  const [audience, setAudience] = useState<PostAudience>(() => postAudience(initialDraft || {}));
  const [isAudienceDropdownOpen, setIsAudienceDropdownOpen] = useState(false);
  const audienceDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isAudienceDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        audienceDropdownRef.current &&
        !audienceDropdownRef.current.contains(e.target as Node)
      ) {
        setIsAudienceDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isAudienceDropdownOpen]);

  const [mode, setMode] = useState(initialDraft?.mode || initialMode);
  const [caption, setCaption] = useState(initialDraft?.caption || "");
  const [mentionedPeople, setMentionedPeople] = useState<MentionCandidate[]>(initialDraft?.mentionedPeople || []);
  const [taggedPeople, setTaggedPeople] = useState<MentionCandidate[]>(initialDraft?.taggedPeople || []);
  const [mediaItems, setMediaItems] = useState<MediaItem[]>(() => initialDraft ? [
    ...draftLegacyImages(initialDraft).map((previewUrl, index) => ({ id: `legacy-${index}`, previewUrl })),
    ...(initialDraft.photoIds ?? []).map((id) => ({ id, file: initialFiles?.[id] })),
  ] : []);
  const [title, setTitle] = useState(initialDraft?.title || "");
  const [preparationTime, setPreparationTime] = useState(initialDraft?.preparationTime || "30");
  const [servings, setServings] = useState(initialDraft?.servings || "4");
  const [cuisine, setCuisine] = useState(initialDraft?.cuisine || "Bangladeshi");
  const [ingredients, setIngredients] = useState<string[]>(initialDraft?.ingredients || []);
  const [ingredientInput, setIngredientInput] = useState(initialDraft?.ingredientInput || "");
  const [instructions, setInstructions] = useState(
    initialDraft?.instructions?.length ? initialDraft.instructions : [{ title: "", details: "" }],
  );
  const groupId = initialDraft ? initialDraft.groupId || null : defaultGroupId;
  const group = initialDraft ? initialDraft.group : defaultGroup;
  const draftFields = useMemo(() => {
    const images = mediaItems.flatMap((item) => item.previewUrl ? [item.previewUrl] : []);
    return {
      id: draftId, mode, title, caption, audience, poll: mode === "POLL" ? poll : undefined,
      mentionedPeople, taggedPeople, image: images[0] || "", images,
      photoIds: mediaItems.filter((item) => !item.previewUrl).map((item) => item.id),
      preparationTime, servings, cuisine, ingredients, ingredientInput, instructions, groupId,
      group: group ? { id: group.id, name: group.name, slug: group.slug, privacy: group.privacy } : null,
    };
  }, [draftId, mode, title, caption, audience, poll, mentionedPeople, taggedPeople, mediaItems,
    preparationTime, servings, cuisine, ingredients, ingredientInput, instructions, group, groupId]);
  const signature = JSON.stringify(draftFields);
  const baseline = useRef(signature);
  const snapshot = useRef<{ signature: string; record: DeviceDraft } | undefined>(undefined);

  const buildRecord = useCallback(() => {
    if (signature === snapshot.current?.signature) return snapshot.current.record;
    const timestamp = Math.max(Date.now(), (Date.parse(snapshot.current?.record.draft.updatedAt || initialDraft?.updatedAt || "") || 0) + 1);
    const record = {
      owner,
      editorId,
      draft: { ...draftFields, updatedAt: new Date(timestamp).toISOString() },
      files: Object.fromEntries(mediaItems.flatMap(({ id, file }) => file ? [[id, file]] : [])),
    };
    snapshot.current = { signature, record };
    return record;
  }, [draftFields, editorId, initialDraft?.updatedAt, mediaItems, owner, signature]);

  const showSaveError = useCallback((error: unknown) => {
    const conflict = CombinedGraphQLErrors.is(error) &&
      error.errors.some(({ extensions }) => extensions?.code === "DRAFT_CONFLICT");
    setSaveStatus(conflict ? "conflict" : "failed");
    setSaveError(error instanceof Error ? error.message : "Couldn’t sync your draft.");
  }, [setSaveStatus]);

  const changed = signature !== baseline.current;
  const needsSave = changed || Boolean(snapshot.current) || (initialDeviceDraft && !initialPublishVersion);
  const hasContent = Boolean(initialDraft || title.trim() || caption.trim() || mediaItems.length ||
    ingredientInput.trim() || ingredients.length || instructions.some(({ title, details }) => title.trim() || details.trim()) ||
    (mode === "POLL" && (poll.question.trim() || poll.options.some((option) => option.trim()))));

  useEffect(() => {
    if (!owner || !needsSave || !hasContent || closing.current) return;
    const record = buildRecord();
    let active = true;
    let timer: number | undefined;
    void saveLocal(record).then(() => {
      if (!active) return;
      setSaveStatus("device");
      if (!demo) timer = window.setTimeout(() => {
        void sync(record).then(() => {
          if (active) setSaveStatus("saved");
        }).catch((error) => {
          if (active) showSaveError(error);
        });
      }, 1200);
    }).catch(() => {
      if (active) setSaveStatus("device-error");
    });
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [owner, needsSave, hasContent, buildRecord, saveLocal, sync, showSaveError, setSaveStatus, demo]);

  const finishEditing = async (viewDrafts = false) => {
    if (closing.current) return;
    closing.current = true;
    setWorking(true);
    try {
      if (needsSave && hasContent) {
        const record = buildRecord();
        await saveLocal(record);
        void sync(record, true).catch(() => notify.info("Your draft is saved on this device. Open Recipe drafts to retry syncing."));
      }
      onClose();
      if (viewDrafts) navigate("/drafts");
    } catch {
      setSaveStatus("device-error");
      setWorking(false);
      closing.current = false;
    }
  };

  if (!user) return null;

  const handleSelectPhotos = (fileList: FileList | null) => {
    if (!fileList?.length) return;
    const available = 10 - mediaItems.length;
    if (fileList.length > available) notify.error("You can add up to 10 photos to one draft.");
    const files = Array.from(fileList).slice(0, available);
    const validItems: MediaItem[] = [];
    for (const selected of files) {
      const file = selected.type === "image/jpg"
        ? new File([selected], selected.name, { type: "image/jpeg", lastModified: selected.lastModified })
        : selected;
      if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type) || !file.size) {
        notify.error(`${file.name} is not a valid image.`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        notify.error(`${file.name} exceeds 10 MB limit.`);
        continue;
      }
      validItems.push({
        id: kitchenId(),
        file,
      });
    }

    if (validItems.length > 0) {
      setMediaItems((prev) => [...prev, ...validItems]);
    }
  };

  const handleRemoveMedia = (id: string) =>
    setMediaItems((previous) => previous.filter((item) => item.id !== id));

  const handleAddInstruction = () => {
    setInstructions((prev) => [...prev, { title: "", details: "" }]);
  };

  const handleRemoveInstruction = (index) => {
    setInstructions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleInstructionChange = (index, field, value) => {
    setInstructions((prev) =>
      prev.map((step, i) => (i === index ? { ...step, [field]: value } : step)),
    );
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (closing.current) return;
    const isRecipe = mode === "RECIPE";
    const allIngredients = [...ingredients, ingredientInput].map((item) => item.trim()).filter(Boolean);
    if (mode === "POLL") {
      const error = validatePoll(poll.question, poll.options);
      if (error) return notify.error(error, "Post failed");
      if (poll.expiresAt && !(+new Date(poll.expiresAt) > Date.now())) {
        return notify.error("Choose a future closing time.", "Post failed");
      }
    }
    if (isRecipe && (!title.trim() || !allIngredients.length || !instructions.some((step) => step.details.trim()))) {
      return notify.error("Add a title, an ingredient, and a cooking instruction.", "Post failed");
    }
    if (isRecipe && (
      !Number.isInteger(Number(preparationTime)) || +preparationTime < 1 || +preparationTime > 10080 ||
      !Number.isInteger(Number(servings)) || +servings < 1 || +servings > 1000
    )) {
      return notify.error("Enter a cooking time from 1 to 10,080 minutes and 1 to 1,000 servings.", "Post failed");
    }
    if (mode === "CASUAL" && !caption.trim() && !mediaItems.length) {
      return notify.error("Add a story or photo before posting.", "Post failed");
    }
    closing.current = true;
    setWorking(true);
    const record = buildRecord();
    try {
      if (!initialPublishVersion || changed) await saveLocal(record);
    } catch {
      setSaveStatus("device-error");
      setWorking(false);
      closing.current = false;
      return;
    }
    onClose();
    void runUpload({
      type: mode === "POLL" ? "POLL" : isRecipe ? "RECIPE" : "POST",
      title: isRecipe ? "is sharing a recipe." : mode === "POLL" ? "is sharing a poll." : "is sharing a post.",
      caption: caption || title,
      userImage: user.image,
      userName: user.name,
      draftId,
      ownerId: owner,
    }, async (onProgress) => {
      const api = postDraftApi(token, owner);
      let created: Pick<Post, "id" | "status" | "groupId"> | undefined;
      if (demo) {
        const images = [...draftLegacyImages(record.draft)];
        for (const file of Object.values(record.files)) {
          const result = await postsApi.uploadImage(file, token);
          if (!result?.data?.url) throw new Error("Couldn’t upload your photo.");
          images.push(result.data.url);
        }
        created = await postsApi.createPost({
          postType: mode, title: isRecipe ? title.trim() : null, caption: caption.trim(), groupId, audience,
          poll: mode === "POLL" ? poll : undefined, images, image: images[0],
          mentionedUserIds: mentionedPeople.map(({ id }) => id), taggedUserIds: taggedPeople.map(({ id }) => id),
          ingredients: isRecipe ? allIngredients : null, instructions: isRecipe ? instructions : null,
          preparationTime: isRecipe ? +preparationTime : null, servings: isRecipe ? +servings : null, cuisine,
        }, token, { user, group });
      } else {
        const version = initialPublishVersion && !changed ? initialPublishVersion : await sync(record);
        if (!version) throw new Error("Couldn’t sync the draft.");
        onProgress(85);
        await saveDeviceDraft({ ...record, draft: { ...record.draft, version }, publishVersion: version });
        created = await api.publish(draftId, version);
      }
      if (!created) throw new Error("Couldn’t confirm publication.");
      await discardDeviceDraft(record).catch(() => {});
      void queryClient.invalidateQueries({ queryKey: [draftListKey, owner] });
      void queryClient.invalidateQueries({ queryKey: [FEED_QUERY_KEY], predicate: ({ queryKey }) =>
        (queryKey[1] as { actorId?: string } | undefined)?.actorId === owner,
      });
      if (groupId) {
        void queryClient.invalidateQueries({ queryKey: [GROUP_POSTS_QUERY_KEY, groupId] });
        void queryClient.invalidateQueries({ queryKey: [GROUP_FEED_POSTS_QUERY_KEY, owner] });
        void queryClient.invalidateQueries({ queryKey: [GROUP_DETAIL_QUERY_KEY, owner, group?.slug].filter(Boolean) });
        void queryClient.invalidateQueries({ queryKey: [MY_PENDING_GROUP_POSTS_QUERY_KEY, groupId] });
      }
      if (created.status === "PENDING_APPROVAL") notify.info("Your post was submitted for approval.");
      onPostCreated?.(created);
      return created;
    }).catch((error) => notify.error(`${error.message || "Couldn’t publish."} Reopen the draft to try again.`, "Post failed"));
  };

  return (
    <Modal
      isOpen
      onClose={() => void finishEditing()}
      title={mode === "POLL" ? "Create a poll" : "Create post"}
      maxWidth="max-w-[540px]"
    >
      <form onSubmit={handleSubmit} className="p-4 space-y-4">
        {/* User Row with Audience Badge */}
        <div className="flex items-center gap-3">
          <Avatar src={user.image} alt={user.name} size="md" />
          <div>
            <p className="font-bold text-sm sm:text-base text-gray-900 dark:text-white">
              {user.name}
            </p>
            {groupId ? (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-[#3a3b3c] text-xs font-semibold mt-1">
                {group?.privacy === "PRIVATE" ? <Lock size={13} /> : group && <Globe size={13} />}
                <span>{group?.name || "Group post"}</span>
              </div>
            ) : (
              <div className="relative mt-1" ref={audienceDropdownRef}>
                <button
                  type="button"
                  onClick={() => setIsAudienceDropdownOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-[#3a3b3c] dark:hover:bg-[#4e4f50] text-xs font-semibold text-gray-700 dark:text-gray-200 transition cursor-pointer select-none"
                  aria-haspopup="listbox"
                  aria-expanded={isAudienceDropdownOpen}
                >
                  {audience === "ONLY_ME" ? (
                    <Lock size={13} className="shrink-0" />
                  ) : audience === "FRIENDS" ? (
                    <Users size={13} className="shrink-0" />
                  ) : (
                    <Globe size={13} className="shrink-0" />
                  )}
                  <span>
                    {audience === "ONLY_ME"
                      ? "Only me"
                      : audience === "FRIENDS"
                      ? "Friends"
                      : "Public"}
                  </span>
                  <ChevronDown
                    size={13}
                    className={`shrink-0 transition-transform duration-150 ${
                      isAudienceDropdownOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {isAudienceDropdownOpen && (
                  <div
                    role="listbox"
                    className="absolute left-0 top-full mt-1.5 w-44 bg-white dark:bg-[#242526] rounded-xl shadow-xl border border-gray-100 dark:border-gray-700 py-1 z-50 animate-in fade-in zoom-in-95 duration-100"
                  >
                    {[
                      { value: "PUBLIC", label: "Public", icon: Globe },
                      { value: "FRIENDS", label: "Friends", icon: Users },
                      { value: "ONLY_ME", label: "Only me", icon: Lock },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      const isSelected = audience === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            setAudience(opt.value as PostAudience);
                            setIsAudienceDropdownOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 text-xs text-left transition hover:bg-gray-50 dark:hover:bg-[#3a3b3c] cursor-pointer ${
                            isSelected
                              ? "bg-red-50/50 dark:bg-red-950/20 text-[#e02f21] font-bold"
                              : "text-gray-700 dark:text-gray-200 font-medium"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <Icon
                              size={14}
                              className={
                                isSelected
                                  ? "text-[#e02f21]"
                                  : "text-gray-500 dark:text-gray-400"
                              }
                            />
                            <span>{opt.label}</span>
                          </div>
                          {isSelected && (
                            <Check
                              size={14}
                              className="text-[#e02f21] shrink-0"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <PostPeopleFields
          caption={caption}
          onCaptionChange={setCaption}
          onMention={(person) => setMentionedPeople((people) =>
            [...people.filter((item) => item.id !== person.id), person]
          )}
          taggedPeople={taggedPeople}
          onTagsChange={setTaggedPeople}
          currentUserId={session?.user?.id}
          rows={mode === "CASUAL" ? 4 : 2}
          placeholder="Write a caption. Type @ to mention someone."
        />

        {mode === "POLL" && (
          <div className="p-3 bg-amber-50/50 dark:bg-amber-950/20 rounded-xl border border-amber-200 dark:border-amber-800/40 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                <BarChart3 size={16} />
                <span>Poll</span>
              </span>
              <button
                type="button"
                onClick={() => setMode("CASUAL")}
                className="text-xs font-bold text-gray-400 hover:text-red-500 cursor-pointer transition"
              >
                Remove
              </button>
            </div>
            <PollEditor value={poll} onChange={setPoll} />
          </div>
        )}

        {/* RECIPE SPECIFIC FORM FIELDS */}
        {mode === "RECIPE" && (
          <div className="space-y-4 bg-red-50/50 dark:bg-red-950/20 p-4 rounded-xl border border-red-100 dark:border-red-900/30">
            <div className="flex items-center justify-between pb-1">
              <span className="text-xs font-bold uppercase tracking-wider text-[#e02f21] flex items-center gap-1.5">
                <ChefHat size={16} />
                <span>Recipe Details</span>
              </span>
              <button
                type="button"
                onClick={() => setMode("CASUAL")}
                className="text-xs font-bold text-gray-400 hover:text-red-500 cursor-pointer transition"
              >
                Remove
              </button>
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">
                Recipe Title *
              </label>
              <input
                aria-label="Recipe title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Traditional Dhakai Kacchi Biryani"
                className="w-full px-3.5 py-2.5 bg-white dark:bg-[#242526] border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-semibold dark:text-white focus:outline-none focus:border-[#e02f21]"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">
                  Time (mins)
                </label>
                <div className="relative">
                  <Clock
                    size={16}
                    className="absolute left-2.5 top-3 text-gray-400"
                  />
                  <input
                    aria-label="Cooking time in minutes"
                    type="number"
                    min={1}
                    max={1440}
                    value={preparationTime}
                    onChange={(e) => setPreparationTime(e.target.value)}
                    className="w-full pl-8 pr-2.5 py-2.5 bg-white dark:bg-[#242526] border border-gray-200 dark:border-gray-700 rounded-lg text-sm dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">
                  Servings
                </label>
                <div className="relative">
                  <Users
                    size={16}
                    className="absolute left-2.5 top-3 text-gray-400"
                  />
                  <input
                    aria-label="Recipe servings"
                    type="number"
                    min={1}
                    max={24}
                    value={servings}
                    onChange={(e) => setServings(e.target.value)}
                    className="w-full pl-8 pr-2.5 py-2.5 bg-white dark:bg-[#242526] border border-gray-200 dark:border-gray-700 rounded-lg text-sm dark:text-white"
                  />
                </div>
              </div>

              <div className="col-span-2 sm:col-span-1">
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">
                  Cuisine
                </label>
                <select
                  aria-label="Recipe cuisine"
                  value={cuisine}
                  onChange={(e) => setCuisine(e.target.value)}
                  className="w-full px-2.5 py-2.5 bg-white dark:bg-[#242526] border border-gray-200 dark:border-gray-700 rounded-lg text-sm dark:text-white"
                >
                  {recipeCuisines.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Ingredients Tags / Quick list */}
            <div>
              <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">
                Ingredients (Press Enter to add)
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {ingredients.map((ing, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-white dark:bg-[#242526] border border-gray-200 dark:border-gray-700 rounded-lg text-sm font-semibold"
                  >
                    <span>{ing}</span>
                    <button
                      type="button"
                      aria-label={`Remove ingredient ${ing}`}
                      onClick={() =>
                        setIngredients(ingredients.filter((_, i) => i !== idx))
                      }
                      className="text-gray-400 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </span>
                ))}
              </div>
              <input
                aria-label="Add a recipe ingredient"
                type="text"
                placeholder="+ Type ingredient and press Enter"
                value={ingredientInput}
                onChange={(event) => setIngredientInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  if (!ingredientInput.trim()) return;
                  setIngredients([...ingredients, ingredientInput.trim()]);
                  setIngredientInput("");
                }}
                className="w-full px-3 py-2.5 bg-white dark:bg-[#242526] border border-gray-200 dark:border-gray-700 rounded-lg text-sm dark:text-white"
              />
            </div>

            {/* Step-by-Step Instructions */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-300">
                  Cooking Instructions
                </label>
                <button
                  type="button"
                  onClick={handleAddInstruction}
                  className="text-sm text-[#e02f21] font-bold flex items-center gap-1 hover:underline cursor-pointer"
                >
                  <Plus size={16} />
                  <span>Add Step</span>
                </button>
              </div>
              <div className="space-y-2">
                {instructions.map((step, idx) => (
                  <div
                    key={idx}
                    className="bg-white dark:bg-[#242526] p-3 rounded-xl border border-gray-200 dark:border-gray-700 space-y-2 relative"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black uppercase text-gray-400">
                        Step {idx + 1}
                      </span>
                      {instructions.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove cooking step ${idx + 1}`}
                          onClick={() => handleRemoveInstruction(idx)}
                          className="text-gray-400 hover:text-red-500 p-0.5 cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                    <input
                      aria-label={`Step ${idx + 1} title`}
                      type="text"
                      placeholder="Step Title"
                      value={step.title}
                      onChange={(e) =>
                        handleInstructionChange(idx, "title", e.target.value)
                      }
                      className="w-full px-3 py-1.5 text-sm font-semibold bg-gray-50 dark:bg-[#3a3b3c] rounded-lg"
                    />
                    <textarea
                      aria-label={`Step ${idx + 1} details`}
                      rows={2}
                      placeholder="Step details..."
                      value={step.details}
                      onChange={(e) =>
                        handleInstructionChange(idx, "details", e.target.value)
                      }
                      className="w-full p-2.5 text-sm bg-gray-50 dark:bg-[#3a3b3c] rounded-lg resize-none"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Uploaded Photos Preview (Multiple Local Images Grid) */}
        {mediaItems.length > 0 && (
          <div className="space-y-2">
            <div
              className={`rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-[#18191a] p-1.5 ${
                mediaItems.length === 1
                  ? "block"
                  : mediaItems.length === 2
                  ? "grid grid-cols-2 gap-1.5"
                  : mediaItems.length === 3
                  ? "grid grid-cols-3 gap-1.5"
                  : "grid grid-cols-2 sm:grid-cols-3 gap-1.5"
              }`}
            >
              {mediaItems.map((item, idx) => (
                <div
                  key={item.id}
                  className={`relative group rounded-xl overflow-hidden bg-black/10 dark:bg-black/40 ${
                    mediaItems.length === 1
                      ? "max-h-72 aspect-video w-full"
                      : "aspect-square"
                  }`}
                >
                  <DraftPhotoPreview item={item} draftId={draftId} index={idx} owner={owner} token={token} />
                  <button
                    type="button"
                    aria-label={`Remove photo ${idx + 1}`}
                    onClick={() => handleRemoveMedia(item.id)}
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white transition cursor-pointer shadow-sm z-10"
                  >
                    <X size={14} />
                  </button>
                  <div className="absolute bottom-1.5 left-2 px-1.5 py-0.5 rounded bg-black/50 text-[10px] text-white font-semibold">
                    {idx + 1}
                  </div>
                </div>
              ))}
            </div>

            {/* Quick action bar to add more photos or clear all */}
            <div className="flex items-center justify-between px-1 text-xs">
              <label className="inline-flex items-center gap-1.5 font-bold text-[#e02f21] hover:underline cursor-pointer">
                <Plus size={14} />
                <span>Add more photos</span>
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    handleSelectPhotos(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>

              <button
                type="button"
                onClick={() => setMediaItems([])}
                className="font-semibold text-gray-400 hover:text-red-500 transition cursor-pointer"
              >
                Clear all
              </button>
            </div>
          </div>
        )}

        {/* Attachment Options Bar ("Add to your post") */}
        <div className="p-3.5 rounded-xl border border-gray-200 dark:border-gray-700 flex items-center justify-between">
          <span className="text-sm font-bold text-gray-700 dark:text-gray-300">
            Add to your post
          </span>

          <div className="flex items-center gap-1 sm:gap-1.5">
            {/* 1. Photo Upload (Multiple file picker) */}
            <label
              title="Add photo"
              className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-[#3a3b3c] text-emerald-500 cursor-pointer transition flex items-center justify-center"
            >
              <ImageIcon size={22} />
              <input
                aria-label="Add a post photo"
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handleSelectPhotos(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>

            {/* 2. Recipe Option */}
            <button
              type="button"
              title={mode === "RECIPE" ? "Remove recipe details" : "Add recipe details"}
              onClick={() =>
                setMode((prev) => (prev === "RECIPE" ? "CASUAL" : "RECIPE"))
              }
              className={`p-2 rounded-full transition cursor-pointer flex items-center justify-center ${
                mode === "RECIPE"
                  ? "bg-red-50 dark:bg-red-950/40 text-[#e02f21] ring-2 ring-[#e02f21]"
                  : "hover:bg-gray-100 dark:hover:bg-[#3a3b3c] text-[#e02f21]"
              }`}
            >
              <ChefHat size={22} />
            </button>

            {/* 3. Poll Option */}
            <button
              type="button"
              title={mode === "POLL" ? "Remove poll" : "Create poll"}
              onClick={() =>
                setMode((prev) => (prev === "POLL" ? "CASUAL" : "POLL"))
              }
              className={`p-2 rounded-full transition cursor-pointer flex items-center justify-center ${
                mode === "POLL"
                  ? "bg-amber-50 dark:bg-amber-950/40 text-amber-500 ring-2 ring-amber-500"
                  : "hover:bg-gray-100 dark:hover:bg-[#3a3b3c] text-amber-500"
              }`}
            >
              <BarChart3 size={22} />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
          <span role="status">
            {saveStatus === "device-error" ? "Couldn’t save to this device. Keep the editor open and try again."
              : saveStatus === "conflict" ? saveError
              : saveStatus === "failed" ? `Saved on this device. ${saveError}`
              : saveStatus === "saved" ? "Draft saved to your account"
              : saveStatus === "device" ? demo ? "Draft saved on this device" : "Saved on this device. Syncing…"
              : "Your draft saves as you write"}
          </span>
          {saveStatus === "failed" && (
            <button type="button" className="font-semibold text-[#e02f21]" onClick={() => {
              void sync(buildRecord(), true).then(() => setSaveStatus("saved")).catch(showSaveError);
            }}>Retry sync</button>
          )}
          <button type="button" disabled={working} onClick={() => void finishEditing(true)} className="font-semibold text-[#e02f21]">
            View drafts
          </button>
        </div>
        <div className="flex">
          {/* Submit Post Button */}
          <Button
            type="submit"
            disabled={working}
            className="w-full py-3.5 text-base font-bold rounded-xl shadow-xs"
          >
            <span>{initialPublishVersion && !changed ? "Retry publish" : "Post"}</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default CreatePostModal;
