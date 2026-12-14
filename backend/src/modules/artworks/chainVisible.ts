import { ethers } from "ethers";
import { prisma } from "../../config/prisma";
import { getArtNFTContract } from "../../config/blockchain";
import { reconcileArtwork } from "./chainSync";

export async function currentMintedArtworkIds(): Promise<string[]> {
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
