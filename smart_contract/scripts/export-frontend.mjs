import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";

const deployedAddressesPath = "ignition/deployments/chain-31337/deployed_addresses.json";

let deployedAddresses = {};
if (existsSync(deployedAddressesPath)) {
  try {
    deployedAddresses = JSON.parse(await readFile(deployedAddressesPath, "utf8"));
  } catch (e) {
    console.warn("Could not read deployed addresses file:", e.message);
  }
}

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

for (const { name, artifactPath, ignitionKey } of contractsToExport) {
  if (!existsSync(artifactPath)) {
    console.warn(`Artifact for ${name} not found at ${artifactPath}. Run 'npm run build' first.`);
    continue;
  }

  const artifact = JSON.parse(await readFile(artifactPath, "utf8"));
  const address = deployedAddresses[ignitionKey] ?? null;

  const exportData = {
    chainId: 31337,
    address,
    abi: artifact.abi,
  };

  for (const dir of targetDirs) {
    const dest = `${dir}/${name}.json`;
    await writeFile(dest, `${JSON.stringify(exportData, null, 2)}\n`);
    console.log(`[Export] Saved ${name} to ${dest} (address: ${address || "not deployed yet"})`);
  }
}

console.log("Contracts exported successfully!");
