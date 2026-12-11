ALTER TABLE "User" ADD COLUMN "firebaseUid" TEXT;
ALTER TABLE "User" ADD COLUMN "firebaseEmailEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "facebookLinkedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "User_firebaseUid_key" ON "User"("firebaseUid");
