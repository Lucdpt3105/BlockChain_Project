import { ethers } from "ethers";
import { prisma } from "../../config/prisma";
import { getArtNFTContract, provider } from "../../config/blockchain";
import { isMintEligible } from "./verification";

export const DECLARATION_VERSION = "krypt-creator-declaration-v1";
export const DECLARATION_TEXT = "Tôi xác nhận mình là tác giả hoặc có quyền sử dụng hợp pháp đối với tác phẩm này. Tôi chịu trách nhiệm về thông tin và quyền sở hữu trí tuệ liên quan đến tác phẩm được phát hành.";

export async function declarationPayload(artworkId: string, userId: string) {
  const artwork = await prisma.artwork.findFirst({ where: { id: artworkId, artistId: userId }, include: { artist: true, verifications: { take: 1, orderBy: { createdAt: "desc" } } } });
  let verification = artwork?.verifications[0];
  if (!artwork || !verification || !artwork.artist.walletAddress || !isMintEligible(verification)) throw new Error("Tác phẩm chưa đủ điều kiện ký cam kết.");
  if (verification.declarationWalletAddress?.toLowerCase() !== artwork.artist.walletAddress.toLowerCase()) throw new Error("Ví liên kết đã thay đổi sau khi chuẩn bị tác phẩm.");
  if (!verification.declarationNonce || !verification.declarationDeadline || verification.declarationDeadline <= new Date()) {
    verification = await prisma.artworkVerification.update({ where: { id: verification.id }, data: { declarationNonce: ethers.hexlify(ethers.randomBytes(32)), declarationDeadline: new Date(Date.now() + 24 * 60 * 60 * 1000), declarationSignature: null, declarationSignedAt: null } });
  }
  const chainId = Number((await provider.getNetwork()).chainId);
  if (chainId !== Number(process.env.CHAIN_ID)) throw new Error("Backend đang kết nối sai mạng blockchain.");
  const domain = { name: "KRYPT Creator Declaration", version: "1", chainId, verifyingContract: String(getArtNFTContract().target) };
  const types = { CreatorDeclaration: [
    { name: "creator", type: "address" }, { name: "artworkId", type: "bytes32" },
    { name: "artworkSha256", type: "bytes32" }, { name: "declarationHash", type: "bytes32" },
    { name: "nonce", type: "bytes32" }, { name: "deadline", type: "uint256" },
  ] };
  const declarationDeadline = verification.declarationDeadline;
  if (!declarationDeadline) throw new Error("Thiếu thời hạn cam kết tác phẩm.");
  const value = { creator: artwork.artist.walletAddress, artworkId: ethers.id(artwork.id), artworkSha256: `0x${verification.sha256}`, declarationHash: ethers.id(`${DECLARATION_VERSION}:${DECLARATION_TEXT}`), nonce: verification.declarationNonce, deadline: Math.floor(declarationDeadline.getTime() / 1000) };
  return { artwork, verification, domain, types, value, text: DECLARATION_TEXT, version: DECLARATION_VERSION };
}

export async function authorizeMint(artworkId: string, userId: string) {
  const data = await declarationPayload(artworkId, userId);
  const { artwork, verification } = data;
  if (!verification.declarationSignature || !verification.declarationSignedAt || verification.declarationWalletAddress?.toLowerCase() !== artwork.artist.walletAddress?.toLowerCase()) throw new Error("Ví sáng tạo chưa ký cam kết tác phẩm.");
  if (ethers.verifyTypedData(data.domain, data.types, data.value, verification.declarationSignature).toLowerCase() !== artwork.artist.walletAddress?.toLowerCase()) throw new Error("Chữ ký cam kết không còn khớp mạng hoặc hợp đồng hiện tại.");
  if (artwork.tokenId || artwork.mintTxHash) throw new Error("Tác phẩm đã được mint.");
  const key = process.env.MINT_AUTH_SIGNER_PRIVATE_KEY;
  if (!key) throw new Error("Chưa cấu hình signer cấp quyền mint.");
  const contract = getArtNFTContract();
  if (await provider.getCode(String(contract.target)) === "0x") throw new Error("Hợp đồng NFT chưa được triển khai trên mạng hiện tại.");
  const authorizedContract = new ethers.Contract(String(contract.target), ["function mintSigner() view returns (address)"], provider);
  const contractSigner = await authorizedContract.mintSigner().catch(() => null);
  const signer = new ethers.Wallet(key);
  if (!contractSigner || contractSigner.toLowerCase() !== signer.address.toLowerCase()) throw new Error("Hợp đồng hiện tại chưa hỗ trợ Mint Authorization hoặc signer không khớp.");
  if (!artwork.mintAuthNonce || !artwork.mintAuthDeadline || artwork.mintAuthDeadline <= new Date()) {
    await prisma.artwork.updateMany({ where: { id: artwork.id, mintAuthNonce: artwork.mintAuthNonce }, data: { mintAuthNonce: BigInt(ethers.hexlify(ethers.randomBytes(32))).toString(), mintAuthDeadline: new Date(Date.now() + 15 * 60 * 1000) } });
  }
  const authorization = await prisma.artwork.findUniqueOrThrow({ where: { id: artwork.id }, select: { mintAuthNonce: true, mintAuthDeadline: true, tokenId: true, mintTxHash: true } });
  if (authorization.tokenId || authorization.mintTxHash || !authorization.mintAuthNonce || !authorization.mintAuthDeadline || authorization.mintAuthDeadline <= new Date()) throw new Error("Quyền mint không còn hiệu lực.");
  const nonce = BigInt(authorization.mintAuthNonce);
  const deadline = Math.floor(authorization.mintAuthDeadline.getTime() / 1000);
  const domain = { name: "KRYPT ArtNFT", version: "1", chainId: Number((await provider.getNetwork()).chainId), verifyingContract: String(contract.target) };
  const types = { MintAuthorization: [
    { name: "recipient", type: "address" }, { name: "artworkId", type: "bytes32" },
    { name: "metadataHash", type: "bytes32" }, { name: "artworkSha256", type: "bytes32" },
    { name: "nonce", type: "uint256" }, { name: "deadline", type: "uint256" },
  ] };
  const metadataURI = artwork.metadataIpfsCid || "";
  if (!metadataURI) throw new Error("Metadata URI chưa sẵn sàng.");
  const value = { recipient: artwork.artist.walletAddress!, artworkId: ethers.id(artwork.id), metadataHash: ethers.id(metadataURI), artworkSha256: `0x${verification.sha256}`, nonce, deadline };
  const signature = await signer.signTypedData(domain, types, value);
  return { recipient: value.recipient, artworkId: value.artworkId, metadataURI, artworkSha256: value.artworkSha256, nonce: nonce.toString(), deadline, signature, chainId: domain.chainId, contractAddress: domain.verifyingContract };
}
