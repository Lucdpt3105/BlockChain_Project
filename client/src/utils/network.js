import artNft from "../contracts/ArtNFT.json";

export const configuredChainId = artNft.chainId;
export const networkName = configuredChainId === 11155111 ? "Sepolia" : configuredChainId === 31337 ? "Hardhat Local" : `Chain ID ${configuredChainId}`;
