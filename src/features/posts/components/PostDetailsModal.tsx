import MediaPreviewImage from "../../../components/common/MediaPreviewImage";
import React, { useState, useEffect, useRef, useMemo, useCallback, useId } from "react";
import { Link } from "react-router";
import { useSession } from "../../../lib/auth-client";
import Avatar from "../../../components/ui/Avatar";
import { SkeletonLine, SkeletonRows } from "../../../components/ui/Skeleton";
import Modal from "../../../components/ui/Modal";
import postsApi from "../api/posts.api";
import type { CommentMediaReference, CommentPage } from "../types/post.types";
import {
  mediaKey, trackCommentMediaShare,
  type CommentMediaProvider, type SelectedMedia,
} from "../api/comment-media.api";
import { useCommentMedia } from "../hooks/useCommentMedia";
import friendsApi from "../../friends/api/friends.api";
import CommentMentionInput, { type MentionCandidate } from "./CommentMentionInput";
import EmojiPicker from "./EmojiPicker";
import CommentMediaPicker, { MediaAttribution } from "./CommentMediaPicker";
import PostActionBar from "./PostActionBar";
import { useToast } from "../../../context/ToastContext";
import PostIdentity from "./PostIdentity";
import PostCaption from "./PostCaption";
import SharedPostPreview from "./SharedPostPreview";
import PostPoll from "../../community/components/PostPoll";
import { useSocial } from "../../community/model/useSocial";
import RecipeExperience from "../../kitchen/components/RecipeExperience";
import SharePostModal from "./SharePostModal";
import PostMediaGrid from "./PostMediaGrid";
import {
  Heart,
  SendHorizontal,
  ImagePlus,
  Sticker,
  Loader2,
  ChefHat,
  Clock,
  Users,
  X,
  AlertTriangle,
} from "lucide-react";

interface PostDetailsModalProps {
  post: any;
  isOpen: boolean;
  inline?: boolean;
  hidePostContent?: boolean;
  hidePostMedia?: boolean;
  focusedCommentId?: string | null;
  showGroupIdentity?: boolean;
  onClose: () => void;
  onPostUpdated?: (data?: { commentCount: number }) => void;
  onCommentsChanged?: () => void;
  waitForCommentPage?: boolean;
  onRequireAuth?: () => void;
}

const formatRelativeTime = (dateString?: string) => {
  if (!dateString) return "";
  const d = new Date(dateString);
  const now = new Date();
  const diffSec = Math.floor((now.getTime() - d.getTime()) / 1000);
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays <= 3) return `${diffDays}d`;
  const diffWeeks = Math.floor(diffDays / 7);
  if (diffWeeks < 52) return `${diffWeeks}w`;
  return `${Math.floor(diffDays / 365)}y`;
};

const renderCommentContent = (content: string, mentionedUsers: any[] = []) => {
  if (!content) return null;

  // Build list of known mentioned users sorted by longest name first
  const knownUsers = Array.isArray(mentionedUsers)
    ? [...mentionedUsers]
        .filter((u) => u?.id && u?.name)
        .sort((a, b) => b.name.length - a.name.length)
    : [];

  if (knownUsers.length > 0) {
    const escaped = knownUsers.map((u) =>
      `@${u.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`
    );
    const regex = new RegExp(`(${escaped.join("|")})`, "gi");
    const parts = content.split(regex);
    if (parts.length > 1) {
      return (
        <span className="leading-relaxed">
          {parts.map((part, idx) => {
            const matchedUser = knownUsers.find(
              (u) => `@${u.name}`.toLowerCase() === part.toLowerCase()
            );
            if (matchedUser) {
              return (
                <Link
                  key={`${matchedUser.id}-${idx}`}
                  to={`/profile/${matchedUser.id}`}
                  className="font-bold text-[#e02f21] dark:text-red-400 hover:underline mr-0.5"
                >
                  {part}
                </Link>
              );
            }
            return <React.Fragment key={idx}>{part}</React.Fragment>;
          })}
        </span>
      );
    }
  }

  // Fallback highlight for leading @ReplyName or @handle tokens
  const handleParts = content.split(/(@[a-zA-Z0-9._-]{2,40})/g);
  if (handleParts.length > 1) {
    return (
      <span className="leading-relaxed">
        {handleParts.map((part, idx) =>
          part.startsWith("@") ? (
            <span
              key={idx}
              className="font-bold text-gray-900 dark:text-white mr-0.5"
            >
              {part}
            </span>
          ) : (
            <React.Fragment key={idx}>{part}</React.Fragment>
          )
        )}
      </span>
    );
  }

  const match = content.match(/^(@[^\s]+(?:\s+[^\s]+){0,2})\s*(.*)$/s);
  if (match) {
    const [, mention, rest] = match;
    return (
      <span className="leading-relaxed">
        <span className="font-bold text-gray-900 dark:text-white mr-1">
          {mention}
        </span>
        <span>{rest}</span>
      </span>
    );
  }
  return <span className="leading-relaxed">{content}</span>;
};

function pageThreads(page: CommentPage) {
  return page.focusedThread ? [...page.nodes, page.focusedThread] : page.nodes;
}

const commentImageTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const commentImageMaxBytes = 5 * 1024 * 1024;

function CommentImage({ src }: { src: string }) {
  return <MediaPreviewImage src={src} alt="Image attached to comment" previewWidth={400} className="mt-2 block max-h-64 max-w-full rounded-lg object-contain" />;
}

const PostDetailsModal: React.FC<PostDetailsModalProps> = ({
  post,
  isOpen,
  inline = false,
  hidePostContent = false,
  hidePostMedia = false,
  focusedCommentId,
  showGroupIdentity = true,
  onClose,
  onPostUpdated,
  onCommentsChanged,
  waitForCommentPage = false,
  onRequireAuth,
}) => {
  const { data: session } = useSession();
  const { user } = useSocial();
  const { notify } = useToast();
  const commentRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const commentsSectionRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const gifButtonRef = useRef<HTMLButtonElement>(null);
  const stickerButtonRef = useRef<HTMLButtonElement>(null);
  const [focusMediaSearch, setFocusMediaSearch] = useState(false);
  const mediaPickerId = useId();
  const submitRequest = useRef<symbol | null>(null);

  const initialCommentPage: CommentPage | undefined = post?.commentPage ?? undefined;
  const [comments, setComments] = useState<any[]>(() =>
    initialCommentPage && !waitForCommentPage ? pageThreads(initialCommentPage) : []
  );
  const [loadingComments, setLoadingComments] = useState(Boolean(post?.id && (waitForCommentPage || !initialCommentPage)));
  const [commentsError, setCommentsError] = useState(false);
  const [commentCursor, setCommentCursor] = useState<string>();
  const nextCommentsRequest = useRef<AbortController | null>(null);
  const postId = post?.id;
  const [commentInput, setCommentInput] = useState("");
  const [commentTotal, setCommentTotal] = useState<number | undefined>(post?.commentCount);
  const [sending, setSending] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>();
  const [pickerProvider, setPickerProvider] = useState<CommentMediaProvider | null>(null);
  const closeMediaPicker = useCallback(() => setPickerProvider(null), []);
  const [selectedMedia, setSelectedMedia] = useState<SelectedMedia | null>(null);
  const imageUpload = useRef<{ file: File; url: string } | null>(null);
  const [mentionedMap, setMentionedMap] = useState<Record<string, MentionCandidate>>({});
  const [friendCandidates, setFriendCandidates] = useState<MentionCandidate[]>([]);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  // Threading and Replies State
  const [expandedReplies, setExpandedReplies] = useState<Record<string, boolean>>({});
  const [replyingTo, setReplyingTo] = useState<{
    parentId: string;
    authorName: string;
  } | null>(null);

  // Inline Edit State
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [editingHasAttachment, setEditingHasAttachment] = useState(false);

  // Delete Confirmation Popup State
  const [commentToDelete, setCommentToDelete] = useState<{
    id: string;
    parentId?: string;
  } | null>(null);


  const isCommentsDisabled = Boolean(post?.isCommentDisabled);
  const token = session?.session?.token;
  const commentMedia = useCommentMedia(isOpen, comments, expandedReplies, Boolean(pickerProvider), user?.id, token);
  const mediaConfig = commentMedia.config.data;

  useEffect(() => {
    if (!imageFile) {
      setImagePreview(undefined);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  useEffect(() => {
    if (isOpen && postId) {
      setCommentInput("");
      setMentionedMap({});
      setReplyingTo(null);
      setEditingCommentId(null);
      setEditingText("");
      setCommentToDelete(null);
      setCommentTotal(post?.commentCount);
      setExpandedReplies({});
      setImageFile(null);
      setSelectedMedia(null);
      setPickerProvider(null);
      setSending(false);
      imageUpload.current = null;
    }
    return () => { submitRequest.current = null; };
  }, [isOpen, postId]);

  useEffect(() => {
    setFriendCandidates([]);
    if (!isOpen || !user?.id) return;
    let active = true;
    friendsApi.getAllFriends(token)
      .then((list) => {
        if (!active) return;
        setFriendCandidates((list || []).map((friend: any) => ({
          id: friend.id,
          name: friend.name,
          image: friend.image,
          username: friend.username,
          subtitle: friend.username ? `@${friend.username}` : "Friend",
        })));
      })
      .catch(() => {});
    return () => { active = false; };
  }, [isOpen, token, user?.id]);

  useEffect(() => {
    if (!isOpen || !postId) return;
    // GetPost already requests the first comment page while the preview is visible.
    if (waitForCommentPage) {
      setLoadingComments(true);
      return;
    }
    setCommentsError(false);
    setCommentCursor(initialCommentPage?.endCursor ?? undefined);

    if (initialCommentPage) {
      setComments(pageThreads(initialCommentPage));
      setCommentTotal(post?.commentCount);
      setLoadingComments(false);
    } else {
      const request = new AbortController();
      setComments([]);
      setLoadingComments(true);
      void postsApi.getPostComments(postId, user?.id, undefined, focusedCommentId, request.signal, token)
        .then((page) => {
          if (request.signal.aborted) return;
          setComments(pageThreads(page));
          setCommentCursor(page.endCursor ?? undefined);
        })
        .catch(() => {
          if (!request.signal.aborted) setCommentsError(true);
        })
        .finally(() => {
          if (!request.signal.aborted) setLoadingComments(false);
        });
      return () => {
        request.abort();
        nextCommentsRequest.current?.abort();
        nextCommentsRequest.current = null;
      };
    }

    return () => {
      nextCommentsRequest.current?.abort();
      nextCommentsRequest.current = null;
    };
  }, [isOpen, postId, user?.id, focusedCommentId, initialCommentPage, token, waitForCommentPage]);

  async function loadOlderComments() {
    if (!postId || nextCommentsRequest.current) return;
    const request = new AbortController();
    nextCommentsRequest.current = request;
    setLoadingComments(true);
    setCommentsError(false);
    try {
      const page = await postsApi.getPostComments(
        postId, user?.id, commentCursor, commentCursor ? undefined : focusedCommentId, request.signal, token,
      );
      if (request.signal.aborted) return;
      setComments((current) => {
        const existing = new Set(current.map((comment) => comment.id));
        return [...current, ...pageThreads(page).filter((comment) => !existing.has(comment.id))];
      });
      setCommentCursor(page.endCursor ?? undefined);
    } catch {
      if (!request.signal.aborted) setCommentsError(true);
    } finally {
      if (nextCommentsRequest.current === request) {
        nextCommentsRequest.current = null;
        setLoadingComments(false);
      }
    }
  }

  const focusedThread = focusedCommentId && comments.find((comment) =>
    comment.id === focusedCommentId || comment.replies?.some(
      (reply: { id: string }) => reply.id === focusedCommentId,
    ),
  );
  const focusedParentId = focusedThread && focusedThread.id !== focusedCommentId
    ? focusedThread.id
    : null;
  const focusedReplyVisible = Boolean(focusedParentId && expandedReplies[focusedParentId]);

  useEffect(() => {
    if (isOpen && focusedParentId) {
      setExpandedReplies((current) => ({ ...current, [focusedParentId]: true }));
    }
  }, [isOpen, focusedParentId]);

  useEffect(() => {
    if (isOpen && !loadingComments && focusedCommentId) {
      document.getElementById(`post-comment-${focusedCommentId}`)?.scrollIntoView({ block: "center" });
    }
  }, [isOpen, loadingComments, focusedCommentId, focusedReplyVisible]);

  const mentionCandidates = useMemo(() => {
    const seen = new Set<string>();
    const list: MentionCandidate[] = [];
    const pushUser = (u: any, subtitle?: string) => {
      if (!u?.id || u.id === user?.id || seen.has(u.id)) return;
      seen.add(u.id);
      list.push({
        id: u.id,
        name: u.name,
        image: u.image,
        username: u.username,
        subtitle: subtitle || (u.username ? `@${u.username}` : "Chef"),
      });
    };

    if (post?.author) pushUser(post.author, "Post author");
    comments.forEach((c: any) => {
      pushUser(c.user || c.author, "Commenter");
      (c.replies || []).forEach((r: any) => pushUser(r.user || r.author, "Replied"));
    });
    (post?.group?.members || []).forEach((m: any) =>
      pushUser(m.user || m, "Group member")
    );
    friendCandidates.forEach((f) => pushUser(f, f.subtitle));

    return list;
  }, [post?.author, post?.group?.members, comments, friendCandidates, user?.id]);

  if (!isOpen || !post) return null;

  // Toggle Like on comment / reply (real-time API + optimistic sync)
  const handleToggleLikeComment = async (commentId: string) => {
    if (!user) {
      onRequireAuth?.();
      return;
    }

    // Optimistically update
    setComments((prev) =>
      prev.map((c) => {
        if (c.id === commentId) {
          const nextHasLiked = !c.hasLiked;
          const currentCount = c.likeCount || 0;
          return {
            ...c,
            hasLiked: nextHasLiked,
            likeCount: nextHasLiked ? currentCount + 1 : Math.max(0, currentCount - 1),
          };
        }
        if (c.replies && c.replies.length > 0) {
          return {
            ...c,
            replies: c.replies.map((r: any) => {
              if (r.id === commentId) {
                const nextHasLiked = !r.hasLiked;
                const currentCount = r.likeCount || 0;
                return {
                  ...r,
                  hasLiked: nextHasLiked,
                  likeCount: nextHasLiked ? currentCount + 1 : Math.max(0, currentCount - 1),
                };
              }
              return r;
            }),
          };
        }
        return c;
      }),
    );

    try {
      const res = await postsApi.toggleCommentLike(commentId);
      if (res?.data) {
        onCommentsChanged?.();
        const { liked, likeCount: serverCount } = res.data;
        setComments((prev) =>
          prev.map((c) => {
            if (c.id === commentId) {
              return { ...c, hasLiked: liked, likeCount: serverCount };
            }
            if (c.replies && c.replies.length > 0) {
              return {
                ...c,
                replies: c.replies.map((r: any) =>
                  r.id === commentId
                    ? { ...r, hasLiked: liked, likeCount: serverCount }
                    : r,
                ),
              };
            }
            return c;
          }),
        );
      }
    } catch (err: any) {
      console.error("Failed to toggle comment like:", err);
    }
  };

  // Start Reply
  const handleStartReply = (topLevelCommentId: string, authorName: string) => {
    if (submitRequest.current) return;
    if (!user) {
      onRequireAuth?.();
      return;
    }
    setReplyingTo({ parentId: topLevelCommentId, authorName });
    setExpandedReplies((prev) => ({ ...prev, [topLevelCommentId]: true }));
    setCommentInput(`@${authorName} `);
    setTimeout(() => {
      commentRef.current?.focus();
    }, 50);
  };

  const handleSelectImage = (file: File | undefined) => {
    if (!file) return;
    if (!commentImageTypes.includes(file.type) || file.size === 0 || file.size > commentImageMaxBytes) {
      notify.error("Choose a JPEG, PNG, WebP, or GIF image under 5 MB.");
      return;
    }
    imageUpload.current = null;
    setSelectedMedia(null);
    setImageFile(file);
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = commentInput.trim();
    if ((!content && !imageFile && !selectedMedia) || submitRequest.current || loadingComments || isCommentsDisabled) return;
    if (!user) {
      onRequireAuth?.();
      return;
    }

    const request = Symbol();
    submitRequest.current = request;
    setSending(true);
    const parentId = replyingTo?.parentId || null;
    const mentionedUserIds = Object.values(mentionedMap)
      .filter((person) => content.toLowerCase().includes(`@${person.name.toLowerCase()}`))
      .map((person) => person.id);

    try {
      let imageUrl: string | undefined;
      if (imageFile) {
        if (imageUpload.current?.file === imageFile) {
          imageUrl = imageUpload.current.url;
        } else {
          const uploaded = await postsApi.uploadImage(imageFile, token, "comment-images");
          imageUrl = uploaded?.data?.url;
          if (!imageUrl) throw new Error("Could not upload your image.");
          if (submitRequest.current === request) imageUpload.current = { file: imageFile, url: imageUrl };
        }
      }
      const reference = selectedMedia ? { provider: selectedMedia.provider, id: selectedMedia.id } : undefined;
      const { data: saved } = await postsApi.addComment(
        post.id, content, parentId, token, user, mentionedUserIds, imageUrl, reference,
      );
      if (selectedMedia && mediaConfig) trackCommentMediaShare(selectedMedia, mediaConfig);
      if (submitRequest.current === request) {
        setComments((current) => parentId
          ? current.map((thread) => thread.id === parentId
            ? { ...thread, replies: [...(thread.replies || []), saved] }
            : thread)
          : [saved, ...current]);
        setCommentTotal((current) => (current ?? loadedCommentCount) + 1);
        if (parentId) setExpandedReplies((current) => ({ ...current, [parentId]: true }));
        setCommentInput("");
        setMentionedMap({});
        setReplyingTo(null);
        setImageFile(null);
        setSelectedMedia(null);
        imageUpload.current = null;
        requestAnimationFrame(() => commentRef.current?.focus({ preventScroll: true }));
      }
      onPostUpdated?.({ commentCount: totalCommentsCount + 1 });
    } catch (error) {
      if (submitRequest.current === request) {
        notify.error(error instanceof Error ? error.message : "Could not send your comment.");
      }
    } finally {
      if (submitRequest.current === request) {
        submitRequest.current = null;
        setSending(false);
      }
    }
  };

  // Start Inline Edit
  const handleStartEdit = (commentId: string, currentText: string, hasAttachment: boolean) => {
    setEditingCommentId(commentId);
    setEditingText(currentText);
    setEditingHasAttachment(hasAttachment);
  };

  // Save Inline Edit (Optimistic update: closes editor & renders new text immediately)
  const handleSaveEdit = async (commentId: string) => {
    const nextText = editingText.trim();
    if (!nextText && !editingHasAttachment) return;

    // 1. Immediately exit edit mode & reset input
    setEditingCommentId(null);
    setEditingText("");

    // 2. Backup previous comments in case of error
    const prevComments = [...comments];

    // 3. Immediately update UI state
    setComments((prev) =>
      prev.map((c) => {
        if (c.id === commentId) {
          return {
            ...c,
            content: nextText,
            updatedAt: new Date().toISOString(),
          };
        }
        if (c.replies && c.replies.length > 0) {
          return {
            ...c,
            replies: c.replies.map((r: any) =>
              r.id === commentId
                ? {
                    ...r,
                    content: nextText,
                    updatedAt: new Date().toISOString(),
                  }
                : r,
            ),
          };
        }
        return c;
      }),
    );

    // 4. API runs in background
    try {
      const res = await postsApi.updateComment(commentId, nextText);
      const updated = res.data;
      if (updated) {
        onCommentsChanged?.();
        setComments((prev) =>
          prev.map((c) => {
            if (c.id === commentId) {
              return { ...c, content: updated.content, mentionedUsers: updated.mentionedUsers };
            }
            if (c.replies && c.replies.length > 0) {
              return {
                ...c,
                replies: c.replies.map((r: any) =>
                  r.id === commentId ? { ...r, content: updated.content, mentionedUsers: updated.mentionedUsers } : r,
                ),
              };
            }
            return c;
          }),
        );
      }
    } catch (err: any) {
      // Rollback on failure
      setComments(prevComments);
      notify.error(err.message || "Failed to update comment");
    }
  };

  // Trigger Delete Confirmation Popup
  const handleRequestDelete = (commentId: string, parentId?: string) => {
    setCommentToDelete({ id: commentId, parentId });
  };

  // Confirm Delete (Optimistic update: closes popup & removes comment immediately)
  const handleConfirmDelete = async () => {
    if (!commentToDelete) return;
    const toDelete = commentToDelete;

    // 1. Close popup dialog immediately
    setCommentToDelete(null);

    // 2. Backup comments in case of failure
    const prevComments = [...comments];

    // 3. Immediately remove comment or reply from UI state
    if (toDelete.parentId) {
      setComments((prev) =>
        prev.map((c) =>
          c.id === toDelete.parentId
            ? {
                ...c,
                replies: (c.replies || []).filter(
                  (r: any) => r.id !== toDelete.id,
                ),
              }
            : c,
        ),
      );
    } else {
      setComments((prev) => prev.filter((c) => c.id !== toDelete.id));
    }

    // 4. API runs in background
    try {
      await postsApi.deleteComment(toDelete.id);
      const removedCount = toDelete.parentId
        ? 1
        : 1 + (prevComments.find((comment) => comment.id === toDelete.id)?.replies?.length ?? 0);
      setCommentTotal((current) => Math.max(0, (current ?? loadedCommentCount) - removedCount));
      onPostUpdated?.({ commentCount: Math.max(0, totalCommentsCount - removedCount) });
    } catch (err: any) {
      // Rollback on failure
      setComments(prevComments);
      notify.error(err.message || "Failed to delete comment");
    }
  };

  const isRecipe = post.postType === "RECIPE";
  const loadedCommentCount = comments.reduce(
    (acc, c) => acc + 1 + (c.replies?.length || 0),
    0,
  );

  const totalCommentsCount = commentTotal ?? loadedCommentCount;
  const canSend = Boolean(commentInput.trim() || imageFile || selectedMedia) && !sending && !loadingComments;
  const openMediaPicker = (provider: CommentMediaProvider, event: React.MouseEvent<HTMLButtonElement>) => {
    if (!user?.id) {
      onRequireAuth?.();
      return;
    }
    setFocusMediaSearch(event.detail === 0 || window.matchMedia("(pointer: fine)").matches);
    setPickerProvider((current) => current === provider ? null : provider);
  };

  const renderMedia = (reference: CommentMediaReference) => {
    const item = commentMedia.lookup?.get(mediaKey(reference));
    if (item) {
      return (
        <div className="mt-2 space-y-1">
          <img src={item.url} alt={item.title} loading="lazy" referrerPolicy="no-referrer"
            className="block max-h-56 max-w-full rounded-lg object-contain" />
          <MediaAttribution provider={item.provider} />
        </div>
      );
    }
    if (commentMedia.loading) return <SkeletonLine className="mt-2 h-20 w-32" />;
    const label = reference.provider === "GIPHY" ? "GIF" : "Sticker";
    return user?.id ? (
      <button type="button" onClick={commentMedia.retry} className="mt-2 block text-xs text-gray-600 hover:underline dark:text-gray-300">
        {label} unavailable. Try again
      </button>
    ) : <p className="mt-2 text-xs text-gray-600 dark:text-gray-300">Sign in to view this {label.toLowerCase()}.</p>;
  };

  const details = (
    <>
      <div className="flex flex-col">
        {/* Post Content */}
        {!hidePostContent && (
          <div className="p-4 sm:p-5 border-b border-gray-100 dark:border-gray-800 space-y-4">
            <PostIdentity post={post} showGroupIdentity={showGroupIdentity} />

            {/* Recipe Title & Badges */}
            {isRecipe && post.title && (
              <div className="space-y-2">
                <h4 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white flex items-center gap-2">
                  <ChefHat size={22} className="shrink-0 text-[#e02f21]" />
                  <span>{post.title}</span>
                </h4>

                <div className="flex items-center gap-2 flex-wrap text-sm sm:text-base">
                  {post.preparationTime && (
                    <span className="px-3 py-1 rounded-full bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:orange-400 font-semibold flex items-center gap-1.5">
                      <Clock size={14} />
                      <span>{post.preparationTime} mins</span>
                    </span>
                  )}
                  {post.servings && (
                    <span className="px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 font-semibold flex items-center gap-1.5">
                      <Users size={14} />
                      <span>{post.servings} servings</span>
                    </span>
                  )}
                  {post.cuisine && (
                    <span className="px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 font-semibold">
                      {post.cuisine}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Caption */}
            <PostCaption
              caption={post.caption}
              mentionedUsers={post.mentionedUsers}
              taggedUsers={post.taggedUsers}
              className="text-sm text-gray-800 dark:text-gray-200 whitespace-pre-line"
            />

            {post.postType === "POLL" && (
              <PostPoll
                post={post}
                onRequireAuth={onRequireAuth}
                onUpdatePoll={(_updatedPoll) => {
                  if (onPostUpdated) onPostUpdated();
                }}
              />
            )}
            {post.postType === "REPOST" && <SharedPostPreview post={post} />}

            {!hidePostMedia && post.postType !== "REPOST" && <PostMediaGrid post={post} compact />}
            {isRecipe && <RecipeExperience key={post.id} recipe={post} readOnly={!user} />}
            <PostActionBar
              post={post}
              commentCount={totalCommentsCount}
              commentDisabled={isCommentsDisabled}
              onComment={() => {
                if (!user && !isCommentsDisabled) {
                  onRequireAuth?.();
                  return;
                }
                if (commentRef.current) commentRef.current.focus();
                else commentsSectionRef.current?.scrollIntoView({ block: "nearest" });
              }}
              onShare={user ? () => setIsShareModalOpen(true) : undefined}
              onRequireAuth={onRequireAuth}
            />
          </div>
        )}

        {hidePostContent && isRecipe && (
          <div className="border-b border-gray-100 p-4 sm:p-5 dark:border-gray-800">
            <RecipeExperience key={post.id} recipe={post} readOnly={!user} />
          </div>
        )}

        {/* Comments Section */}
        <div ref={commentsSectionRef} className="p-4 sm:p-5 space-y-4 bg-gray-50/50 dark:bg-[#1e1f20]/50 flex-1">
          <div className="flex items-center justify-between">
            <h5 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
              Comments ({totalCommentsCount})
            </h5>
            {isCommentsDisabled && (
              <span className="text-xs font-semibold text-gray-400 bg-gray-100 dark:bg-[#2a2b2c] px-2.5 py-1 rounded-full">
                Commenting is off
              </span>
            )}
          </div>

          {loadingComments && !comments.length ? (
            <SkeletonRows label="Loading comments" count={2} />
          ) : comments.length > 0 ? (
            <div className={`space-y-4 pr-1 ${inline ? "" : "max-h-80 overflow-y-auto"}`}>
              {comments.map((comment) => {
                const commentAuthor = comment.user || comment.author;
                const authorName = commentAuthor?.name || "Home cook";
                const authorImage = commentAuthor?.image;
                const authorId = commentAuthor?.id || comment.userId;
                const canEdit = Boolean(user?.id && user.id === authorId && !comment.isPosting);
                const canDelete = Boolean(
                  user?.id &&
                    !comment.isPosting &&
                    (user.id === authorId ||
                      user.id === (post.authorId || post.author?.id) ||
                      ["ADMIN", "MODERATOR"].includes(user?.role)),
                );
                const replies = comment.replies || [];
                const repliesCount = replies.length;
                const isExpanded = Boolean(expandedReplies[comment.id]);
                const commentLikes = comment.likeCount || 0;

                return (
                  <div
                    key={comment.id}
                    id={`post-comment-${comment.id}`}
                    className={`relative group ${focusedCommentId === comment.id ? "rounded-xl ring-2 ring-red-300" : ""}`}
                  >
                    {/* Top Level Comment */}
                    <div className="flex gap-2.5 items-start">
                      <Link to={`/profile/${authorId}`} className="shrink-0">
                        <Avatar
                          src={authorImage}
                          alt={authorName}
                          size="sm"
                          className="w-8 h-8 rounded-full"
                        />
                      </Link>
                      <div className="flex-1 min-w-0">
                        {editingCommentId === comment.id ? (
                          <div className="w-full space-y-2">
                            <textarea
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              className="w-full p-2.5 text-base bg-white dark:bg-[#242526] border border-gray-300 dark:border-gray-700 rounded-xl focus:outline-none focus:border-[#e02f21] text-gray-900 dark:text-white resize-none"
                              rows={2}
                              autoFocus
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && !e.shiftKey) {
                                  e.preventDefault();
                                  handleSaveEdit(comment.id);
                                } else if (e.key === "Escape") {
                                  setEditingCommentId(null);
                                }
                              }}
                            />
                            <div className="flex items-center justify-end gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => setEditingCommentId(null)}
                                className="px-2.5 py-1 rounded-lg text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 font-medium cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveEdit(comment.id)}
                                disabled={!editingText.trim() && !editingHasAttachment}
                                className="px-3 py-1 rounded-lg bg-[#e02f21] text-white hover:bg-[#c22417] font-semibold disabled:opacity-50 flex items-center gap-1 cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="bg-gray-100 dark:bg-[#3a3b3c] px-3.5 py-2 rounded-2xl inline-block max-w-[92%] shadow-2xs">
                              <Link
                                to={`/profile/${authorId}`}
                                className="text-base font-semibold text-gray-900 dark:text-white hover:underline block"
                              >
                                {authorName}
                              </Link>
                              {comment.content && (
                                <div className="mt-0.5 whitespace-pre-wrap break-words text-base text-gray-800 dark:text-gray-200">
                                  {renderCommentContent(comment.content, comment.mentionedUsers)}
                                </div>
                              )}
                              {comment.imageUrl && <CommentImage src={comment.imageUrl} />}
                              {comment.media && renderMedia(comment.media)}
                            </div>

                            {/* Action Row & Like Count Badge */}
                            {comment.isPosting ? (
                              <div className="flex items-center gap-1.5 text-meta text-gray-500 ml-3 mt-0.5 italic">
                                <Loader2 size={11} className="animate-spin text-gray-400" />
                                <span>Posting...</span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-3 text-xs text-gray-500 font-semibold ml-3 mt-0.5">
                                <time dateTime={comment.createdAt} className="text-timestamp font-normal">{formatRelativeTime(comment.createdAt)}</time>
                                <button
                                  type="button"
                                  onClick={() => handleToggleLikeComment(comment.id)}
                                  className={`hover:underline cursor-pointer transition ${
                                    comment.hasLiked
                                      ? "text-rose-600 dark:text-rose-400 font-bold"
                                      : ""
                                  }`}
                                >
                                  Like
                                </button>
                                {!isCommentsDisabled && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleStartReply(comment.id, authorName)
                                    }
                                    className="hover:underline cursor-pointer"
                                  >
                                    Reply
                                  </button>
                                )}
                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleStartEdit(comment.id, comment.content, Boolean(comment.imageUrl || comment.media))
                                    }
                                    className="hover:underline cursor-pointer text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                                  >
                                    Edit
                                  </button>
                                )}
                                {canDelete && (
                                  <button
                                    type="button"
                                    onClick={() => handleRequestDelete(comment.id)}
                                    className="hover:underline cursor-pointer text-red-500/80 hover:text-red-600"
                                  >
                                    Delete
                                  </button>
                                )}

                                {/* Comment Like Reaction Badge with Count */}
                                {commentLikes > 0 && (
                                  <span className="inline-flex items-center gap-1 bg-white dark:bg-[#242526] px-1.5 py-0.5 rounded-full shadow-2xs border border-gray-100 dark:border-gray-700/60 text-meta font-bold text-gray-600 dark:text-gray-300 ml-1">
                                    <span className="w-3.5 h-3.5 rounded-full bg-rose-500 flex items-center justify-center text-white shrink-0">
                                      <Heart size={8} fill="white" className="text-white" />
                                    </span>
                                    <span>{commentLikes}</span>
                                  </span>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {/* Replies Collapsed: "View X reply/replies" with Curved Connector Line */}
                    {repliesCount > 0 && !isExpanded && (
                      <div className="flex items-center ml-4 mt-1 pl-2">
                        <div className="w-6 h-4 border-l-2 border-b-2 border-gray-300 dark:border-gray-600 rounded-bl-xl mr-2 -translate-y-2" />
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedReplies((prev) => ({
                              ...prev,
                              [comment.id]: true,
                            }))
                          }
                          className="text-xs font-bold text-gray-600 dark:text-gray-300 hover:text-[#e02f21] dark:hover:text-[#e02f21] hover:underline flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>
                            View {repliesCount}{" "}
                            {repliesCount === 1 ? "reply" : "replies"}
                          </span>
                        </button>
                      </div>
                    )}

                    {/* Replies Expanded: Vertical Line Tree */}
                    {repliesCount > 0 && isExpanded && (
                      <div className="relative ml-4 pl-6 sm:pl-8 border-l-2 border-gray-200 dark:border-gray-700 space-y-3 mt-2.5">
                        {replies.map((reply: any) => {
                          const replyAuthor = reply.user || reply.author;
                          const replyAuthorName = replyAuthor?.name || "Home cook";
                          const replyAuthorImage = replyAuthor?.image;
                          const replyAuthorId = replyAuthor?.id || reply.userId;
                          const replyCanEdit = Boolean(
                            user?.id && user.id === replyAuthorId && !reply.isPosting,
                          );
                          const replyCanDelete = Boolean(
                            user?.id &&
                              !reply.isPosting &&
                              (user.id === replyAuthorId ||
                                user.id === (post.authorId || post.author?.id) ||
                                ["ADMIN", "MODERATOR"].includes(user?.role)),
                          );
                          const replyLikes = reply.likeCount || 0;

                          return (
                            <div
                              key={reply.id}
                              id={`post-comment-${reply.id}`}
                              className={`relative flex gap-2.5 items-start ${focusedCommentId === reply.id ? "rounded-xl ring-2 ring-red-300" : ""}`}
                            >
                              {/* Curved branch to reply avatar */}
                              <div className="absolute -left-6 sm:-left-8 top-3.5 w-4 sm:w-6 h-3 border-b-2 border-gray-200 dark:border-gray-700" />
                              <Link
                                to={`/profile/${replyAuthorId}`}
                                className="shrink-0"
                              >
                                <Avatar
                                  src={replyAuthorImage}
                                  alt={replyAuthorName}
                                  size="xs"
                                  className="w-6 h-6 sm:w-7 sm:h-7 rounded-full"
                                />
                              </Link>
                              <div className="flex-1 min-w-0">
                                {editingCommentId === reply.id ? (
                                  <div className="w-full space-y-2">
                                    <textarea
                                      value={editingText}
                                      onChange={(e) =>
                                        setEditingText(e.target.value)
                                      }
                                      className="w-full p-2 text-base bg-white dark:bg-[#242526] border border-gray-300 dark:border-gray-700 rounded-xl focus:outline-none focus:border-[#e02f21] text-gray-900 dark:text-white resize-none"
                                      rows={2}
                                      autoFocus
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter" && !e.shiftKey) {
                                          e.preventDefault();
                                          handleSaveEdit(reply.id);
                                        } else if (e.key === "Escape") {
                                          setEditingCommentId(null);
                                        }
                                      }}
                                    />
                                    <div className="flex items-center justify-end gap-2 text-xs">
                                      <button
                                        type="button"
                                        onClick={() => setEditingCommentId(null)}
                                        className="px-2 py-0.5 rounded-lg text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 font-medium cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleSaveEdit(reply.id)}
                                        disabled={!editingText.trim() && !editingHasAttachment}
                                        className="px-3 py-0.5 rounded-lg bg-[#e02f21] text-white hover:bg-[#c22417] font-semibold disabled:opacity-50 flex items-center gap-1 cursor-pointer"
                                      >
                                        Save
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <>
                                    <div className="bg-gray-100 dark:bg-[#3a3b3c] px-3 py-1.5 rounded-2xl inline-block max-w-[92%] shadow-2xs">
                                      <Link
                                        to={`/profile/${replyAuthorId}`}
                                        className="text-base font-semibold text-gray-900 dark:text-white hover:underline block"
                                      >
                                        {replyAuthorName}
                                      </Link>
                                      {reply.content && (
                                        <div className="mt-0.5 whitespace-pre-wrap break-words text-base text-gray-800 dark:text-gray-200">
                                          {renderCommentContent(reply.content, reply.mentionedUsers)}
                                        </div>
                                      )}
                                      {reply.imageUrl && <CommentImage src={reply.imageUrl} />}
                                      {reply.media && renderMedia(reply.media)}
                                    </div>

                                    {reply.isPosting ? (
                                      <div className="flex items-center gap-1.5 text-meta text-gray-500 ml-3 mt-0.5 italic">
                                        <Loader2 size={11} className="animate-spin text-gray-400" />
                                        <span>Posting...</span>
                                      </div>
                                    ) : (
                                      <div className="flex items-center gap-3 text-xs text-gray-500 font-semibold ml-3 mt-0.5">
                                        <time dateTime={reply.createdAt} className="text-timestamp font-normal">
                                          {formatRelativeTime(reply.createdAt)}
                                        </time>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleToggleLikeComment(reply.id)
                                          }
                                          className={`hover:underline cursor-pointer transition ${
                                            reply.hasLiked
                                              ? "text-rose-600 dark:text-rose-400 font-bold"
                                              : ""
                                          }`}
                                        >
                                          Like
                                        </button>
                                        {!isCommentsDisabled && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleStartReply(
                                                comment.id,
                                                replyAuthorName,
                                              )
                                            }
                                            className="hover:underline cursor-pointer"
                                          >
                                            Reply
                                          </button>
                                        )}
                                        {replyCanEdit && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleStartEdit(
                                                reply.id,
                                                reply.content,
                                                Boolean(reply.imageUrl || reply.media),
                                              )
                                            }
                                            className="hover:underline cursor-pointer text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                                          >
                                            Edit
                                          </button>
                                        )}
                                        {replyCanDelete && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleRequestDelete(
                                                reply.id,
                                                comment.id,
                                              )
                                            }
                                            className="hover:underline cursor-pointer text-red-500/80 hover:text-red-600"
                                          >
                                            Delete
                                          </button>
                                        )}

                                        {/* Reply Like Reaction Badge with Count */}
                                        {replyLikes > 0 && (
                                          <span className="inline-flex items-center gap-1 bg-white dark:bg-[#242526] px-1.5 py-0.5 rounded-full shadow-2xs border border-gray-100 dark:border-gray-700/60 text-meta font-bold text-gray-600 dark:text-gray-300 ml-1">
                                            <span className="w-3.5 h-3.5 rounded-full bg-rose-500 flex items-center justify-center text-white shrink-0">
                                              <Heart size={8} fill="white" className="text-white" />
                                            </span>
                                            <span>{replyLikes}</span>
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedReplies((prev) => ({
                              ...prev,
                              [comment.id]: false,
                            }))
                          }
                          className="text-xs font-semibold text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:underline cursor-pointer block pt-1"
                        >
                          Hide replies
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : commentsError ? null : (
            <p className="text-sm text-gray-400 py-3 text-center">
              No comments yet. Start the conversation!
            </p>
          )}
          {loadingComments && comments.length > 0 && <SkeletonRows label="Loading older comments" count={2} />}
          {!loadingComments && (commentCursor || commentsError) && (
            <button
              type="button"
              onClick={() => void loadOlderComments()}
              className="text-sm font-semibold text-[#e02f21] hover:underline disabled:opacity-60"
            >
              {commentsError ? "Couldn’t load comments. Try again" : "View older comments"}
            </button>
          )}

          {/* Add Comment Input Form / Comments Disabled Message */}
          {isCommentsDisabled ? (
            <div className="p-3.5 rounded-xl bg-gray-100 dark:bg-[#242526] border border-gray-200 dark:border-gray-800 text-xs sm:text-sm text-gray-500 dark:text-gray-400 text-center font-medium">
              Commenting has been turned off for this post.
            </div>
          ) : !user ? (
            <button
              type="button"
              onClick={onRequireAuth}
              className="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#e02f21] hover:bg-red-50 dark:bg-[#242526] dark:hover:bg-red-950/30"
            >
              Log in to comment
            </button>
          ) : (
            <div>
              {/* Replying banner */}
              {replyingTo && (
                <div className="flex items-center justify-between px-3 py-1.5 mb-1.5 bg-gray-100 dark:bg-gray-800 rounded-lg text-xs text-gray-600 dark:text-gray-300">
                  <span>
                    Replying to{" "}
                    <span className="font-bold text-gray-900 dark:text-white">
                      @{replyingTo.authorName}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={sending}
                    aria-label="Cancel reply"
                    onClick={() => {
                      setReplyingTo(null);
                      setCommentInput("");
                    }}
                    className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-0.5 rounded cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <form onSubmit={handleAddComment} className="flex items-start gap-2.5 pt-1">
                <Avatar src={user?.image} alt={user?.name} size="sm" className="mt-1.5" />
                <div className="min-w-0 flex-1 rounded-2xl border border-gray-200 bg-white px-2.5 py-1.5 dark:border-gray-700 dark:bg-[#242526]">
                  <CommentMentionInput
                    inputRef={commentRef}
                    value={commentInput}
                    onChange={setCommentInput}
                    onSubmit={() => commentRef.current?.form?.requestSubmit()}
                    rows={1}
                    inputClassName="field-sizing-content min-h-9 max-h-28 w-full resize-none bg-transparent py-1.5 text-base outline-none placeholder:text-gray-500 dark:placeholder:text-gray-400"
                    disabled={sending}
                    candidates={mentionCandidates}
                    currentUserId={user?.id}
                    onSelectMention={(person) =>
                      setMentionedMap((prev) => ({ ...prev, [person.id]: person }))
                    }
                    label={replyingTo ? "Write a reply" : "Write a comment"}
                    placeholder={replyingTo ? `Reply to ${replyingTo.authorName}…` : "Write a comment…"}
                  />
                  {(imagePreview || selectedMedia) && (
                    <div className="relative my-1.5 inline-block max-w-full">
                      <img src={selectedMedia?.url ?? imagePreview}
                        alt={selectedMedia ? `${selectedMedia.provider === "GIPHY" ? "GIF" : "Sticker"} preview` : "Comment image preview"}
                        referrerPolicy="no-referrer" className="block max-h-28 max-w-full rounded-lg object-contain" />
                      {selectedMedia && <MediaAttribution provider={selectedMedia.provider} />}
                      <button
                        type="button"
                        aria-label={selectedMedia ? "Remove animated attachment" : "Remove attached image"}
                        disabled={sending}
                        onClick={() => {
                          setImageFile(null);
                          setSelectedMedia(null);
                          imageUpload.current = null;
                        }}
                        className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-gray-900/75 text-white hover:bg-gray-900"
                      ><X size={15} aria-hidden="true" /></button>
                    </div>
                  )}
                  <div className="flex items-center gap-1">
                    <EmojiPicker inputRef={commentRef} value={commentInput} onChange={setCommentInput} disabled={sending} />
                    <input
                      ref={imageInputRef}
                      type="file"
                      aria-label="Comment image"
                      accept={commentImageTypes.join(",")}
                      className="hidden"
                      onChange={(event) => {
                        handleSelectImage(event.target.files?.[0]);
                        event.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      aria-label="Attach image"
                      title="Attach image"
                      disabled={sending}
                      onClick={() => user ? imageInputRef.current?.click() : onRequireAuth?.()}
                      className="grid size-9 place-items-center rounded-lg text-gray-600 hover:bg-gray-100 disabled:opacity-50 dark:text-gray-300 dark:hover:bg-[#3a3b3c]"
                    ><ImagePlus size={19} aria-hidden="true" /></button>
                    {(!mediaConfig || mediaConfig.giphyKey || pickerProvider === "GIPHY") && (
                      <button type="button" aria-label="Add GIF" title="Add GIF" disabled={sending}
                        ref={gifButtonRef} aria-expanded={pickerProvider === "GIPHY"}
                        aria-controls={pickerProvider === "GIPHY" ? mediaPickerId : undefined}
                        onClick={(event) => openMediaPicker("GIPHY", event)}
                        className="grid size-9 place-items-center rounded-lg text-gray-600 hover:bg-gray-100 aria-expanded:bg-red-50 aria-expanded:text-[#e02f21] disabled:opacity-50 dark:text-gray-300 dark:hover:bg-[#3a3b3c] dark:aria-expanded:bg-red-950/40"
                      ><span aria-hidden="true" className="rounded-sm border border-current px-0.5 text-[10px] font-bold leading-tight">GIF</span></button>
                    )}
                    {(!mediaConfig || mediaConfig.klipyKey || pickerProvider === "KLIPY") && (
                      <button type="button" aria-label="Add sticker" title="Add sticker" disabled={sending}
                        ref={stickerButtonRef} aria-expanded={pickerProvider === "KLIPY"}
                        aria-controls={pickerProvider === "KLIPY" ? mediaPickerId : undefined}
                        onClick={(event) => openMediaPicker("KLIPY", event)}
                        className="grid size-9 place-items-center rounded-lg text-gray-600 hover:bg-gray-100 aria-expanded:bg-red-50 aria-expanded:text-[#e02f21] disabled:opacity-50 dark:text-gray-300 dark:hover:bg-[#3a3b3c] dark:aria-expanded:bg-red-950/40"
                      ><Sticker size={19} aria-hidden="true" /></button>
                    )}
                    <button
                      type="submit"
                      disabled={!canSend}
                      aria-label={sending ? "Sending comment" : replyingTo ? "Send reply" : "Send comment"}
                      className="ml-auto grid size-9 place-items-center rounded-lg text-[#e02f21] hover:bg-red-50 disabled:text-gray-400 dark:hover:bg-red-950/30"
                    >
                      {sending ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <SendHorizontal size={18} aria-hidden="true" />}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Delete Comment Popup Modal */}
      <Modal
        isOpen={Boolean(commentToDelete)}
        onClose={() => setCommentToDelete(null)}
        title="Delete comment?"
        maxWidth="max-w-sm"
      >
        <div className="p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-950/50 flex items-center justify-center text-[#e02f21] shrink-0">
              <AlertTriangle size={20} />
            </div>
            <div>
              <p className="font-bold text-sm text-gray-900 dark:text-white">
                Delete this comment?
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Are you sure you want to delete this comment? This action cannot be undone.
              </p>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setCommentToDelete(null)}
              className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-white bg-[#e02f21] hover:bg-[#c92518] transition cursor-pointer flex items-center gap-1.5"
            >
              Delete
            </button>
          </div>
        </div>
      </Modal>

      {/* Share Post Modal Popup */}
      <SharePostModal
        post={post}
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        onShared={() => {
          onPostUpdated?.();
        }}
      />
      {pickerProvider && (
        <CommentMediaPicker
          key={pickerProvider}
          id={mediaPickerId}
          anchorRef={pickerProvider === "GIPHY" ? gifButtonRef : stickerButtonRef}
          focusSearch={focusMediaSearch}
          provider={pickerProvider}
          config={mediaConfig}
          configLoading={commentMedia.config.isFetching}
          configError={commentMedia.config.isError}
          retryConfig={() => void commentMedia.config.refetch()}
          onClose={closeMediaPicker}
          onSelect={(item) => {
            setImageFile(null);
            imageUpload.current = null;
            setSelectedMedia(item);
            closeMediaPicker();
            if (window.matchMedia("(pointer: fine)").matches) {
              requestAnimationFrame(() => commentRef.current?.focus({ preventScroll: true }));
            }
          }}
        />
      )}
    </>
  );

  return inline ? details : (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={post.author?.name ? `${post.author.name}'s post` : "Post details"}
      maxWidth="max-w-2xl"
    >
      {details}
    </Modal>
  );
};

export default PostDetailsModal;
