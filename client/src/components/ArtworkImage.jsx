"use client";

import ResilientImage from "./ResilientImage";
import { artworkImageSources } from "../utils/artworkImage";

export default function ArtworkImage({ artwork, originalFirst = false, ...props }) {
  return <ResilientImage sources={artworkImageSources(artwork, { originalFirst })} alt={artwork.title || "Tác phẩm"} {...props} />;
}
