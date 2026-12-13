-- AlterTable
ALTER TABLE "Artwork" ADD COLUMN     "lastSyncedAt" TIMESTAMP(3),
ADD COLUMN     "metadataSchemaVersion" TEXT,
ADD COLUMN     "mintAuthDeadline" TIMESTAMP(3),
ADD COLUMN     "mintAuthNonce" TEXT,
ADD COLUMN     "mintChainId" INTEGER,
ADD COLUMN     "mintContractAddress" TEXT,
ADD COLUMN     "mintTxHash" TEXT,
ADD COLUMN     "mintedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "ArtworkVerification" ADD COLUMN     "declarationDeadline" TIMESTAMP(3),
ADD COLUMN     "declarationNonce" TEXT,
ADD COLUMN     "declarationSignature" TEXT,
ADD COLUMN     "declarationSignedAt" TIMESTAMP(3),
ADD COLUMN     "declarationWalletAddress" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Artwork_mintTxHash_key" ON "Artwork"("mintTxHash");

-- CreateIndex
CREATE UNIQUE INDEX "ArtworkVerification_declarationNonce_key" ON "ArtworkVerification"("declarationNonce");
