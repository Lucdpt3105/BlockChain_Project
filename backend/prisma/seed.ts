import "dotenv/config";
import { prisma } from "../src/config/prisma";
import { prepareSeed, prepareArtwork } from "../src/seed/context";
import { mintArtwork, listArtwork, buyArtwork, transferArtwork, updateListingPrice, cancelListing } from "../src/seed/operations";
import { reconcileArtwork } from "../src/modules/artworks/chainSync";

async function main() {
  const context = await prepareSeed();
  const { config, run } = context;
  console.log(`[Seed] Hardhat ${run.chainId}, run ${run.id}; ${config.artworks} NFT, ${config.listings} listed, ${config.sales} sales.`);
  const artworks = [];
  for (let index = 0; index < config.artworks; index++) {
    artworks.push(await prepareArtwork(context, index));
    if ((index + 1) % 10 === 0) console.log(`[Seed] Prepared ${index + 1}/${config.artworks} artwork images and metadata.`);
  }
  for (let index = 0; index < artworks.length; index++) {
    artworks[index] = await mintArtwork(context, artworks[index], index);
  }
  for (let index = 0; index < config.sales; index++) {
    await listArtwork(context, artworks[index], index);
    const buyerIndex = await buyArtwork(context, artworks[index], index);
    if (index < config.transfers) await transferArtwork(context, artworks[index], index, buyerIndex);
  }
  for (let offset = 0; offset < config.listings; offset++) {
    const index = config.sales + offset;
    const artwork = artworks[index];
    await listArtwork(context, artwork, index);
    if (offset < config.priceUpdates) await updateListingPrice(context, artwork, index);
    if (offset < config.cancellations) {
      await cancelListing(context, artwork, index);
      await listArtwork(context, artwork, index, true);
    }
  }
  for (const artwork of artworks) await reconcileArtwork(artwork.id);
  const [listed, sales, operations] = await Promise.all([
    prisma.artwork.count({ where: { seedRunId: run.id, status: "LISTED" } }),
    prisma.transaction.count({ where: { artwork: { seedRunId: run.id } } }),
    prisma.seedOperation.count({ where: { seedRunId: run.id } }),
  ]);
  if (listed !== config.listings || sales !== config.sales) {
    throw new Error(`Seed chưa đạt mục tiêu: ${listed}/${config.listings} listing, ${sales}/${config.sales} sales. Chạy lại để tiếp tục.`);
  }
  console.log(`[Seed] Done: ${config.users} users, ${config.categories} categories, ${config.collections} collections, ${artworks.length} minted NFTs, ${listed} active listings, ${sales} sales, ${operations} on-chain receipts.`);
  console.log(`[Seed] Dev wallets: ${context.users.map((user, index) => `${index}: ${user.walletAddress}`).join(", ")}`);
}

main().catch(error => { console.error("[Seed] Failed:", error); process.exitCode = 1; })
  .finally(async () => { await prisma.$disconnect(); });
