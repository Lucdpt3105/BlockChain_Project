require('dotenv').config();
if (process.argv.includes('--local')) require('./local-config.cjs');
const { PrismaClient } = require('@prisma/client');
const { ethers } = require('ethers');
const nftAbi = require('../src/contracts/ArtNFT.json').abi;
const marketAbi = require('../src/contracts/ArtMarketplace.json').abi;
const prisma = new PrismaClient();
(async () => {
  const run = await prisma.seedRun.findFirst({ orderBy: { createdAt: 'desc' } });
  if (!run) { console.log('No seed run yet.'); return; }
  const [artworks, minted, listed, sales, operations] = await Promise.all([
    prisma.artwork.count({ where: { seedRunId: run.id } }),
    prisma.artwork.count({ where: { seedRunId: run.id, tokenId: { not: null } } }),
    prisma.artwork.count({ where: { seedRunId: run.id, status: 'LISTED' } }),
    prisma.transaction.count({ where: { artwork: { seedRunId: run.id } } }),
    prisma.seedOperation.groupBy({ by: ['kind'], where: { seedRunId: run.id }, _count: true }),
  ]);
  console.log(JSON.stringify({ run: run.id, chainId: run.chainId, artworks, minted, listed, sales, operations: Object.fromEntries(operations.map(row => [row.kind, row._count])) }, null, 2));
  if (process.argv.includes('--verify-chain')) {
    const rpc = new URL(process.env.RPC_URL || 'http://127.0.0.1:8545');
    if (!['127.0.0.1', 'localhost', '::1'].includes(rpc.hostname)) throw new Error('Chain verification is local-only.');
    const provider = new ethers.JsonRpcProvider(rpc.toString());
    if ((await provider.getNetwork()).chainId !== 31337n) throw new Error('RPC is not Hardhat chain 31337.');
    const nft = new ethers.Contract(run.nftAddress, nftAbi, provider);
    const market = new ethers.Contract(run.marketplaceAddress, marketAbi, provider);
    const rows = await prisma.artwork.findMany({ where: { seedRunId: run.id }, include: { owner: true } });
    const mismatches = [];
    for (const artwork of rows) {
      if (!artwork.tokenId) { mismatches.push(`${artwork.seedIndex}: missing tokenId`); continue; }
      try {
        const [uri, owner, listing] = await Promise.all([nft.tokenURI(artwork.tokenId), nft.ownerOf(artwork.tokenId), market.getListing(run.nftAddress, artwork.tokenId)]);
        if (uri !== artwork.metadataIpfsCid) mismatches.push(`${artwork.seedIndex}: metadata URI`);
        if (owner.toLowerCase() !== artwork.owner.walletAddress) mismatches.push(`${artwork.seedIndex}: owner`);
        if (Boolean(listing.active) !== (artwork.status === 'LISTED')) mismatches.push(`${artwork.seedIndex}: listing status`);
      } catch (error) { mismatches.push(`${artwork.seedIndex}: ${error.shortMessage || error.message}`); }
    }
    const saleRows = await prisma.transaction.findMany({ where: { artwork: { seedRunId: run.id } } });
    for (const sale of saleRows) {
      const receipt = await provider.getTransactionReceipt(sale.txHash);
      if (!receipt || receipt.status !== 1 || receipt.blockNumber !== sale.blockNumber || receipt.to.toLowerCase() !== run.marketplaceAddress) mismatches.push(`sale ${sale.txHash}: receipt`);
    }
    console.log(`Chain verification: ${rows.length} NFTs, ${saleRows.length} sales, ${mismatches.length} mismatches.`);
    if (mismatches.length) { console.log(mismatches.slice(0, 20).join('\n')); process.exitCode = 1; }
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
