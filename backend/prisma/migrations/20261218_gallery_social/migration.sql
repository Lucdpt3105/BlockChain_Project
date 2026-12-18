CREATE TABLE "ArtworkLike" (
  "userId" TEXT NOT NULL,
  "artworkId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ArtworkLike_pkey" PRIMARY KEY ("userId", "artworkId")
);
CREATE INDEX "ArtworkLike_artworkId_idx" ON "ArtworkLike"("artworkId");
ALTER TABLE "ArtworkLike" ADD CONSTRAINT "ArtworkLike_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ArtworkLike" ADD CONSTRAINT "ArtworkLike_artworkId_fkey" FOREIGN KEY ("artworkId") REFERENCES "Artwork"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ArtworkComment" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "artworkId" TEXT NOT NULL,
  "body" VARCHAR(1000) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ArtworkComment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ArtworkComment_artworkId_createdAt_idx" ON "ArtworkComment"("artworkId", "createdAt");
ALTER TABLE "ArtworkComment" ADD CONSTRAINT "ArtworkComment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ArtworkComment" ADD CONSTRAINT "ArtworkComment_artworkId_fkey" FOREIGN KEY ("artworkId") REFERENCES "Artwork"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ArtistFollow" (
  "followerId" TEXT NOT NULL,
  "artistId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ArtistFollow_pkey" PRIMARY KEY ("followerId", "artistId")
);
CREATE INDEX "ArtistFollow_artistId_idx" ON "ArtistFollow"("artistId");
ALTER TABLE "ArtistFollow" ADD CONSTRAINT "ArtistFollow_followerId_fkey" FOREIGN KEY ("followerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ArtistFollow" ADD CONSTRAINT "ArtistFollow_artistId_fkey" FOREIGN KEY ("artistId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
