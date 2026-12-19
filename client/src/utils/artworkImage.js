// Keep thumbnails first, but retain the original when an old thumbnail is missing.
export function artworkImageSources(artwork, { originalFirst = false } = {}) {
  const original = artwork?.originalIpfsCid || artwork?.imageUrl;
  return (originalFirst ? [original, artwork?.thumbnailUrl] : [artwork?.thumbnailUrl, original])
    .filter(value => typeof value === "string" && value.trim());
}
