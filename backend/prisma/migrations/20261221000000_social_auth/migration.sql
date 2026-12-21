CREATE TABLE "FirebaseIdentity" (
    "uid" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FirebaseIdentity_pkey" PRIMARY KEY ("uid")
);
CREATE INDEX "FirebaseIdentity_userId_idx" ON "FirebaseIdentity"("userId");
ALTER TABLE "FirebaseIdentity" ADD CONSTRAINT "FirebaseIdentity_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
