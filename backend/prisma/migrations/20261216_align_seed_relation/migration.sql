ALTER TABLE "Artwork" DROP CONSTRAINT "Artwork_seedRunId_fkey";
ALTER TABLE "Artwork" ADD CONSTRAINT "Artwork_seedRunId_fkey"
  FOREIGN KEY ("seedRunId") REFERENCES "SeedRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;
