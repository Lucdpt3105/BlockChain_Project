CREATE TYPE "MintStatus" AS ENUM ('PREPARED', 'CONFIRMED');

ALTER TABLE "Artwork" ADD COLUMN "mintStatus" "MintStatus";
