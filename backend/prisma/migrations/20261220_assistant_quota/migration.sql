CREATE TABLE "AssistantRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AssistantRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AssistantRequest_userId_createdAt_idx" ON "AssistantRequest"("userId", "createdAt");
ALTER TABLE "AssistantRequest" ADD CONSTRAINT "AssistantRequest_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
