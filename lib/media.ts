const CLOUDINARY = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/(?:image|video)\/upload\/)(v\d+\/.+)$/;

/** A smaller, modern-format copy of a Cloudinary photo; other URLs unchanged. */
export function sizedImage(url: string, width: number): string {
  return url.replace(CLOUDINARY, `$1f_auto,q_auto,c_limit,w_${width}/$2`);
}

/** First frame of a Cloudinary video, or undefined for other hosts. */
export function videoPoster(url: string, width: number): string | undefined {
  const match = CLOUDINARY.exec(url);
  if (!match || !/\.(mp4|webm|mov)$/i.test(match[2])) return undefined;
  return `${match[1]}so_1,f_auto,q_auto,c_limit,w_${width}/${match[2].replace(/\.\w+$/, ".jpg")}`;
}

export function sizedVideo(url: string): string {
  return url.replace(CLOUDINARY, "$1q_auto,c_limit,w_960/$2");
}

export const VIDEO_FILE_PATTERN = /\.(mp4|webm|ogg|mov)(\?.*)?$/i;

export function videoEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    const firstPart = parsed.pathname.split("/").filter(Boolean)[0];
    if (host === "youtube.com" || host === "m.youtube.com") {
      if (parsed.pathname.startsWith("/embed/")) return url;
      const id = parsed.searchParams.get("v");
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (host === "youtu.be") {
      return firstPart ? `https://www.youtube.com/embed/${firstPart}` : null;
    }
    if (host === "vimeo.com") {
      return firstPart ? `https://player.vimeo.com/video/${firstPart}` : null;
    }
    if (host === "player.vimeo.com" && parsed.pathname.startsWith("/video/")) {
      return url;
    }
  } catch {
    // Not a URL.
  }
  return null;
}
