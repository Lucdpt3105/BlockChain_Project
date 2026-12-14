CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Category_slug_key" ON "Category"("slug");

CREATE TABLE "SeedRun" (
    "id" TEXT NOT NULL,
    "chainId" INTEGER NOT NULL,
    "nftAddress" TEXT NOT NULL,
    "marketplaceAddress" TEXT NOT NULL,
    "deploymentBlockHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SeedRun_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SeedRun_chainId_nftAddress_marketplaceAddress_createdAt_idx" ON "SeedRun"("chainId", "nftAddress", "marketplaceAddress", "createdAt");

ALTER TABLE "Artwork" ADD COLUMN "categoryId" TEXT;
ALTER TABLE "Artwork" ADD COLUMN "seedRunId" TEXT;
ALTER TABLE "Artwork" ADD COLUMN "seedIndex" INTEGER;
CREATE UNIQUE INDEX "Artwork_seedRunId_seedIndex_key" ON "Artwork"("seedRunId", "seedIndex");
CREATE INDEX "Artwork_categoryId_idx" ON "Artwork"("categoryId");
ALTER TABLE "Artwork" ADD CONSTRAINT "Artwork_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Artwork" ADD CONSTRAINT "Artwork_seedRunId_fkey" FOREIGN KEY ("seedRunId") REFERENCES "SeedRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "SeedOperation" (
    "id" TEXT NOT NULL,
    "seedRunId" TEXT NOT NULL,
    "artworkId" TEXT NOT NULL,
    "operationKey" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "txHash" TEXT NOT NULL,
    "blockNumber" INTEGER NOT NULL,
    "tokenId" INTEGER NOT NULL,
    "price" DECIMAL(36,18),
    "fromAddress" TEXT,
    "toAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SeedOperation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SeedOperation_seedRunId_operationKey_key" ON "SeedOperation"("seedRunId", "operationKey");
CREATE UNIQUE INDEX "SeedOperation_seedRunId_txHash_key" ON "SeedOperation"("seedRunId", "txHash");
CREATE INDEX "SeedOperation_artworkId_idx" ON "SeedOperation"("artworkId");
ALTER TABLE "SeedOperation" ADD CONSTRAINT "SeedOperation_seedRunId_fkey" FOREIGN KEY ("seedRunId") REFERENCES "SeedRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SeedOperation" ADD CONSTRAINT "SeedOperation_artworkId_fkey" FOREIGN KEY ("artworkId") REFERENCES "Artwork"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
