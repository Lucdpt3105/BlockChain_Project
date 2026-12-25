import { ethers } from "ethers";
import { prisma } from "../../config/prisma";
import { getArtNFTContract } from "../../config/blockchain";
import { isLoopbackRpc } from "../../config/rpcProvider";
import { reconcileArtwork } from "./chainSync";

export async function currentMintedArtworkIds(): Promise<string[]> {
  const chainId = Number(process.env.CHAIN_ID);
  const localHardhat = process.env.NODE_ENV !== "production" && (!process.env.CHAIN_ID || chainId === 31337)
    && isLoopbackRpc(process.env.RPC_URL || "http://127.0.0.1:8545") && !process.env.RPC_FALLBACK_URLS?.trim();
  // Receipt confirmation maintains the read model for remote networks.
  if (!localHardhat) {
    if (!Number.isSafeInteger(chainId) || chainId <= 0) {
      throw new Error("CHAIN_ID must be configured for artwork visibility outside local Hardhat.");
    }
    const rows = await prisma.artwork.findMany({
      where: {
        tokenId: { not: null }, archivedAt: null,
        OR: [{ seedRunId: null }, { seedRun: { chainId } }],
      },
      select: { id: true },
    });
    return rows.map(row => row.id);
  }
  const minted = await prisma.artwork.findMany({
    where: { tokenId: { not: null }, archivedAt: null },
    select: { id: true, tokenId: true, metadataIpfsCid: true },
  });
  const nft = getArtNFTContract();
  const ids: string[] = [];
  for (const item of minted) {
    try {
      // Local Hardhat token numbers may be reused after a reset. Verify both
      // existence and URI before exposing a database row on the active chain.
      if (await nft.tokenURI(item.tokenId) !== item.metadataIpfsCid) continue;
      await reconcileArtwork(item.id);
      ids.push(item.id);
    } catch (error: any) {
      if (!ethers.isError(error, "CALL_EXCEPTION") || !error.data || nft.interface.parseError(error.data)?.name !== "ERC721NonexistentToken") {
        console.warn(`[Artworks] Could not verify token ${item.tokenId}: ${error.message}`);
      }
    }
  }
  return ids;
}
