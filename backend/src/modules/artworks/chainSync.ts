import { ethers } from "ethers";
import { prisma } from "../../config/prisma";
import { provider, getArtNFTContract, getArtMarketplaceContract } from "../../config/blockchain";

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

// Serialize reconciliation within this API process; every refresh derives current state
// from chain and replays sales idempotently, including events missed while offline.
let queue: Promise<unknown> = Promise.resolve();
export function reconcileArtwork(id: string): Promise<any> {
  const task = queue.then(() => reconcile(id));
  queue = task.catch(() => undefined);
  return task;
}
async function reconcile(id: string) {
  const artwork = await prisma.artwork.findUniqueOrThrow({ where: { id } });
  if (!artwork.tokenId) return artwork;
  const nft = getArtNFTContract();
  const market = getArtMarketplaceContract();
  const block = Number(await provider.send("eth_blockNumber", []));
  const [ownerAddress, listing] = await Promise.all([
    nft.ownerOf(artwork.tokenId, { blockTag: block }),
    market.getListing(nft.target, artwork.tokenId, { blockTag: block }),
  ]);
  // Bounded RPC ranges support providers with eth_getLogs limits.
  const from = Number(process.env.DEPLOYMENT_BLOCK || 0);
  const sales: ethers.EventLog[] = [];
  for (let start = from; start <= block; start += 2000) {
    const logs = await market.queryFilter(market.filters.ItemSold(null, null, nft.target), start, Math.min(start + 1999, block));
    for (const log of logs) if (log instanceof ethers.EventLog && Number(log.args.tokenId) === artwork.tokenId) sales.push(log);
  }
  return prisma.$transaction(async tx => {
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
      ownerId: owner.id, status: listing.active ? "LISTED" : sales.length ? "SOLD" : "DRAFT",
      ...(listing.price > 0n ? { price: ethers.formatEther(listing.price) } : {}),
    } });
  });
}
