import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("ArtMarketplaceModule", (m) => {
  const deployer = m.getAccount(0);

  // Deploy hợp đồng ArtNFT
  const artNft = m.contract("ArtNFT", [deployer]);

  // Deploy hợp đồng ArtMarketplace (chủ sàn và người nhận phí mặc định là deployer)
  const artMarketplace = m.contract("ArtMarketplace", [deployer, deployer]);

  return { artNft, artMarketplace };
});

