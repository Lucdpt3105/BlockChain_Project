const fs = require('node:fs');
const path = require('node:path');
const { JsonRpcProvider, getAddress, keccak256 } = require('ethers');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

async function main() {
  const expected = Number(process.env.CHAIN_ID);
  if (!Number.isSafeInteger(expected) || expected <= 0) throw new Error('Set CHAIN_ID to the deployed network.');
  if (!process.env.RPC_URL) throw new Error('Set RPC_URL.');
  if (expected === 11155111) {
    const firstBlock = Number(process.env.DEPLOYMENT_BLOCK);
    if (!Number.isSafeInteger(firstBlock) || firstBlock <= 0) throw new Error('Set DEPLOYMENT_BLOCK to the first Sepolia contract deployment block.');
    if (process.env.STORAGE_MODE === 'local' || !process.env.PINATA_API_KEY || !process.env.PINATA_SECRET_API_KEY) throw new Error('Sepolia needs Pinata storage and credentials; local storage is unsuitable for public NFTs.');
  }
  const provider = new JsonRpcProvider(process.env.RPC_URL);
  const actual = Number((await provider.getNetwork()).chainId);
  if (actual !== expected) throw new Error(`RPC chain ${actual} does not match CHAIN_ID ${expected}.`);
  for (const name of ['ArtNFT', 'ArtMarketplace']) {
    const file = JSON.parse(fs.readFileSync(path.resolve(__dirname, `../src/contracts/${name}.json`), 'utf8'));
    if (file.chainId !== expected) throw new Error(`${name}.json chain ${file.chainId} does not match CHAIN_ID ${expected}.`);
    const address = getAddress(process.env[name === 'ArtNFT' ? 'NFT_CONTRACT_ADDRESS' : 'MARKETPLACE_CONTRACT_ADDRESS'] || file.address);
    const code = await provider.getCode(address);
    if (code === '0x') throw new Error(`${name} has no contract code at ${address} on chain ${expected}.`);
    const artifactPath = path.resolve(__dirname, `../../smart_contract/artifacts/contracts/${name}.sol/${name}.json`);
    if (process.argv.includes('--strict-bytecode') && fs.existsSync(artifactPath)) {
      const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
      if (keccak256(code) !== keccak256(artifact.deployedBytecode)) throw new Error(`${name} bytecode differs from the current compiled contract. Redeploy before using this network.`);
    }
    const clientFile = JSON.parse(fs.readFileSync(path.resolve(__dirname, `../../client/src/contracts/${name}.json`), 'utf8'));
    if (clientFile.chainId !== expected || getAddress(clientFile.address) !== address) throw new Error(`Client ${name}.json differs from backend.`);
    console.log(`${name}: ${address} on chain ${expected}`);
  }
  console.log('Blockchain configuration: OK');
}

main().catch((error) => { console.error(`Blockchain configuration failed: ${error.message}`); process.exitCode = 1; });
