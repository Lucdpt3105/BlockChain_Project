import { Artwork, SeedOperation } from "@prisma/client";
import { ethers } from "ethers";
import { prisma } from "../config/prisma";
import { provider } from "../config/blockchain";
import { rpcLogBlockRange } from "../config/rpcProvider";
import { reconcileArtwork } from "../modules/artworks/chainSync";
import { priceFor, SeedContext } from "./context";

type Operation = {
  key: string;
  kind: string;
  contract: ethers.Contract;
  eventName: string;
  matches: (event: ChainEvent) => boolean;
  send: () => Promise<ethers.ContractTransactionResponse>;
};

type ChainEvent = { args: any; transactionHash: string; blockNumber: number };

async function findEvent(context: SeedContext, operation: Operation): Promise<ChainEvent | null> {
  const filter = (operation.contract.filters as any)[operation.eventName]();
  const latest = await provider.getBlockNumber();
  const range = rpcLogBlockRange();
  for (let start = context.deploymentBlock; start <= latest; start += range) {
    const logs = await operation.contract.queryFilter(filter, start, Math.min(start + range - 1, latest));
    const found = logs.find(log => log instanceof ethers.EventLog && operation.matches(log));
    if (found instanceof ethers.EventLog) return found;
  }
  return null;
}

function eventFromReceipt(receipt: ethers.TransactionReceipt, operation: Operation): ChainEvent | null {
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== String(operation.contract.target).toLowerCase()) continue;
    try {
      const parsed = operation.contract.interface.parseLog(log);
      if (parsed?.name !== operation.eventName) continue;
      const event = { args: parsed.args, transactionHash: receipt.hash, blockNumber: receipt.blockNumber };
      if (operation.matches(event)) return event;
    } catch { /* Unrelated event. */ }
  }
  return null;
}

async function recordOperation(context: SeedContext, artwork: Artwork, operation: Operation): Promise<SeedOperation> {
  const existing = await prisma.seedOperation.findUnique({ where: { seedRunId_operationKey: { seedRunId: context.run.id, operationKey: operation.key } } });
  if (existing) {
    const receipt = await provider.getTransactionReceipt(existing.txHash);
    if (!receipt || receipt.status !== 1 || receipt.blockNumber !== existing.blockNumber) throw new Error(`Giao dịch ${operation.key} không còn trên Hardhat. Hãy chạy lại seed để tạo chain run mới.`);
    return existing;
  }
  let event = await findEvent(context, operation);
  if (!event) {
    const transaction = await operation.send();
    const receipt = await transaction.wait(1);
    if (!receipt || receipt.status !== 1 || receipt.to?.toLowerCase() !== String(operation.contract.target).toLowerCase()) {
      throw new Error(`Giao dịch ${operation.key} chưa thành công trên đúng contract.`);
    }
    event = eventFromReceipt(receipt, operation);
  }
  if (!event) throw new Error(`Không tìm thấy event ${operation.eventName} cho ${operation.key}.`);
  const receipt = await provider.getTransactionReceipt(event.transactionHash);
  if (!receipt || receipt.status !== 1 || receipt.to?.toLowerCase() !== String(operation.contract.target).toLowerCase()) {
    throw new Error(`Receipt không hợp lệ cho ${operation.key}.`);
  }
  const args = event.args as any;
  const tokenId = Number(args.tokenId);
  if (!Number.isSafeInteger(tokenId) || tokenId <= 0) throw new Error(`Token ID từ chain không hợp lệ cho ${operation.key}.`);
  const rawPrice = args.price ?? args.newPrice;
  const data = {
    seedRunId: context.run.id, artworkId: artwork.id, operationKey: operation.key,
    kind: operation.kind, txHash: receipt.hash, blockNumber: receipt.blockNumber, tokenId,
    price: rawPrice === undefined ? null : ethers.formatEther(rawPrice),
    fromAddress: (args.from ?? args.seller ?? args.owner ?? null)?.toLowerCase(),
    toAddress: (args.to ?? args.buyer ?? args.artist ?? args.approved ?? null)?.toLowerCase(),
  };
  const recorded = await prisma.seedOperation.upsert({ where: { seedRunId_operationKey: { seedRunId: context.run.id, operationKey: operation.key } }, update: {}, create: data });
  console.log(`[Seed] ${operation.key}: ${recorded.txHash} (block ${recorded.blockNumber})`);
  return recorded;
}

function tokenMatches(event: ChainEvent, tokenId: number): boolean { return Number(event.args.tokenId) === tokenId; }

export async function mintArtwork(context: SeedContext, artwork: Artwork, index: number): Promise<Artwork> {
  const artist = context.users.find(user => user.id === artwork.artistId)!;
  const signer = context.signers[context.users.findIndex(user => user.id === artist.id)];
  const operation = await recordOperation(context, artwork, {
    key: `${index}:mint`, kind: "MINT", contract: context.nft, eventName: "ArtworkMinted",
    matches: event => event.args.artist.toLowerCase() === artist.walletAddress && event.args.tokenURI === artwork.metadataIpfsCid,
    send: () => (context.nft.connect(signer) as ethers.Contract).mintArtwork(artist.walletAddress, artwork.metadataIpfsCid),
  });
  if (await context.nft.tokenURI(operation.tokenId) !== artwork.metadataIpfsCid) throw new Error(`Metadata không khớp token ${operation.tokenId}.`);
  const collision = await prisma.artwork.findUnique({ where: { tokenId: operation.tokenId } });
  if (collision && collision.id !== artwork.id) {
    if (collision.metadataIpfsCid === artwork.metadataIpfsCid) throw new Error(`Token ${operation.tokenId} đã thuộc tác phẩm khác trên chain hiện tại.`);
    // Hardhat restarted: retain old records/history, detach only the obsolete live token pointer.
    await prisma.artwork.update({ where: { id: collision.id }, data: { tokenId: null, status: "PENDING" } });
  }
  const updated = await prisma.artwork.update({ where: { id: artwork.id }, data: { tokenId: operation.tokenId, status: "DRAFT" } });
  await reconcileArtwork(updated.id);
  return updated;
}

async function approveIfNeeded(context: SeedContext, artwork: Artwork, index: number, ownerIndex: number): Promise<void> {
  const owner = context.users[ownerIndex].walletAddress!;
  const tokenId = artwork.tokenId!;
  if ((await context.nft.getApproved(tokenId)).toLowerCase() === String(context.market.target).toLowerCase()) return;
  await recordOperation(context, artwork, {
    key: `${index}:approve`, kind: "APPROVE", contract: context.nft, eventName: "Approval",
    matches: event => tokenMatches(event, tokenId) && event.args.owner.toLowerCase() === owner && event.args.approved.toLowerCase() === String(context.market.target).toLowerCase(),
    send: () => (context.nft.connect(context.signers[ownerIndex]) as ethers.Contract).approve(context.market.target, tokenId),
  });
}

export async function listArtwork(context: SeedContext, artwork: Artwork, index: number, final = false): Promise<void> {
  const ownerIndex = context.users.findIndex(user => user.id === artwork.artistId);
  const owner = context.users[ownerIndex].walletAddress!;
  const tokenId = artwork.tokenId!;
  const price = priceFor(context.run.id, index, final ? 5 : 0);
  const operationKey = `${index}:${final ? "relist" : "list"}`;
  const completed = await prisma.seedOperation.findUnique({ where: { seedRunId_operationKey: { seedRunId: context.run.id, operationKey } } });
  if (!completed) await approveIfNeeded(context, artwork, index, ownerIndex);
  await recordOperation(context, artwork, {
    key: operationKey, kind: "LIST", contract: context.market, eventName: "ItemListed",
    matches: event => tokenMatches(event, tokenId) && event.args.nftAddress.toLowerCase() === String(context.nft.target).toLowerCase() && event.args.seller.toLowerCase() === owner && event.args.price === price,
    send: () => (context.market.connect(context.signers[ownerIndex]) as ethers.Contract).listItem(context.nft.target, tokenId, price),
  });
  await reconcileArtwork(artwork.id);
}

export async function buyArtwork(context: SeedContext, artwork: Artwork, index: number): Promise<number> {
  const artistIndex = context.users.findIndex(user => user.id === artwork.artistId);
  const buyerIndex = (artistIndex + 1 + index % (context.users.length - 1)) % context.users.length;
  const buyer = context.users[buyerIndex].walletAddress!;
  const tokenId = artwork.tokenId!;
  const price = priceFor(context.run.id, index);
  await recordOperation(context, artwork, {
    key: `${index}:buy`, kind: "BUY", contract: context.market, eventName: "ItemSold",
    matches: event => tokenMatches(event, tokenId) && event.args.nftAddress.toLowerCase() === String(context.nft.target).toLowerCase() && event.args.buyer.toLowerCase() === buyer && event.args.price === price,
    send: () => (context.market.connect(context.signers[buyerIndex]) as ethers.Contract).buyItem(context.nft.target, tokenId, { value: price }),
  });
  await reconcileArtwork(artwork.id);
  return buyerIndex;
}

export async function transferArtwork(context: SeedContext, artwork: Artwork, index: number, buyerIndex: number): Promise<void> {
  const receiverIndex = (buyerIndex + 1) % context.users.length;
  const buyer = context.users[buyerIndex].walletAddress!;
  const receiver = context.users[receiverIndex].walletAddress!;
  const tokenId = artwork.tokenId!;
  await recordOperation(context, artwork, {
    key: `${index}:transfer`, kind: "TRANSFER", contract: context.nft, eventName: "Transfer",
    matches: event => tokenMatches(event, tokenId) && event.args.from.toLowerCase() === buyer && event.args.to.toLowerCase() === receiver,
    send: () => (context.nft.connect(context.signers[buyerIndex]) as ethers.Contract).transferFrom(buyer, receiver, tokenId),
  });
  await reconcileArtwork(artwork.id);
}

export async function updateListingPrice(context: SeedContext, artwork: Artwork, index: number): Promise<void> {
  const artistIndex = context.users.findIndex(user => user.id === artwork.artistId);
  const tokenId = artwork.tokenId!;
  const price = priceFor(context.run.id, index, 3);
  await recordOperation(context, artwork, {
    key: `${index}:price`, kind: "PRICE_UPDATE", contract: context.market, eventName: "ListingPriceUpdated",
    matches: event => tokenMatches(event, tokenId) && event.args.nftAddress.toLowerCase() === String(context.nft.target).toLowerCase() && event.args.newPrice === price,
    send: () => (context.market.connect(context.signers[artistIndex]) as ethers.Contract).updateListingPrice(context.nft.target, tokenId, price),
  });
  await reconcileArtwork(artwork.id);
}

export async function cancelListing(context: SeedContext, artwork: Artwork, index: number): Promise<void> {
  const artistIndex = context.users.findIndex(user => user.id === artwork.artistId);
  const tokenId = artwork.tokenId!;
  await recordOperation(context, artwork, {
    key: `${index}:cancel`, kind: "CANCEL", contract: context.market, eventName: "ItemCanceled",
    matches: event => tokenMatches(event, tokenId) && event.args.nftAddress.toLowerCase() === String(context.nft.target).toLowerCase(),
    send: () => (context.market.connect(context.signers[artistIndex]) as ethers.Contract).cancelListing(context.nft.target, tokenId),
  });
  await reconcileArtwork(artwork.id);
}
