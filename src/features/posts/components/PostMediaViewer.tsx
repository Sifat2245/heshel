import type { ReactNode } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { isPostVideo } from "../model/post-media";

const control = "grid size-11 shrink-0 place-items-center rounded-xl text-white transition hover:bg-white/15 disabled:opacity-30 disabled:hover:bg-transparent";

interface PostMediaViewerProps {
  media: string[];
  index: number;
  title?: string;
  onClose: () => void;
  onSelect: (index: number) => void;
  children: ReactNode;
}

export default function PostMediaViewer({ media, index, title, onClose, onSelect, children }: PostMediaViewerProps) {
  const src = media[index];
  const video = isPostVideo(src);

  return (
    <div className="grid lg:h-full lg:min-h-0 lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(22rem,27rem)]">
      <section
        aria-label="Post media"
        className="flex min-w-0 flex-col bg-[#151515] text-white lg:min-h-0"
        onKeyDown={(event) => {
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.target instanceof HTMLVideoElement) return;
          const step = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
          if (step && media[index + step]) {
            event.preventDefault();
            onSelect(index + step);
          }
        }}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-2 py-1.5 sm:px-4">
          <button type="button" onClick={onClose} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold hover:bg-white/15">
            <ArrowLeft size={20} aria-hidden="true" />
            Back to post
          </button>
          {media.length > 1 && (
            <div className="flex items-center gap-1">
              <button type="button" aria-label="Previous attachment" disabled={index === 0} onClick={() => onSelect(index - 1)} className={control}>
                <ChevronLeft size={22} />
              </button>
              <span aria-live="polite" className="min-w-10 text-center text-sm tabular-nums text-gray-300">{index + 1} / {media.length}</span>
              <button type="button" aria-label="Next attachment" disabled={index === media.length - 1} onClick={() => onSelect(index + 1)} className={control}>
                <ChevronRight size={22} />
              </button>
            </div>
          )}
        </div>
        <div className="relative h-[min(60dvh,32rem)] min-h-0 shrink-0 overflow-hidden bg-black/45 lg:h-auto lg:flex-1">
          {video ? (
            <video key={src} src={src} aria-label={title || `Video ${index + 1}`} controls playsInline preload="metadata" className="absolute inset-0 size-full object-contain" />
          ) : (
            <img src={src} alt={title || `Photo ${index + 1}`} className="absolute inset-0 size-full object-contain" />
          )}
        </div>
      </section>
      <aside aria-label="Post details and comments" className="min-w-0 border-gray-200 bg-white [overflow-wrap:anywhere] lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:border-l dark:border-gray-800 dark:bg-[#242526]">
        {children}
      </aside>
    </div>
  );
}
