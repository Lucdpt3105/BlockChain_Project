import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";

const LIMIT = 3;
const WINDOW_MS = 24 * 60 * 60 * 1000;

async function readQuota(db: Prisma.TransactionClient, userId: string, now: Date) {
  const requests = await db.assistantRequest.findMany({
    where: { userId, createdAt: { gt: new Date(now.getTime() - WINDOW_MS) } },
    orderBy: { createdAt: "asc" },
    select: { createdAt: true },
  });
  return {
    limit: LIMIT,
    remaining: Math.max(0, LIMIT - requests.length),
    resetsAt: requests.length ? new Date(requests[0].createdAt.getTime() + WINDOW_MS).toISOString() : null,
  };
}

export function assistantQuota(userId: string) {
  return readQuota(prisma, userId, new Date());
}

export function reserveAssistantRequest(userId: string) {
  return prisma.$transaction(async (tx) => {
    // Serialize requests for this account across tabs, devices and server instances.
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    const now = new Date();
    await tx.assistantRequest.deleteMany({ where: { userId, createdAt: { lte: new Date(now.getTime() - WINDOW_MS) } } });
    const quota = await readQuota(tx, userId, now);
    if (!quota.remaining) return { requestId: null, quota };
    const request = await tx.assistantRequest.create({ data: { userId, createdAt: now } });
    return { requestId: request.id, quota: await readQuota(tx, userId, now) };
  });
}

export async function refundAssistantRequest(id: string) {
  await prisma.assistantRequest.deleteMany({ where: { id } });
}
