import { cloudinaryVideoPoster } from "../../../lib/cloudinary-media";
import { useVideoPreferences } from "../hooks/useVideoPreferences";
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { ChevronLeft, ChevronRight, Maximize, Minimize, X, ZoomIn, ZoomOut } from "lucide-react";
import logo from "../../../assets/logo.png";
import HeaderAccountActions from "../../../widgets/navbar/HeaderAccountActions";
import { isPostVideo } from "../model/post-media";

const minZoom = 1;
const maxZoom = 3;
const zoomStep = 0.25;
const mediaControl = "grid size-10 shrink-0 place-items-center rounded-xl bg-black/70 text-white transition hover:bg-black/90 disabled:opacity-45 sm:size-11";
const galleryButton = "grid size-8 shrink-0 place-items-center rounded-lg text-white transition hover:bg-white/15 disabled:opacity-40 disabled:hover:bg-transparent";

interface PostMediaViewerProps {
  media: string[];
  index: number;
  title?: string;
  onClose: () => void;
  onSignIn: () => void;
  onSelect: (index: number) => void;
  returnHomeOnClose?: boolean;
  children: ReactNode;
}

export default function PostMediaViewer({
  media, index, title, onClose, onSignIn, onSelect, returnHomeOnClose, children,
}: PostMediaViewerProps) {
  const src = media[index];
  const video = isPostVideo(src);
  const detailsId = useId();
  const imageViewport = useRef<HTMLDivElement>(null);
  const zoomCenter = useRef({ x: 0.5, y: 0.5 });
  const imageDrag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const [zoom, setZoom] = useState(minZoom);
  const [expanded, setExpanded] = useState(false);
  const detailsAction = expanded ? "Show post details" : "Hide post details";

  useLayoutEffect(() => {
    setZoom(minZoom);
    zoomCenter.current = { x: 0.5, y: 0.5 };
    imageDrag.current = null;
    imageViewport.current?.scrollTo(0, 0);
  }, [index, src]);

  useLayoutEffect(() => {
    const viewport = imageViewport.current;
    if (viewport) viewport.scrollTo(
      zoomCenter.current.x * viewport.scrollWidth - viewport.clientWidth / 2,
      zoomCenter.current.y * viewport.scrollHeight - viewport.clientHeight / 2,
    );
  }, [zoom, expanded]);

  const changeZoom = (amount: number) => {
    const viewport = imageViewport.current;
    if (viewport) {
      zoomCenter.current = {
        x: (viewport.scrollLeft + viewport.clientWidth / 2) / viewport.scrollWidth,
        y: (viewport.scrollTop + viewport.clientHeight / 2) / viewport.scrollHeight,
      };
    }
    setZoom((current) => Math.min(maxZoom, Math.max(minZoom, current + amount)));
  };

  return (
    <div className="grid min-w-0 lg:h-full lg:min-h-0 lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(22rem,27rem)]">
      <section
        aria-label="Post media"
        className={`flex min-w-0 flex-col overflow-hidden bg-[#101012] text-white lg:min-h-0 ${expanded ? "fixed inset-0 z-50 h-dvh" : "relative"}`}
        onKeyDown={(event) => {
          if (event.key === "Escape" && expanded) {
            event.preventDefault();
            event.stopPropagation();
            setExpanded(false);
            return;
          }
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
            event.target instanceof HTMLVideoElement || (zoom > minZoom && event.target === imageViewport.current)) return;
          const step = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
          if (step && media[index + step]) {
            event.preventDefault();
            onSelect(index + step);
          }
        }}
      >
        <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-2.5 sm:p-4">
          <div className="pointer-events-auto flex items-center gap-2">
            <button type="button" onClick={onClose} aria-label="Close media viewer" title="Close" className={mediaControl}>
              <X size={22} aria-hidden="true" />
            </button>
            <Link to="/" aria-label="Heshel home" title="Heshel home"
              onClick={(event) => {
                if (!returnHomeOnClose || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                event.preventDefault();
                onClose();
              }}
              className={mediaControl}>
              <img src={logo} alt="" className="size-7 object-contain sm:size-8" />
            </Link>
          </div>
          <div className="pointer-events-auto flex items-center gap-1.5">
            {!video && (
              <>
                <button type="button" aria-label="Zoom in" title="Zoom in" disabled={zoom >= maxZoom}
                  onClick={() => changeZoom(zoomStep)} className={mediaControl}>
                  <ZoomIn size={19} aria-hidden="true" />
                </button>
                <button type="button" aria-label="Zoom out" title="Zoom out" disabled={zoom <= minZoom}
                  onClick={() => changeZoom(-zoomStep)} className={mediaControl}>
                  <ZoomOut size={19} aria-hidden="true" />
                </button>
              </>
            )}
            <button type="button" aria-label={detailsAction} title={detailsAction}
              aria-controls={detailsId} aria-expanded={!expanded}
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                setExpanded((current) => !current);
              }}
              className={mediaControl}>
              {expanded ? <Minimize size={19} aria-hidden="true" /> : <Maximize size={19} aria-hidden="true" />}
            </button>
          </div>
        </header>

        <div className={`relative min-h-0 ${expanded ? "flex-1" : "h-[min(60dvh,32rem)] shrink-0 lg:h-auto lg:flex-1"}`}>
          {video ? (
            <PostViewerVideo key={src} src={src} label={title || `Video ${index + 1}`} />
          ) : (
            <div
              ref={imageViewport}
              tabIndex={zoom > minZoom ? 0 : undefined}
              role="region"
              aria-label="Photo viewport"
              className={`no-scrollbar absolute inset-0 overscroll-contain ${zoom > minZoom ? "cursor-grab overflow-auto active:cursor-grabbing" : "overflow-hidden"}`}
              onPointerDown={(event) => {
                if (event.pointerType !== "mouse" || event.button !== 0 || zoom === minZoom) return;
                const viewport = event.currentTarget;
                imageDrag.current = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
                viewport.setPointerCapture(event.pointerId);
              }}
              onPointerMove={(event) => {
                const drag = imageDrag.current;
                if (drag && event.pointerType === "mouse") {
                  event.currentTarget.scrollTo(drag.left + drag.x - event.clientX, drag.top + drag.y - event.clientY);
                }
              }}
              onLostPointerCapture={() => { imageDrag.current = null; }}
            >
              <div className="relative" style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }}>
                <img src={src} alt={title || `Photo ${index + 1}`} draggable={false}
                  className="absolute inset-0 size-full select-none object-contain" />
              </div>
            </div>
          )}
        </div>
        {media.length > 1 && (
          <div className={`absolute left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-xl bg-black/70 p-1 ${video ? "bottom-14" : "bottom-3"}`}>
            <button type="button" aria-label="Previous attachment" disabled={index === 0} onClick={() => onSelect(index - 1)} className={galleryButton}>
              <ChevronLeft size={20} />
            </button>
            <span aria-live="polite" className="min-w-10 text-center text-sm tabular-nums text-gray-200">{index + 1} / {media.length}</span>
            <button type="button" aria-label="Next attachment" disabled={index === media.length - 1} onClick={() => onSelect(index + 1)} className={galleryButton}>
              <ChevronRight size={20} />
            </button>
          </div>
        )}
      </section>
      <aside id={detailsId} aria-label="Post details and comments" className={`min-w-0 border-gray-200 bg-white [overflow-wrap:anywhere] lg:min-h-0 lg:border-l dark:border-gray-800 dark:bg-[#242526] ${expanded ? "hidden" : "flex flex-col"}`}>
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-end border-b border-gray-200 bg-white px-3 dark:border-gray-800 dark:bg-[#242526]">
          <HeaderAccountActions compact onSignIn={onSignIn} />
        </header>
        <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">{children}</div>
      </aside>
    </div>
  );
}


function PostViewerVideo({ src, label }: { src: string; label: string }) {
  const { autoplay, saveData } = useVideoPreferences();
  return <video
    src={src}
    poster={cloudinaryVideoPoster(src)}
    aria-label={label}
    controls
    playsInline
    muted={autoplay}
    autoPlay={autoplay}
    preload={saveData ? "none" : "metadata"}
    className="absolute inset-0 size-full object-contain"
  />;
}
