import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { cloudinaryVideoPoster } from "../../../lib/cloudinary-media";
import { useVideoPreferences } from "../hooks/useVideoPreferences";

interface Props {
  src: string;
  className: string;
  autoplay?: boolean;
  iconSize?: number;
}

export default function PostVideoPreview({ src, className, autoplay = false, iconSize = 42 }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const preferences = useVideoPreferences();
  const autoPlay = autoplay && preferences.autoplay;
  const poster = cloudinaryVideoPoster(src);

  useEffect(() => {
    const video = videoRef.current;
    if (!autoPlay || !video || typeof IntersectionObserver === "undefined") return;

    let inView = false;
    const updatePlayback = () => {
      if (inView && document.visibilityState === "visible") {
        video.muted = true;
        void video.play().catch(() => {});
      } else {
        video.pause();
      }
    };

    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting && entry.intersectionRatio >= 0.6;
      updatePlayback();
    }, { threshold: 0.6 });
    observer.observe(video);
    document.addEventListener("visibilitychange", updatePlayback);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", updatePlayback);
      video.pause();
    };
  }, [autoPlay, src]);

  return <>
    <video
      ref={videoRef}
      src={preferences.saveData || (!autoPlay && poster) ? undefined : src}
      poster={poster}
      preload={autoPlay || poster || preferences.saveData ? "none" : "metadata"}
      muted
      playsInline
      aria-hidden="true"
      className={className}
      onPlaying={() => setPlaying(true)}
      onPause={() => setPlaying(false)}
      onEnded={() => setPlaying(false)}
      onEmptied={() => setPlaying(false)}
    />
    {!playing && <span aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
      <Play size={iconSize} className="rounded-full bg-black/65 p-2 text-white" />
    </span>}
  </>;
}
