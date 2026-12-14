import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";

const network = process.argv[2] || "local";
const chainIds = { local: 31337, sepolia: 11155111 };
if (!(network in chainIds)) throw new Error("Usage: npm run export:frontend -- [local|sepolia]");
const chainId = chainIds[network];
const deployedAddressesPath = `ignition/deployments/chain-${chainId}/deployed_addresses.json`;

if (!existsSync(deployedAddressesPath)) throw new Error(`Missing ${deployedAddressesPath}. Deploy to ${network} before exporting.`);
const deployedAddresses = JSON.parse(await readFile(deployedAddressesPath, "utf8"));

const contractsToExport = [
  {
    name: "ArtNFT",
    artifactPath: "artifacts/contracts/ArtNFT.sol/ArtNFT.json",
    ignitionKey: "ArtMarketplaceModule#ArtNFT",
  },
  {
    name: "ArtMarketplace",
    artifactPath: "artifacts/contracts/ArtMarketplace.sol/ArtMarketplace.json",
    ignitionKey: "ArtMarketplaceModule#ArtMarketplace",
  },
];

const targetDirs = [
  "../client/src/contracts",
  "../backend/src/contracts",
];

for (const dir of targetDirs) {
  await mkdir(dir, { recursive: true });
}

const exports = [];
for (const { name, artifactPath, ignitionKey } of contractsToExport) {
  if (!existsSync(artifactPath)) throw new Error(`Missing ${artifactPath}. Run npm run build first.`);

  const artifact = JSON.parse(await readFile(artifactPath, "utf8"));
  const address = deployedAddresses[ignitionKey] ?? null;
  if (!/^0x[0-9a-f]{40}$/i.test(address || "")) throw new Error(`Missing ${name} address in ${deployedAddressesPath}`);

  const exportData = {
    chainId,
    address,
    abi: artifact.abi,
  };

  exports.push({ name, exportData });
}

for (const { name, exportData } of exports) {
  for (const dir of targetDirs) {
    const dest = `${dir}/${name}.json`;
    await writeFile(dest, `${JSON.stringify(exportData, null, 2)}\n`);
    console.log(`[Export] Saved ${name} to ${dest} (address: ${exportData.address})`);
  }
}

console.log("Contracts exported successfully!");
