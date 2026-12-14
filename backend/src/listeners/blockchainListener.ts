import { prisma } from "../config/prisma";
import { getArtMarketplaceContract, getArtNFTContract } from "../config/blockchain";
import { reconcileArtwork } from "../modules/artworks/chainSync";

let started = false;

// Events trigger the same receipt-backed reconciliation used by API and seed.
// Sales are upserted by their real transaction hash; no synthetic hashes are created.
export function startBlockchainListener(): void {
  if (started) return;
  try {
    const nft = getArtNFTContract();
    const market = getArtMarketplaceContract();
    const nftAddress = String(nft.target).toLowerCase();
    const sync = async (token: bigint | number) => {
      const tokenId = Number(token);
      if (!Number.isSafeInteger(tokenId)) return;
      try {
        const artwork = await prisma.artwork.findUnique({ where: { tokenId } });
        if (!artwork || await nft.tokenURI(tokenId) !== artwork.metadataIpfsCid) return;
        await reconcileArtwork(artwork.id);
      } catch (error) { console.error(`[Listener] Token ${tokenId}:`, error); }
    };
    market.on("ItemListed", (_seller, address, tokenId) => { if (String(address).toLowerCase() === nftAddress) void sync(tokenId); });
    market.on("ItemSold", (_buyer, _seller, address, tokenId) => { if (String(address).toLowerCase() === nftAddress) void sync(tokenId); });
    market.on("ItemCanceled", (_seller, address, tokenId) => { if (String(address).toLowerCase() === nftAddress) void sync(tokenId); });
    market.on("ListingPriceUpdated", (_seller, address, tokenId) => { if (String(address).toLowerCase() === nftAddress) void sync(tokenId); });
    nft.on("Transfer", (_from, _to, tokenId) => { void sync(tokenId); });
    started = true;
    console.log("[Listener] Marketplace and NFT events are synchronizing with PostgreSQL.");
  } catch (error) { console.warn("[Listener] Blockchain listener unavailable:", error); }
}
