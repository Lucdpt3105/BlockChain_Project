import "dotenv/config";
import { promises as fs } from "fs";
import path from "path";
import { ethers } from "ethers";
import { Artwork, Category, Collection, SeedRun, User } from "@prisma/client";
import { prisma } from "../config/prisma";
import { provider, getArtNFTContract, getArtMarketplaceContract } from "../config/blockchain";
import { processArtworkImage } from "../common/utils/imageProcessor";
import { uploadFileToIPFS, uploadJSONToIPFS } from "../config/pinata";
import { seedThemes as artThemes, artworkTheme, artworkSource, sourceDescription, sourceMetadata, avatarBio, downloadSeedImage, ensureSeedAvatar } from "./sourceImages";
import { seedConfig, SeedConfig } from "./config";

export type SeedContext = {
  config: SeedConfig;
  run: SeedRun;
  nft: ethers.Contract;
  market: ethers.Contract;
  users: User[];
  signers: ethers.JsonRpcSigner[];
  categories: Category[];
  collections: Collection[];
  deploymentBlock: number;
};

async function deploymentBlock(address: string, latest: number): Promise<number> {
  let low = 0, high = latest;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (await provider.getCode(address, mid) === "0x") low = mid + 1;
    else high = mid;
  }
  return low;
}

export async function prepareSeed(): Promise<SeedContext> {
  const config = seedConfig();
  const rpc = new URL(process.env.RPC_URL || "http://127.0.0.1:8545");
  if (!["127.0.0.1", "localhost", "::1"].includes(rpc.hostname) || process.env.NODE_ENV === "production") {
    throw new Error("Seed chỉ được phép chạy trên Hardhat RPC local, không chạy trên mainnet hoặc production.");
  }
  const network = await provider.getNetwork();
  if (network.chainId !== 31337n) throw new Error(`Seed chỉ hỗ trợ Hardhat chain 31337; RPC hiện tại là ${network.chainId}.`);
  const nft = getArtNFTContract();
  const market = getArtMarketplaceContract();
  const nftAddress = String(nft.target).toLowerCase();
  const marketAddress = String(market.target).toLowerCase();
  if (nftAddress === marketAddress || await provider.getCode(nftAddress) === "0x" || await provider.getCode(marketAddress) === "0x") {
    throw new Error("Chưa tìm thấy ArtNFT và ArtMarketplace trên Hardhat. Hãy deploy và export địa chỉ contract trước.");
  }
  const latestBlock = await provider.getBlockNumber();
  const nftBlock = await deploymentBlock(nftAddress, latestBlock);
  const marketBlock = await deploymentBlock(marketAddress, latestBlock);
  const [nftDeployment, marketDeployment] = await Promise.all([provider.getBlock(nftBlock), provider.getBlock(marketBlock)]);
  if (!nftDeployment?.hash || !marketDeployment?.hash) throw new Error("Không đọc được block triển khai contract.");
  const deploymentBlockHash = `${nftDeployment.hash}:${marketDeployment.hash}`;
  const candidates = await prisma.seedRun.findMany({ where: { chainId: 31337, nftAddress, marketplaceAddress: marketAddress, deploymentBlockHash }, orderBy: { createdAt: "desc" }, take: 1 });
  let run: SeedRun | undefined = candidates[0];
  if (run) {
    const mint = await prisma.seedOperation.findFirst({ where: { seedRunId: run.id, kind: "MINT" }, include: { artwork: true } });
    if (mint) {
      const receipt = await provider.getTransactionReceipt(mint.txHash);
      let tokenUri: string | null = null;
      try { tokenUri = await nft.tokenURI(mint.tokenId); } catch { /* Chain was restarted. */ }
      if (!receipt || receipt.status !== 1 || receipt.blockNumber !== mint.blockNumber || tokenUri !== mint.artwork.metadataIpfsCid) run = undefined;
    }
  }
  if (!run) {
    run = await prisma.seedRun.create({ data: { chainId: 31337, nftAddress, marketplaceAddress: marketAddress, deploymentBlockHash } });
    console.log(`[Seed] New chain run ${run.id}; existing database records are preserved.`);
  } else console.log(`[Seed] Resuming chain run ${run.id}.`);
  const accounts: string[] = await provider.send("eth_accounts", []);
  if (accounts.length < config.users) throw new Error(`Hardhat có ${accounts.length} tài khoản, cần ${config.users}.`);
  const addresses = accounts.slice(0, config.users).map(address => address.toLowerCase());
  const users: User[] = [];
  for (let i = 0; i < addresses.length; i++) {
    const user = await prisma.user.upsert({ where: { walletAddress: addresses[i] }, update: {}, create: { walletAddress: addresses[i], walletLinkedAt: new Date(), username: `Nghệ sĩ mẫu ${String(i + 1).padStart(2, "0")}`, bio: avatarBio(i) } });
    // Only fill missing avatars on accounts carrying the original demo name.
    if (user.username === `Nghệ sĩ mẫu ${String(i + 1).padStart(2, "0")}`) {
      await ensureSeedAvatar(user, i);
      if (!user.bio) await prisma.user.updateMany({ where: { id: user.id, bio: null }, data: { bio: avatarBio(i) } });
    }
    users.push(user);
  }
  const signers = await Promise.all(accounts.slice(0, config.users).map(address => provider.getSigner(address)));
  const categories: Category[] = [];
  for (let i = 0; i < config.categories; i++) {
    const theme = artThemes[i % artThemes.length];
    const suffix = Math.floor(i / artThemes.length);
    const slug = suffix ? `${theme.slug}-${suffix + 1}` : theme.slug;
    categories.push(await prisma.category.upsert({ where: { slug }, update: {}, create: { slug, name: suffix ? `${theme.name} ${suffix + 1}` : theme.name, description: theme.description } }));
  }
  const collections: Collection[] = [];
  for (let i = 0; i < config.collections; i++) {
    const ownerId = users[i % users.length].id;
    const name = `KRYPT Mẫu ${String(i + 1).padStart(2, "0")} · ${artThemes[i % artThemes.length].name}`;
    collections.push(await prisma.collection.upsert({ where: { ownerId_name: { ownerId, name } }, update: {}, create: { ownerId, name, description: `Bộ sưu tập nghệ thuật số mẫu ${i + 1} cho Hardhat Local.` } }));
  }
  return { config, run, nft, market, users, signers, categories, collections, deploymentBlock: Math.min(nftBlock, marketBlock) };
}

export function priceFor(runId: string, index: number, extra = 0): bigint {
  const offset = BigInt(`0x${runId.replace(/-/g, "").slice(0, 8)}`) * 1_000_000n;
  return 100_000_000_000_000_000n + BigInt(index % 15) * 10_000_000_000_000_000n + offset + BigInt(extra) * 1_000_000_000_000_000n;
}

export async function prepareArtwork(context: SeedContext, index: number): Promise<Artwork> {
  const existing = await prisma.artwork.findUnique({ where: { seedRunId_seedIndex: { seedRunId: context.run.id, seedIndex: index } } });
  if (existing) return existing;
  const collection = context.collections[index % context.collections.length];
  const artist = context.users.find(user => user.id === collection.ownerId)!;
  const category = context.categories.find(item => item.slug === artworkTheme(index).slug) || context.categories[0];
  const source = artworkSource(index);
  const { title } = source;
  const description = sourceDescription(index);
  const tempDir = path.resolve(process.cwd(), "uploads", "temp");
  await fs.mkdir(tempDir, { recursive: true });
  const tempFile = path.join(tempDir, `seed-${context.run.id}-${index}.png`);
  try {
    await downloadSeedImage(source.imageUrl, tempFile);
    const processed = await processArtworkImage(tempFile, `seed-${context.run.id}-${index}.png`);
    const originalIpfsCid = await uploadFileToIPFS(tempFile, title);
    const thumbnailUrl = await uploadFileToIPFS(processed.thumbnailPath, `${title} preview`);
    const metadata = {
      name: title, description, image: originalIpfsCid,
      external_url: thumbnailUrl,
      ...sourceMetadata(index),
      attributes: [
        { trait_type: "Category", value: category.name },
        { trait_type: "Medium", value: source.medium },
        { trait_type: "Original Artist", value: source.artist },
        { trait_type: "Collection", value: collection.name },
        { trait_type: "Artist", value: artist.walletAddress },
        { trait_type: "Seed Run", value: context.run.id },
        { trait_type: "Edition", value: index + 1 },
      ],
    };
    const metadataIpfsCid = await uploadJSONToIPFS(metadata, `${title} metadata`);
    return await prisma.artwork.create({ data: {
      seedRunId: context.run.id, seedIndex: index, categoryId: category.id, collectionId: collection.id,
      title, description, price: ethers.formatEther(priceFor(context.run.id, index)),
      thumbnailUrl, originalIpfsCid, metadataIpfsCid,
      artistId: artist.id, ownerId: artist.id, status: "PENDING",
    } });
  } finally { await fs.unlink(tempFile).catch(() => undefined); }
}
