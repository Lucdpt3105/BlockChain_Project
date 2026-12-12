ALTER TABLE "ArtworkVerification" ADD COLUMN "declarationText" TEXT;
CREATE INDEX "VerificationMatch_matchedArtworkId_idx" ON "VerificationMatch"("matchedArtworkId");
ALTER TABLE "VerificationMatch" ADD CONSTRAINT "VerificationMatch_matchedArtworkId_fkey" FOREIGN KEY ("matchedArtworkId") REFERENCES "Artwork"("id") ON DELETE CASCADE ON UPDATE CASCADE;
