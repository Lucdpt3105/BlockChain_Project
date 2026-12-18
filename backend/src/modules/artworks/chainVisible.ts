import { ethers } from "ethers";
import { prisma } from "../../config/prisma";
import { getArtNFTContract } from "../../config/blockchain";
import { reconcileArtwork } from "./chainSync";

export async function currentMintedArtworkIds(): Promise<string[]> {
  // Public reads must not enqueue a full chain replay per filter/page request.
  // Receipt confirmation and the listener maintain the production read model.
  if (process.env.NODE_ENV === "production") {
    const chainId = Number(process.env.CHAIN_ID);
    if (!Number.isSafeInteger(chainId) || chainId <= 0) throw new Error("CHAIN_ID must be configured for production artwork visibility.");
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
