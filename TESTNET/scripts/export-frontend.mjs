import { mkdir, readFile, writeFile } from "node:fs/promises";

const artifactPath = "artifacts/contracts/Counter.sol/Counter.json";
const deployedAddressesPath =
  "ignition/deployments/chain-31337/deployed_addresses.json";
const destination = "frontend/Counter.json";

const artifact = JSON.parse(await readFile(artifactPath, "utf8"));
let address = null;

try {
  const deployedAddresses = JSON.parse(
    await readFile(deployedAddressesPath, "utf8"),
  );
  address = deployedAddresses["CounterModule#Counter"] ?? null;
} catch {
  // ABI vẫn hữu ích trước khi deploy; address sẽ được điền sau deploy local.
}

await mkdir("frontend", { recursive: true });
await writeFile(
  destination,
  `${JSON.stringify({ chainId: 31337, address, abi: artifact.abi }, null, 2)}\n`,
);

console.log(`Exported ${destination}`);
if (address === null) {
  console.warn("No local deployment found. Run npm run deploy:local first.");
}
