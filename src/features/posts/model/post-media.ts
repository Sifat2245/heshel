interface PostMediaSource {
  image?: string | null;
  images?: string[] | null;
}

export function postMedia({ images, image }: PostMediaSource) {
  const items = Array.isArray(images) ? images.filter(Boolean) : [];
  return items.length ? items : image ? [image] : [];
}

export function isPostVideo(src: string) {
  const path = src.split(/[?#]/, 1)[0];
  return /\.(?:mp4|webm|ogv|mov|m4v)$/i.test(path) || /\/video\/upload\//i.test(path) || src.startsWith("data:video/");
}
