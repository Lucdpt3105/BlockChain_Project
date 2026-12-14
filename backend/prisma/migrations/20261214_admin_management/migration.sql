ALTER TABLE "User" ADD COLUMN "authVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Artwork" ADD COLUMN "archivedAt" TIMESTAMP(3);
CREATE INDEX "Artwork_archivedAt_idx" ON "Artwork"("archivedAt");
