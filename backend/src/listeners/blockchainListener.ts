import { prisma } from "../config/prisma";
import { getArtMarketplaceContract, getArtNFTContract, provider } from "../config/blockchain";
import type { EventFilter, Log } from "ethers";
import { reconcileArtwork, verifiedReceipt } from "../modules/artworks/chainSync";

let started = false;

// Events trigger the same receipt-backed reconciliation used by API and seed.
// Sales are upserted by their real transaction hash; no synthetic hashes are created.
export async function startBlockchainListener(): Promise<void> {
  if (process.env.BLOCKCHAIN_LISTENER_ENABLED === "false") {
    console.log("[Listener] Background blockchain synchronization is disabled.");
    return;
  }
  if (started) return;
  started = true;
  const subscriptions: { filter: EventFilter; listener: (log: Log) => void }[] = [];
  try {
    const nft = getArtNFTContract();
    const market = getArtMarketplaceContract();
    const nftAddress = String(nft.target).toLowerCase();
    const sync = async (token: bigint | number, txHash: string) => {
      const tokenId = Number(token);
      if (!Number.isSafeInteger(tokenId)) return;
      try {
        const artwork = await prisma.artwork.findUnique({ where: { tokenId } });
        if (!artwork || await nft.tokenURI(tokenId) !== artwork.metadataIpfsCid) return;
        const receipt = await verifiedReceipt(txHash, [nftAddress, String(market.target)]);
        await reconcileArtwork(artwork.id, receipt);
      } catch (error) { console.error(`[Listener] Token ${tokenId}:`, error); }
    };
    // One OR-topic filter for all marketplace events, instead of four HTTP filters.
    // ItemSold indexes nftAddress differently, so check its decoded address below.
    const marketFilter = {
      address: String(market.target),
      topics: [["ItemListed", "ItemSold", "ItemCanceled", "ListingPriceUpdated"].map(name => market.interface.getEvent(name)!.topicHash)],
    };
    const marketListener = (log: Log) => {
      const event = market.interface.parseLog(log);
      if (event && String(event.args.nftAddress).toLowerCase() === nftAddress) void sync(event.args.tokenId, log.transactionHash);
    };
    const transferFilter = { address: String(nft.target), topics: [nft.interface.getEvent("Transfer")!.topicHash] };
    const transferListener = (log: Log) => {
      const event = nft.interface.parseLog(log);
      if (event) void sync(event.args.tokenId, log.transactionHash);
    };
    for (const subscription of [
      { filter: marketFilter, listener: marketListener },
      { filter: transferFilter, listener: transferListener },
    ]) {
      subscriptions.push(subscription);
      await provider.on(subscription.filter, subscription.listener);
    }
    console.log(`[Listener] Two blockchain event filters active; polling every ${provider.pollingInterval}ms.`);
  } catch (error) {
    await Promise.allSettled(subscriptions.map(({ filter, listener }) => provider.off(filter, listener)));
    started = false;
    console.warn("[Listener] Blockchain listener unavailable:", error);
  }
}
