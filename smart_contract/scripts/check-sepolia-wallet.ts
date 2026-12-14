import { network } from "hardhat";
import { formatEther } from "viem";

const { viem } = await network.create();
const publicClient = await viem.getPublicClient();
const chainId = await publicClient.getChainId();

if (chainId !== 11155111) {
  throw new Error(`Expected Sepolia (11155111), got chain ${chainId}`);
}

const [wallet] = await viem.getWalletClients();
if (wallet === undefined) {
  throw new Error("No deployer wallet is configured");
}

const address = wallet.account.address;
const balance = await publicClient.getBalance({ address });

console.log(`Network: Sepolia (${chainId})`);
console.log(`Deployer: ${address}`);
console.log(`Balance: ${formatEther(balance)} Sepolia ETH`);
