-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('CHECKING', 'PASSED', 'REVIEW_REQUIRED', 'APPROVED', 'REJECTED', 'FAILED');

-- CreateEnum
CREATE TYPE "VerificationResult" AS ENUM ('PASSED', 'EXACT_DUPLICATE', 'HIGH_SIMILARITY', 'POTENTIAL_DUPLICATE', 'FAILED');

-- CreateEnum
CREATE TYPE "ContentModerationStatus" AS ENUM ('NOT_CHECKED', 'PENDING', 'PASSED', 'FLAGGED', 'BLOCKED', 'FAILED');

-- CreateTable
CREATE TABLE "ArtworkFingerprint" (
    "id" TEXT NOT NULL,
    "artworkId" TEXT NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "pHash" CHAR(16) NOT NULL,
    "algorithmVersion" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ArtworkFingerprint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArtworkVerification" (
    "id" TEXT NOT NULL,
    "artworkId" TEXT,
    "userId" TEXT NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "pHash" CHAR(16) NOT NULL,
    "algorithmVersion" TEXT NOT NULL,
    "verificationStatus" "VerificationStatus" NOT NULL,
    "verificationResult" "VerificationResult" NOT NULL,
    "contentModerationStatus" "ContentModerationStatus" NOT NULL DEFAULT 'NOT_CHECKED',
    "drawingScore" DOUBLE PRECISION,
    "neutralScore" DOUBLE PRECISION,
    "sexyScore" DOUBLE PRECISION,
    "hentaiScore" DOUBLE PRECISION,
    "pornScore" DOUBLE PRECISION,
    "explicitScore" DOUBLE PRECISION,
    "moderationModelName" TEXT,
    "moderationModelVersion" TEXT,
    "moderationPolicyVersion" TEXT,
    "moderationSha256" CHAR(64),
    "moderationReason" TEXT,
    "moderationCheckedAt" TIMESTAMP(3),
    "moderationReviewedById" TEXT,
    "moderationReviewedAt" TIMESTAMP(3),
    "moderationReviewNote" TEXT,
    "tempPath" TEXT,
    "originalName" TEXT,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "declarationVersion" TEXT,
    "declarationText" TEXT,
    "declaredAt" TIMESTAMP(3),
    "declarationWalletAddress" TEXT,
    "declarationNonce" TEXT,
    "declarationDeadline" TIMESTAMP(3),
    "declarationSignature" TEXT,
    "declarationSignedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "reviewReason" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ArtworkVerification_pkey" PRIMARY KEY ("id")
);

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

-- CreateTable
CREATE TABLE "VerificationMatch" (
    "id" TEXT NOT NULL,
    "verificationId" TEXT NOT NULL,
    "matchedArtworkId" TEXT NOT NULL,
    "matchType" "VerificationResult" NOT NULL,
    "hammingDistance" INTEGER NOT NULL,
    "similarity" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VerificationMatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuthorshipEvidence" (
    "id" TEXT NOT NULL,
    "verificationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "evidenceType" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuthorshipEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ArtworkFingerprint_artworkId_key" ON "ArtworkFingerprint"("artworkId");

-- CreateIndex
CREATE INDEX "ArtworkFingerprint_sha256_idx" ON "ArtworkFingerprint"("sha256");

-- CreateIndex
CREATE UNIQUE INDEX "ArtworkVerification_artworkId_key" ON "ArtworkVerification"("artworkId");

-- CreateIndex
CREATE UNIQUE INDEX "ArtworkVerification_declarationNonce_key" ON "ArtworkVerification"("declarationNonce");

-- CreateIndex
CREATE INDEX "ArtworkVerification_userId_createdAt_idx" ON "ArtworkVerification"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "ArtworkVerification_expiresAt_idx" ON "ArtworkVerification"("expiresAt");

-- CreateIndex
CREATE INDEX "ArtworkVerification_contentModerationStatus_createdAt_idx" ON "ArtworkVerification"("contentModerationStatus", "createdAt");

-- CreateIndex
CREATE INDEX "ArtworkVerification_moderationSha256_idx" ON "ArtworkVerification"("moderationSha256");

-- CreateIndex
CREATE INDEX "ModerationDecision_verificationId_createdAt_idx" ON "ModerationDecision"("verificationId", "createdAt");

-- CreateIndex
CREATE INDEX "ModerationDecision_reviewerId_idx" ON "ModerationDecision"("reviewerId");

-- CreateIndex
CREATE INDEX "VerificationMatch_matchedArtworkId_idx" ON "VerificationMatch"("matchedArtworkId");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationMatch_verificationId_matchedArtworkId_key" ON "VerificationMatch"("verificationId", "matchedArtworkId");

-- CreateIndex
CREATE INDEX "AuthorshipEvidence_verificationId_idx" ON "AuthorshipEvidence"("verificationId");

-- AddForeignKey
ALTER TABLE "ArtworkFingerprint" ADD CONSTRAINT "ArtworkFingerprint_artworkId_fkey" FOREIGN KEY ("artworkId") REFERENCES "Artwork"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArtworkVerification" ADD CONSTRAINT "ArtworkVerification_artworkId_fkey" FOREIGN KEY ("artworkId") REFERENCES "Artwork"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArtworkVerification" ADD CONSTRAINT "ArtworkVerification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModerationDecision" ADD CONSTRAINT "ModerationDecision_verificationId_fkey" FOREIGN KEY ("verificationId") REFERENCES "ArtworkVerification"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModerationDecision" ADD CONSTRAINT "ModerationDecision_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VerificationMatch" ADD CONSTRAINT "VerificationMatch_verificationId_fkey" FOREIGN KEY ("verificationId") REFERENCES "ArtworkVerification"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VerificationMatch" ADD CONSTRAINT "VerificationMatch_matchedArtworkId_fkey" FOREIGN KEY ("matchedArtworkId") REFERENCES "Artwork"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuthorshipEvidence" ADD CONSTRAINT "AuthorshipEvidence_verificationId_fkey" FOREIGN KEY ("verificationId") REFERENCES "ArtworkVerification"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuthorshipEvidence" ADD CONSTRAINT "AuthorshipEvidence_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
