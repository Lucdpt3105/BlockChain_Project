import { ethers } from "ethers";
import { getArtMarketplaceContract, getArtNFTContract, provider } from "../../config/blockchain";
import { rpcLogBlockRange } from "../../config/rpcProvider";

export type ArtworkHistoryItem = {
  kind: string; txHash: string; blockNumber: number; price: string | null;
  fromAddress: string | null; toAddress: string | null; createdAt: Date;
};
type Source = {
  id: string; tokenId: number | null; updatedAt: Date;
  seedOperations: { txHash: string; blockNumber: number }[];
  transactions: { txHash: string }[];
};
type Entry = {
  version: string; events: Map<string, ArtworkHistoryItem>; head?: number; cursor?: number;
  pending: boolean; complete: boolean; retryAt: number; unavailable: boolean;
};
const cache = new Map<string, Entry>();
let running = 0;
const MAX_ENTRIES = 100;
const MAX_EVENTS = 1000;
const MARKET_EVENTS = ["ItemListed", "ItemSold", "ItemCanceled", "ListingPriceUpdated"];
const KINDS: Record<string, string> = { ItemListed: "LIST", ItemSold: "BUY", ItemCanceled: "CANCEL", ListingPriceUpdated: "PRICE_UPDATE" };

// Rendering artwork must never await RPC. Each visit can advance a bounded
// backfill; two concurrent jobs and per-artwork dedup protect the shared RPC queue.
export function readArtworkChainHistory(artwork: Source): { history: ArtworkHistoryItem[]; status: string } {
  if (!artwork.tokenId) return { history: [], status: "ready" };
  const version = `${artwork.tokenId}:${artwork.updatedAt.toISOString()}`;
  let entry = cache.get(artwork.id);
  if (entry?.version !== version && !entry?.pending) {
    if (cache.size >= MAX_ENTRIES && !entry) {
      const evict = [...cache].find(([, value]) => !value.pending);
      if (evict) cache.delete(evict[0]);
    }
    entry = { version, events: new Map(), pending: false, complete: false, retryAt: 0, unavailable: false };
    cache.set(artwork.id, entry);
  }
  if (!entry) return { history: [], status: "partial" };
  if (!entry.pending && Date.now() >= entry.retryAt && running < 2) {
    entry.pending = true;
    running++;
    void refresh(artwork, entry).catch(() => {
      entry!.unavailable = true;
      entry!.retryAt = Date.now() + 30_000;
    }).finally(() => { entry!.pending = false; running--; });
  }
  return {
    history: [...entry.events.values()],
    status: entry.pending ? "loading" : entry.unavailable ? "unavailable" : entry.complete ? "ready" : "partial",
  };
}

async function refresh(artwork: Source, entry: Entry): Promise<void> {
  const nft = getArtNFTContract();
  const market = getArtMarketplaceContract();
  const nftAddress = String(nft.target).toLowerCase();
  const configured = Number(process.env.DEPLOYMENT_BLOCK || 0);
  if (!Number.isSafeInteger(configured) || configured < 0) throw new Error("Invalid DEPLOYMENT_BLOCK");
  const first = artwork.seedOperations.length ? Math.max(...artwork.seedOperations.map(item => item.blockNumber)) + 1 : configured;
  const latest = await provider.getBlockNumber();
  const range = rpcLogBlockRange();
  const skip = new Set([...artwork.seedOperations, ...artwork.transactions].map(item => item.txHash));
  const topics = [MARKET_EVENTS.map(name => market.interface.getEvent(name)!.topicHash)];
  const timestamps = new Map<number, Date>();
  const timeFor = async (blockNumber: number) => {
    if (!timestamps.has(blockNumber)) {
      const block = await provider.getBlock(blockNumber);
      if (!block) throw new Error("History block unavailable");
      timestamps.set(blockNumber, new Date(Number(block.timestamp) * 1000));
    }
    return timestamps.get(blockNumber)!;
  };
  const scan = async (from: number, to: number) => {
    const [transfers, marketLogs] = await Promise.all([
      nft.queryFilter(nft.filters.Transfer(null, null, artwork.tokenId), from, to),
      provider.getLogs({ address: String(market.target), topics, fromBlock: from, toBlock: to }),
    ]);
    const found = new Map<string, ArtworkHistoryItem>();
    for (const log of transfers) {
      if (!(log instanceof ethers.EventLog) || skip.has(log.transactionHash)) continue;
      found.set(`${log.transactionHash}:${log.index}`, {
        kind: log.args.from === ethers.ZeroAddress ? "MINT" : "TRANSFER", txHash: log.transactionHash, blockNumber: log.blockNumber,
        price: null, fromAddress: log.args.from === ethers.ZeroAddress ? null : log.args.from.toLowerCase(),
        toAddress: log.args.to.toLowerCase(), createdAt: await timeFor(log.blockNumber),
      });
    }
    for (const log of marketLogs) {
      if (skip.has(log.transactionHash)) continue;
      const event = market.interface.parseLog(log);
      if (!event || Number(event.args.tokenId) !== artwork.tokenId || String(event.args.nftAddress).toLowerCase() !== nftAddress) continue;
      found.set(`${log.transactionHash}:${log.index}`, {
        kind: KINDS[event.name], txHash: log.transactionHash, blockNumber: log.blockNumber,
        price: event.args.price === undefined && event.args.newPrice === undefined ? null : ethers.formatEther(event.args.price ?? event.args.newPrice),
        fromAddress: event.args.seller?.toLowerCase() || null, toAddress: event.args.buyer?.toLowerCase() || null,
        createdAt: await timeFor(log.blockNumber),
      });
    }
    // Commit each range only after every read succeeds; overlap refreshes remove
    // cached events that disappeared in a short reorg.
    for (const [key, event] of entry.events) if (event.blockNumber >= from && event.blockNumber <= to) entry.events.delete(key);
    for (const [key, event] of found) entry.events.set(key, event);
  };
  let scanned = 0;
  if (entry.head !== undefined && latest < entry.head) {
    for (const [key, event] of entry.events) if (event.blockNumber > latest) entry.events.delete(key);
  }
  if (entry.head === undefined || latest < entry.head || latest - entry.head >= range) {
    entry.cursor = latest;
    entry.head = latest;
    entry.complete = false;
  } else if (latest > entry.head) {
    await scan(Math.max(first, entry.head - 12), latest);
    entry.head = latest;
    scanned++;
  }
  // Start with recent activity so a missing deployment setting cannot delay
  // today's transactions behind millions of old, empty blocks.
  while (entry.cursor! >= first && scanned < 2) {
    const from = Math.max(first, entry.cursor! - range + 1);
    await scan(from, entry.cursor!);
    entry.cursor = from - 1;
    scanned++;
  }
  if (entry.events.size > MAX_EVENTS) {
    entry.events = new Map([...entry.events].sort((a, b) => b[1].blockNumber - a[1].blockNumber).slice(0, MAX_EVENTS));
  }
  entry.complete = entry.cursor! < first && entry.events.size < MAX_EVENTS;
  entry.unavailable = false;
  entry.retryAt = Date.now() + (entry.complete ? 30_000 : 3_000);
}
