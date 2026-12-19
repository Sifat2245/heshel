import { useState, type ImgHTMLAttributes } from "react";
import { useMediaPreferences } from "../../context/MediaPreferencesContext";
import { cloudinaryImagePreview } from "../../lib/cloudinary-media";

interface Props extends ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  previewWidth?: number;
}

export default function MediaPreviewImage({ src, previewWidth = 640, onError, ...props }: Props) {
  const { settings } = useMediaPreferences();
  const [failedPreview, setFailedPreview] = useState<string>();
  const preview = settings.dataSaver ? cloudinaryImagePreview(src, previewWidth) : src;
  const imageSrc = failedPreview === preview ? src : preview;
  return <img
    loading="lazy"
    {...props}
    src={imageSrc}
    onError={(event) => {
      if (imageSrc !== src) setFailedPreview(preview);
      else onError?.(event);
    }}
  />;
}
