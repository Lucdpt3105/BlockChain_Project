import "dotenv/config";
import { ethers } from "ethers";
import fs from "fs";
import path from "path";
import { ThrottledRpcProvider } from "./rpcProvider";

const rpcUrl = process.env.RPC_URL || "http://127.0.0.1:8545";
const fallbackUrls = (process.env.RPC_FALLBACK_URLS || "").split(",").map(url => url.trim()).filter(Boolean);
export const provider = new ThrottledRpcProvider(rpcUrl, 350, {
  fallbackUrls,
  chainId: process.env.CHAIN_ID ? Number(process.env.CHAIN_ID) : undefined,
});

// Đường dẫn file contract đã được script export tự động
const contractsDir = path.resolve(__dirname, "../contracts");

function loadContractConfig(contractName: string) {
  const filePath = path.join(contractsDir, `${contractName}.json`);
  if (!fs.existsSync(filePath)) {
    console.warn(`[Blockchain] Contract config file not found at ${filePath}. Run 'npm run export:frontend' in smart_contract.`);
    return { address: null, abi: [] };
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

export const ArtNFTConfig = loadContractConfig("ArtNFT");
export const ArtMarketplaceConfig = loadContractConfig("ArtMarketplace");

export function getArtNFTContract(runner?: ethers.ContractRunner) {
  const address = process.env.NFT_CONTRACT_ADDRESS || ArtNFTConfig.address;
  if (!address || address === ethers.ZeroAddress) {
    throw new Error("[Blockchain] ArtNFT address not configured.");
  }
  return new ethers.Contract(address, ArtNFTConfig.abi, runner || provider);
}

export function getArtMarketplaceContract(runner?: ethers.ContractRunner) {
  const address = process.env.MARKETPLACE_CONTRACT_ADDRESS || ArtMarketplaceConfig.address;
  if (!address || address === ethers.ZeroAddress) {
    throw new Error("[Blockchain] ArtMarketplace address not configured.");
  }
  return new ethers.Contract(address, ArtMarketplaceConfig.abi, runner || provider);
}

