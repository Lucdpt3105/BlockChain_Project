-- CreateEnum
CREATE TYPE "ContentModerationStatus" AS ENUM ('NOT_CHECKED', 'PENDING', 'PASSED', 'FLAGGED', 'BLOCKED', 'FAILED');

-- AlterTable
ALTER TABLE "ArtworkVerification" ADD COLUMN     "contentModerationStatus" "ContentModerationStatus" NOT NULL DEFAULT 'NOT_CHECKED',
ADD COLUMN     "drawingScore" DOUBLE PRECISION,
ADD COLUMN     "explicitScore" DOUBLE PRECISION,
ADD COLUMN     "hentaiScore" DOUBLE PRECISION,
ADD COLUMN     "moderationCheckedAt" TIMESTAMP(3),
ADD COLUMN     "moderationModelName" TEXT,
ADD COLUMN     "moderationModelVersion" TEXT,
ADD COLUMN     "moderationPolicyVersion" TEXT,
ADD COLUMN     "moderationReason" TEXT,
ADD COLUMN     "moderationReviewNote" TEXT,
ADD COLUMN     "moderationReviewedAt" TIMESTAMP(3),
ADD COLUMN     "moderationReviewedById" TEXT,
ADD COLUMN     "moderationSha256" CHAR(64),
ADD COLUMN     "neutralScore" DOUBLE PRECISION,
ADD COLUMN     "pornScore" DOUBLE PRECISION,
ADD COLUMN     "sexyScore" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "ModerationDecision" (
    "id" TEXT NOT NULL,
    "verificationId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "decision" "VerificationStatus" NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ModerationDecision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ModerationDecision_verificationId_createdAt_idx" ON "ModerationDecision"("verificationId", "createdAt");

-- CreateIndex
CREATE INDEX "ModerationDecision_reviewerId_idx" ON "ModerationDecision"("reviewerId");

-- CreateIndex
CREATE INDEX "ArtworkVerification_contentModerationStatus_createdAt_idx" ON "ArtworkVerification"("contentModerationStatus", "createdAt");

-- CreateIndex
CREATE INDEX "ArtworkVerification_moderationSha256_idx" ON "ArtworkVerification"("moderationSha256");

-- AddForeignKey
ALTER TABLE "ModerationDecision" ADD CONSTRAINT "ModerationDecision_verificationId_fkey" FOREIGN KEY ("verificationId") REFERENCES "ArtworkVerification"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModerationDecision" ADD CONSTRAINT "ModerationDecision_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
