import { gql } from "@apollo/client";
import { kitchenRequests, type Page } from "./recipe-library.api";
import type { Draft } from "../model/kitchen-store";
import type { Post } from "../../posts/types/post.types";

export type DraftDestination = { id: string; slug: string; name: string; privacy: string };
export type DraftSummary = {
  id: string;
  version: number;
  mode: string;
  title: string;
  preview: string;
  pollQuestion: string;
  updatedAt: string;
  groupId: string | null;
  group: DraftDestination | null;
  hasPhotos: boolean;
};

const LIST = gql`
  query MyPostDrafts($accountId: ID!, $search: String, $after: String) {
    myPostDrafts(accountId: $accountId, search: $search, after: $after) {
      endCursor
      nodes {
        id version mode title preview pollQuestion updatedAt groupId hasPhotos
        group { id slug name privacy }
      }
    }
  }
`;
const DETAIL = gql`
  query MyPostDraft($accountId: ID!, $id: ID!) {
    myPostDraft(accountId: $accountId, id: $id) {
      id version mode title caption groupId photoIds updatedAt
      group { id slug name privacy }
      content {
        audience ingredients ingredientInput preparationTime servings cuisine legacyImages
        poll { question options multiple expiresAt }
        instructions { title details }
        mentionedPeople { id name username }
        taggedPeople { id name username }
      }
    }
  }
`;
const SAVE = gql`
  mutation SavePostDraft($accountId: ID!, $id: ID!, $version: Int, $input: PostDraftInput!) {
    savePostDraft(accountId: $accountId, id: $id, version: $version, input: $input) { version updatedAt photoIds }
  }
`;
const IMPORT = gql`
  mutation ImportPostDraft($accountId: ID!, $id: ID!, $input: PostDraftInput!) {
    importPostDraft(accountId: $accountId, id: $id, input: $input) { version updatedAt photoIds }
  }
`;
const REMOVE = gql`
  mutation DeletePostDraft($accountId: ID!, $id: ID!, $version: Int!) { deletePostDraft(accountId: $accountId, id: $id, version: $version) }
`;
const PUBLISH = gql`
  mutation PublishPostDraft($accountId: ID!, $id: ID!, $version: Int!) {
    publishPostDraft(accountId: $accountId, id: $id, version: $version) { id status groupId }
  }
`;
const UPLOAD_PHOTO = gql`
  mutation UploadPostDraftPhoto($accountId: ID!, $draftId: ID!, $id: ID!, $input: DraftPhotoChunkInput!) {
    uploadPostDraftPhoto(accountId: $accountId, draftId: $draftId, id: $id, input: $input)
  }
`;
const DOWNLOAD_PHOTO = gql`
  query MyPostDraftPhoto($accountId: ID!, $draftId: ID!, $id: ID!, $offset: Int!) {
    myPostDraftPhoto(accountId: $accountId, draftId: $draftId, id: $id, offset: $offset) { size mimeType base64 }
  }
`;

type DraftState = { version: number; updatedAt: string; photoIds: string[] };
type DraftDetail = Omit<Draft, "image" | "images"> & {
  content: Pick<Draft, "audience" | "poll" | "ingredients" | "ingredientInput" | "instructions" |
    "preparationTime" | "servings" | "cuisine" | "taggedPeople" | "mentionedPeople"> & { legacyImages: string[] | null };
};
type PhotoChunk = { size: number; mimeType: string; base64: string };

const chunkSize = 1024 * 1024;
const person = ({ id, name, username }: NonNullable<Draft["mentionedPeople"]>[number]) => ({
  id, name, username: username ?? null,
});

export function draftLegacyImages(draft: Draft) {
  return (draft.images?.length ? draft.images : [draft.image]).filter((url) => /^https:\/\//i.test(url));
}

function draftInput(draft: Draft) {
  const { mode, title, caption, groupId, ingredients, instructions, preparationTime, servings, cuisine } = draft;
  const poll = mode === "POLL" && draft.poll;
  return {
    mode, title, caption, groupId: groupId || null, photoIds: draft.photoIds ?? [],
    content: {
      audience: groupId ? null : draft.audience ?? "PUBLIC",
      poll: poll ? { question: poll.question, options: poll.options, multiple: poll.multiple, expiresAt: poll.expiresAt || null } : null,
      ingredients, ingredientInput: draft.ingredientInput || null,
      instructions: instructions.map(({ title, details }) => ({ title, details })),
      preparationTime, servings, cuisine,
      mentionedPeople: draft.mentionedPeople?.map(person) ?? [],
      taggedPeople: draft.taggedPeople?.map(person) ?? [],
      legacyImages: draftLegacyImages(draft),
    },
  };
}

export function postDraftApi(token: string | null | undefined, accountId: string) {
  const { query, mutate } = kitchenRequests(token);
  return {
    list: (search: string, after: string | null, signal?: AbortSignal) =>
      query<Page<DraftSummary>>(LIST, "myPostDrafts", { accountId, search, after }, signal),
    detail: async (id: string, signal?: AbortSignal): Promise<Draft | null> => {
      const row = await query<DraftDetail | null>(DETAIL, "myPostDraft", { accountId, id }, signal);
      if (!row) return null;
      const { content, ...details } = row;
      const { legacyImages, ...fields } = content;
      return { ...fields, ...details, images: legacyImages ?? [], image: legacyImages?.[0] ?? "" };
    },
    save: (draft: Draft) => mutate<DraftState>(SAVE, "savePostDraft", {
      accountId, id: draft.id, version: draft.version ?? null, input: draftInput(draft),
    }),
    import: (draft: Draft) => mutate<DraftState>(IMPORT, "importPostDraft", { accountId, id: draft.id, input: draftInput(draft) }),
    remove: (id: string, version: number) => mutate<boolean>(REMOVE, "deletePostDraft", { accountId, id, version }),
    publish: (id: string, version: number) =>
      mutate<Pick<Post, "id" | "status" | "groupId">>(PUBLISH, "publishPostDraft", { accountId, id, version }),
    uploadPhoto: async (draftId: string, id: string, file: File) => {
      for (let offset = 0; offset < file.size;) {
        const chunk = file.slice(offset, offset + chunkSize);
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(",")[1]);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(chunk);
        });
        const next = await mutate<number>(UPLOAD_PHOTO, "uploadPostDraftPhoto", {
          accountId, draftId, id, input: { size: file.size, offset, mimeType: file.type, base64 },
        });
        if (next <= offset || next > file.size) throw new Error("Couldn’t save this photo.");
        offset = next;
      }
    },
    photo: async (draftId: string, id: string, signal?: AbortSignal) => {
      const parts: BlobPart[] = [];
      for (let offset = 0;; offset += chunkSize) {
        await Promise.resolve();
        signal?.throwIfAborted();
        const part = await query<PhotoChunk | null>(DOWNLOAD_PHOTO, "myPostDraftPhoto", { accountId, draftId, id, offset }, signal);
        if (!part) throw new Error("This photo hasn’t finished syncing.");
        parts.push(Uint8Array.from(atob(part.base64), (char) => char.charCodeAt(0)));
        if (offset + chunkSize >= part.size) return new Blob(parts, { type: part.mimeType });
      }
    },
  };
}
