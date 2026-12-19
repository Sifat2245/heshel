// Only derive variants from unsigned, versioned Cloudinary upload URLs.
function cloudinaryUpload(src: string, type: "image" | "video") {
  const parts = /^(https:\/\/res\.cloudinary\.com\/[\w-]+\/(image|video)\/upload\/)(v\d+\/[^?#]+)$/i.exec(src);
  return parts?.[2] === type ? { base: parts[1], asset: parts[3] } : undefined;
}

export function cloudinaryImagePreview(src: string, width: number) {
  const upload = cloudinaryUpload(src, "image");
  return upload ? `${upload.base}c_limit,w_${width},q_auto:eco,f_auto/${upload.asset}` : src;
}

export function cloudinaryVideoPoster(src: string) {
  const upload = cloudinaryUpload(src, "video");
  if (!upload) return undefined;
  const asset = upload.asset.replace(/\.[\w]+$/, "");
  return `${upload.base}so_0,c_limit,w_640,q_auto:eco/${asset}.jpg`;
}
