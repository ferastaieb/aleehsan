/* eslint-disable @next/next/no-img-element */
import {
  VIDEO_FILE_PATTERN,
  sizedImage,
  sizedVideo,
  videoEmbedUrl,
  videoPoster,
} from "@/lib/media";
import type { GalleryItem } from "@/lib/types";

// What the admin gets before typing a caption; not worth showing.
const PLACEHOLDER_TITLE = "عنصر معرض جديد";

function Media({ item, large }: { item: GalleryItem; large: boolean }) {
  const alt = item.title === PLACEHOLDER_TITLE ? "صورة من عمل المبادرة" : item.title;
  const className = "h-full w-full object-cover";
  if (item.media_type === "video") {
    const embedUrl = videoEmbedUrl(item.media_url);
    if (embedUrl) {
      return (
        <iframe
          title={alt}
          src={embedUrl}
          className="h-full w-full"
          loading="lazy"
          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      );
    }
    if (VIDEO_FILE_PATTERN.test(item.media_url)) {
      const poster = videoPoster(item.media_url, 960);
      return (
        <video
          controls
          playsInline
          // With a poster nothing is downloaded until someone presses play.
          preload={poster ? "none" : "metadata"}
          poster={poster}
          className={className}
          aria-label={alt}
        >
          <source src={sizedVideo(item.media_url)} />
        </video>
      );
    }
  }
  return (
    <img
      src={sizedImage(item.media_type === "video" ? "/place.png" : item.media_url, large ? 1100 : 600)}
      alt={alt}
      className={className}
      loading="lazy"
      decoding="async"
    />
  );
}

/** The first item is shown large, the rest fill the grid beside it. */
export default function Gallery({ items }: { items: GalleryItem[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
      {items.map((item, index) => (
        <figure
          key={item.id}
          className={`relative overflow-hidden rounded-2xl bg-brand-dark ${
            index === 0 ? "col-span-2 row-span-2 aspect-square" : "aspect-square"
          }`}
        >
          <Media item={item} large={index === 0} />
          {item.title !== PLACEHOLDER_TITLE ? (
            <figcaption
              className={`absolute inset-x-0 bg-brand-dark/85 px-4 py-2 text-[15px] text-white ${
                // Keep a video's own controls reachable.
                item.media_type === "video" ? "top-0" : "bottom-0"
              }`}
            >
              {item.title}
            </figcaption>
          ) : null}
        </figure>
      ))}
    </div>
  );
}
