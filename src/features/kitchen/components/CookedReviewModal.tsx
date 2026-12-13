import { useState, type FormEvent } from "react";
import { ImagePlus, Star, X } from "lucide-react";
import Modal from "../../../components/ui/Modal";
import Button from "../../../components/ui/Button";
import { useToast } from "../../../context/ToastContext";
import { reviewPhotoUrl, type Review, type ReviewPhoto as PhotoInput } from "../api/recipe-library.api";
import { useRecipeReviewActions, useRecipeReviews } from "../model/useRecipeReviews";
import type { Recipe } from "../model/recipe-utils";
import ReviewPhoto from "./ReviewPhoto";

const photoTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];

function readPhotoUrl(value?: string) {
  const match = value?.match(/^data:(image\/[a-z]+);base64,(.+)$/);
  return match && photoTypes.includes(match[1]) ? { mimeType: match[1], base64: match[2] } : undefined;
}

export default function CookedReviewModal({ recipe, onClose }: { recipe: Recipe; onClose: () => void }) {
  const { own, query, demo } = useRecipeReviews(recipe.id);
  return (
    <Modal isOpen onClose={onClose} title={own ? "Edit your review" : "I cooked this"} subtitle={recipe.title} maxWidth="max-w-lg">
      {!demo && query.isPending ? (
        <div role="status" aria-label="Loading your review" className="p-5 space-y-3 animate-pulse">
          <div className="h-10 w-48 rounded-xl bg-gray-100 dark:bg-gray-800" />
          <div className="h-32 rounded-xl bg-gray-100 dark:bg-gray-800" />
        </div>
      ) : !demo && query.isError && !query.data ? (
        <div role="alert" className="p-5">
          <p>Couldn’t load your review.</p>
          <Button className="mt-3" variant="secondary" onClick={() => void query.refetch()}>Try again</Button>
        </div>
      ) : (
        <ReviewForm recipe={recipe} existing={own ?? undefined} demo={demo} onClose={onClose} />
      )}
    </Modal>
  );
}

function ReviewForm({ recipe, existing, demo, onClose }: {
  recipe: Recipe; existing?: Review; demo: boolean; onClose: () => void;
}) {
  const actions = useRecipeReviewActions(recipe.id);
  const { notify } = useToast();
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [text, setText] = useState(existing?.text ?? "");
  const [photo, setPhoto] = useState<PhotoInput | null>();
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const isClosed = Boolean(recipe.isCommentDisabled);

  async function selectPhoto(file?: File) {
    if (!file) return;
    if (!photoTypes.includes(file.type) || file.size > 1_500_000) {
      setError("Choose a JPEG, PNG, WebP, or GIF up to 1.5 MB.");
      return;
    }
    setReading(true);
    setError("");
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const image = readPhotoUrl(data);
      if (!image) throw new Error();
      setPhoto(image);
    } catch {
      setError("Couldn’t read that image. Try another photo.");
    } finally {
      setReading(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!confirmDelete && (isClosed || !rating || text.trim().length < 10 || reading)) return;
    setBusy(true);
    setError("");
    try {
      if (confirmDelete) {
        await actions.remove();
        notify.success("Review deleted");
      } else {
        await actions.save({ rating, text: text.trim(), photo });
        notify.success(existing ? "Review updated" : "Review posted");
      }
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Couldn’t save your review.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="p-5 sm:p-6 space-y-5">
      {confirmDelete ? (
        <p>Delete your review and its photo?</p>
      ) : (
        <>
          {isClosed && <p role="status" className="text-gray-500 dark:text-gray-400">Reviews are turned off for this recipe.</p>}
          {actions.legacy && !existing && (
            <Button size="sm" variant="secondary" disabled={busy || isClosed} onClick={() => {
              const draft = actions.legacy;
              if (!draft) return;
              setRating(draft.rating);
              setText(draft.text);
              setPhoto(readPhotoUrl(draft.image));
            }}>
              Use review saved on this device
            </Button>
          )}
          <fieldset disabled={busy || isClosed} className="space-y-5">
            <div>
              <span id="cooked-rating" className="block font-semibold mb-2">Your rating</span>
              <div className="flex flex-wrap gap-1" role="radiogroup" aria-labelledby="cooked-rating">
                {[1, 2, 3, 4, 5].map((value) => (
                  <label key={value} className="p-2 rounded-lg cursor-pointer text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/20 has-focus-visible:outline-2 has-focus-visible:outline-offset-2">
                    <input className="sr-only" name="rating" type="radio" checked={rating === value}
                      onChange={() => setRating(value)} aria-label={value === 1 ? "1 star" : `${value} stars`} />
                    <Star size={25} fill={value <= rating ? "currentColor" : "none"} aria-hidden />
                  </label>
                ))}
              </div>
            </div>
            <label className="block font-semibold">
              Your cooking experience
              <textarea required minLength={10} maxLength={1200} rows={4} value={text}
                onChange={(event) => setText(event.target.value)} placeholder="How did it turn out? What would you change?"
                className="kitchen-input block w-full mt-2 resize-y font-normal" />
            </label>
            {photo ? (
              <div className="relative rounded-xl overflow-hidden">
                <img src={reviewPhotoUrl(photo)} alt="Your cooked dish" className="max-h-56 w-full rounded-lg object-contain" />
                <button type="button" aria-label="Remove cooking photo" onClick={() => setPhoto(null)}
                  className="absolute top-2 right-2 p-2 bg-black/60 text-white rounded-full">
                  <X size={18} />
                </button>
              </div>
            ) : photo === undefined && existing?.hasPhoto ? (
              <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">Attached photo</span>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setPhoto(null)}>Remove photo</Button>
                </div>
                <ReviewPhoto review={existing} />
              </div>
            ) : (
              <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-gray-300 dark:border-gray-600 p-4 font-semibold text-gray-600 dark:text-gray-300 cursor-pointer">
                <ImagePlus size={20} aria-hidden />
                {reading ? "Reading photo…" : "Add a photo of your dish"}
                <input type="file" accept={photoTypes.join(",")} className="sr-only" aria-label="Photo of your cooked dish"
                  disabled={reading} onChange={(event) => void selectPhoto(event.target.files?.[0])} />
              </label>
            )}
          </fieldset>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {demo ? "Your review is saved on this device." : "People who can view this recipe can see your review."}
          </p>
        </>
      )}
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 dark:border-gray-700 pt-4">
        {existing && !confirmDelete && (
          <Button size="sm" variant="danger" className="mr-auto" disabled={busy} onClick={() => setConfirmDelete(true)}>Delete review</Button>
        )}
        <Button size="sm" variant="secondary" disabled={busy} onClick={confirmDelete ? () => setConfirmDelete(false) : onClose}>
          {confirmDelete ? "Back" : "Cancel"}
        </Button>
        <Button type="submit" size="sm" variant={confirmDelete ? "danger" : "primary"} loading={busy}
          disabled={!confirmDelete && (isClosed || !rating || text.trim().length < 10 || reading)}>
          {confirmDelete ? "Delete review" : existing ? "Update review" : "Post review"}
        </Button>
      </div>
    </form>
  );
}
