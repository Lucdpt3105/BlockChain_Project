import { ethers } from "ethers";
import { prisma } from "../../config/prisma";
import { provider, getArtNFTContract, getArtMarketplaceContract } from "../../config/blockchain";
import { rpcLogBlockRange } from "../../config/rpcProvider";

export async function verifiedReceipt(hash: string, contract: string | string[]) {
  if (!/^0x[0-9a-f]{64}$/i.test(hash || "")) throw new Error("Mã giao dịch không hợp lệ.");
  const receipt = await provider.getTransactionReceipt(hash);
  const addresses = (Array.isArray(contract) ? contract : [contract]).map(address => address.toLowerCase());
  // Wallets can route calls through another contract. Trust the log emitter,
  // then let the caller validate the specific event, wallet, token and metadata.
  if (!receipt || receipt.status !== 1 || !receipt.logs.some(log => addresses.includes(log.address.toLowerCase()))) throw new Error("Giao dịch chưa thành công hoặc sai contract.");
  return receipt;
}
export function parsedEvents(receipt: ethers.TransactionReceipt, contract: ethers.Contract) {
  return receipt.logs.filter(log => log.address.toLowerCase() === String(contract.target).toLowerCase()).flatMap(log => {
    try { const event = contract.interface.parseLog(log); return event ? [event] : []; } catch { return []; }
  });
}

// Serialize reconciliation within this API process. A confirmed receipt records
// that transaction without depending on historical log availability; replay is
// reserved for callers explicitly reconciling history (e.g. the local seed).
let queue: Promise<unknown> = Promise.resolve();
const pending = new Map<string, Promise<any>>();
const syncedBlocks = new Map<string, number>();
export function reconcileArtwork(id: string, receipt?: ethers.TransactionReceipt): Promise<any> {
  // Different confirmed transactions must each be recorded, even if they affect
  // the same artwork while another reconciliation is still running.
  const key = `${id}:${receipt?.hash || "history"}`;
  const existing = pending.get(key);
  if (existing) return existing;
  const task = queue.then(() => reconcile(id, receipt));
  pending.set(key, task);
  queue = task.catch(() => undefined);
  void task.finally(() => { pending.delete(key); }).catch(() => undefined);
  return task;
}
async function reconcile(id: string, receipt?: ethers.TransactionReceipt) {
  const artwork = await prisma.artwork.findUniqueOrThrow({ where: { id } });
  if (!artwork.tokenId) return artwork;
  const nft = getArtNFTContract();
  const market = getArtMarketplaceContract();
  const receiptSales = receipt ? parsedEvents(receipt, market).filter(event => event.name === "ItemSold"
    && String(event.args.nftAddress).toLowerCase() === String(nft.target).toLowerCase()
    && Number(event.args.tokenId) === artwork.tokenId) : [];
  if (receipt) {
    const nftMatch = parsedEvents(receipt, nft).some(event => ["Transfer", "ArtworkMinted"].includes(event.name) && Number(event.args.tokenId) === artwork.tokenId);
    const marketMatch = parsedEvents(receipt, market).some(event => ["ItemListed", "ItemSold", "ItemCanceled", "ListingPriceUpdated"].includes(event.name)
      && String(event.args.nftAddress).toLowerCase() === String(nft.target).toLowerCase() && Number(event.args.tokenId) === artwork.tokenId);
    if (receipt.status !== 1 || !/^0x[0-9a-f]{64}$/i.test(receipt.hash) || !Number.isSafeInteger(receipt.blockNumber) || receipt.blockNumber < 0 || (!nftMatch && !marketMatch)) {
      throw new Error("Receipt không khớp giao dịch thành công của tác phẩm.");
    }
  }
  const block = Number(await provider.send("eth_blockNumber", []));
  if (receipt && receipt.blockNumber > block) throw new Error("RPC chưa cập nhật đến block giao dịch. Hãy đồng bộ lại sau.");
  const [ownerAddress, listing] = await Promise.all([
    nft.ownerOf(artwork.tokenId, { blockTag: block }),
    market.getListing(nft.target, artwork.tokenId, { blockTag: block }),
  ]);
  // Bounded RPC ranges support providers with eth_getLogs limits.
  // Replay an overlap for short reorgs. Advance only after the DB commit succeeds.
  // On restart a full replay restores the cursor without requiring a schema change.
  const from = Math.max(Number(process.env.DEPLOYMENT_BLOCK || 0), (syncedBlocks.get(id) ?? 12) - 12);
  const sales: { args: ethers.Result; transactionHash: string; blockNumber: number }[] = receiptSales.map(event => ({
    args: event.args, transactionHash: receipt!.hash, blockNumber: receipt!.blockNumber,
  }));
  const range = rpcLogBlockRange();
  for (let start = from; !receipt && start <= block; start += range) {
    const logs = await market.queryFilter(market.filters.ItemSold(null, null, nft.target), start, Math.min(start + range - 1, block));
    for (const log of logs) if (log instanceof ethers.EventLog && Number(log.args.tokenId) === artwork.tokenId) sales.push(log);
  }
  const updated = await prisma.$transaction(async tx => {
    const userFor = async (address: string) => {
      const walletAddress = address.toLowerCase();
      return tx.user.upsert({ where: { walletAddress }, update: {}, create: { walletAddress } });
    };
    for (const sale of sales) {
      const seller = await userFor(sale.args.seller);
      const buyer = await userFor(sale.args.buyer);
      await tx.transaction.upsert({ where: { txHash: sale.transactionHash }, update: {}, create: {
        txHash: sale.transactionHash, blockNumber: sale.blockNumber, price: ethers.formatEther(sale.args.price),
        artworkId: id, sellerId: seller.id, buyerId: buyer.id,
      } });
    }
    const owner = await userFor(ownerAddress);
    return tx.artwork.update({ where: { id }, data: {
      ownerId: owner.id, status: listing.active ? "LISTED" : sales.length || await tx.transaction.count({ where: { artworkId: id } }) > 0 ? "SOLD" : "DRAFT",
      ...(listing.price > 0n ? { price: ethers.formatEther(listing.price) } : {}),
    } });
  });
  // A single receipt does not prove that older sales have all been replayed.
  if (!receipt) syncedBlocks.set(id, block);
  return updated;
}
