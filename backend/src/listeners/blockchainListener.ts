import { ethers } from "ethers";
import { getArtMarketplaceContract } from "../config/blockchain";
import { prisma } from "../config/prisma";
import { ArtworkStatus } from "@prisma/client";

/**
 * Event Listener chạy ngầm lắng nghe các sự kiện từ Smart Contract ArtMarketplace
 * để tự động đồng bộ trạng thái vào cơ sở dữ liệu PostgreSQL.
 */
export function startBlockchainListener(): void {
  try {
    const marketplace = getArtMarketplaceContract();
    console.log("[Listener] Starting Blockchain Event Listener on ArtMarketplace contract...");

    // 1. Sự kiện niêm yết tranh (ItemListed)
    marketplace.on(
      "ItemListed",
      async (seller: string, nftAddress: string, tokenId: bigint, price: bigint, event: any) => {
        try {
          const numTokenId = Number(tokenId);
          const priceEth = ethers.formatEther(price);
          console.log(`[Event: ItemListed] Token #${numTokenId} listed by ${seller} for ${priceEth} ETH`);

          await prisma.artwork.updateMany({
            where: { tokenId: numTokenId },
            data: {
              status: ArtworkStatus.LISTED,
              price: parseFloat(priceEth),
            },
          });
        } catch (err) {
          console.error("[Listener] Error handling ItemListed event:", err);
        }
      }
    );

    // 2. Sự kiện mua tranh thành công (ItemSold)
    marketplace.on(
      "ItemSold",
      async (
        buyer: string,
        seller: string,
        nftAddress: string,
        tokenId: bigint,
        price: bigint,
        event: any
      ) => {
        try {
          const numTokenId = Number(tokenId);
          const priceEth = ethers.formatEther(price);
          const txHash = event.log?.transactionHash || `tx-${Date.now()}`;
          const blockNumber = event.log?.blockNumber || 0;

          console.log(`[Event: ItemSold] Token #${numTokenId} sold to ${buyer} for ${priceEth} ETH`);

          const normalizedBuyer = buyer.toLowerCase();
          const normalizedSeller = seller.toLowerCase();

          // Đảm bảo Buyer tồn tại trong DB
          let buyerUser = await prisma.user.findUnique({
            where: { walletAddress: normalizedBuyer },
          });
          if (!buyerUser) {
            buyerUser = await prisma.user.create({
              data: {
                walletAddress: normalizedBuyer,
                username: `Collector_${normalizedBuyer.slice(2, 8)}`,
              },
            });
          }

          // Lấy Seller
          const sellerUser = await prisma.user.findUnique({
            where: { walletAddress: normalizedSeller },
          });

          // Tìm artwork theo tokenId
          const artwork = await prisma.artwork.findFirst({
            where: { tokenId: numTokenId },
          });

          if (artwork) {
            // Cập nhật chủ sở hữu mới và chuyển trạng thái sang SOLD
            await prisma.artwork.update({
              where: { id: artwork.id },
              data: {
                ownerId: buyerUser.id,
                status: ArtworkStatus.SOLD,
              },
            });

            // Ghi lịch sử giao dịch
            if (sellerUser) {
              await prisma.transaction.upsert({
                where: { txHash },
                update: {},
                create: {
                  txHash,
                  blockNumber,
                  price: parseFloat(priceEth),
                  artworkId: artwork.id,
                  sellerId: sellerUser.id,
                  buyerId: buyerUser.id,
                },
              });
            }
          }
        } catch (err) {
          console.error("[Listener] Error handling ItemSold event:", err);
        }
      }
    );

    // 3. Sự kiện hủy niêm yết (ItemCanceled)
    marketplace.on(
      "ItemCanceled",
      async (seller: string, nftAddress: string, tokenId: bigint, event: any) => {
        try {
          const numTokenId = Number(tokenId);
          console.log(`[Event: ItemCanceled] Token #${numTokenId} canceled by ${seller}`);

          await prisma.artwork.updateMany({
            where: { tokenId: numTokenId },
            data: {
              status: ArtworkStatus.CANCELED,
            },
          });
        } catch (err) {
          console.error("[Listener] Error handling ItemCanceled event:", err);
        }
      }
    );

    console.log("[Listener] Blockchain Event Listener initialized successfully.");
  } catch (error: any) {
    console.warn(
      "[Listener] Could not start Blockchain Listener immediately (contract not deployed or RPC offline):",
      error.message
    );
  }
}

