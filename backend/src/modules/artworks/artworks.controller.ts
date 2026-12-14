import { Response } from "express";
import { AuthenticatedRequest } from "../../common/middlewares/auth.middleware";
import { processArtworkImage } from "../../common/utils/imageProcessor";
import { uploadFileToIPFS, uploadJSONToIPFS } from "../../config/pinata";
import { prisma } from "../../config/prisma";
import { ArtworkStatus } from "@prisma/client";
import { ethers } from "ethers";
import fs from "fs";
import { getArtNFTContract, getArtMarketplaceContract, provider } from "../../config/blockchain";
import { verifiedReceipt, parsedEvents, reconcileArtwork } from "./chainSync";
import { readArtworkAttributes } from "./metadataReader";
import { ArtNFTConfig } from "../../config/blockchain";

export class ArtworksController {
  static async mine(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const artworks = await prisma.artwork.findMany({ where: { OR: [{ ownerId: req.user!.userId }, { artistId: req.user!.userId }] }, orderBy: { createdAt: "desc" }, include: { owner: { select: { id: true, walletAddress: true, username: true } }, artist: { select: { id: true, walletAddress: true, username: true } } } });
      res.json({ success: true, count: artworks.length, artworks });
    } catch { res.status(500).json({ error: "Không tải được NFT của bạn." }); }
  }
  /**
   * Pipeline Xử lý Fullstack Ảnh & Đẩy IPFS:
   * 1. Nhận file ảnh gốc từ Multer
   * 2. Sharp tạo thumbnail nhẹ (WebP) có watermark phục vụ trưng bày trang chủ
   * 3. Tải ảnh gốc chất lượng cao lên IPFS
   * 4. Tạo metadata JSON chuẩn ERC-721 và đẩy lên IPFS
   * 5. Lưu thông tin vào PostgreSQL và trả về metadataUri cho Client đúc NFT
   */
  static async uploadAndPrepareMint(
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> {
    let phase: "image" | "storage" | "database" = "image";
    try {
      if (!req.file) {
        res.status(400).json({ error: "Vui lòng chọn file tranh/ảnh để tải lên." });
        return;
      }

      if (!req.user) {
        res.status(401).json({ error: "Yêu cầu đăng nhập ví trước khi tạo tác phẩm." });
        return;
      }
      const exhibition = req.body.mode === "exhibit";
      if (req.body.mode && !["exhibit", "mint"].includes(req.body.mode)) { res.status(400).json({ error: "Chế độ đăng tác phẩm không hợp lệ." }); return; }
      if (!exhibition && !req.user.walletAddress) { res.status(403).json({ error: "Hãy liên kết MetaMask trước khi tạo NFT." }); return; }

      const { title, description, price } = req.body;

      if (description !== undefined && (typeof description !== "string" || description.length > 2000)) {
        res.status(400).json({ error: "Mô tả tối đa 2000 ký tự." }); return;
      }

      if (!title || (!exhibition && !price)) {
        res.status(400).json({ error: exhibition ? "Tiêu đề là bắt buộc." : "Tiêu đề và giá bán là bắt buộc." });
        return;
      }

      const numericPrice = exhibition ? "0" : String(price);
      if (typeof title !== "string" || title.trim().length > 120 || !title.trim() || (!exhibition && (!/^\d{1,18}(\.\d{1,18})?$/.test(numericPrice) || ethers.parseEther(numericPrice) <= 0n))) {
        res.status(400).json({ error: exhibition ? "Tiêu đề tác phẩm không hợp lệ." : "Giá bán phải là số dương lớn hơn 0 ETH." });
        return;
      }

      console.log(`[Upload] Processing artwork "${title}" by ${req.user.walletAddress}...`);

      // 1. Sharp xử lý ảnh thumbnail
      const processed = await processArtworkImage(
        req.file.path,
        req.file.filename
      );

      // 2. Tải ảnh gốc lên IPFS
      phase = "storage";
      const originalIpfsCid = await uploadFileToIPFS(
        req.file.path,
        req.file.originalname
      );
      const thumbnailUrl = await uploadFileToIPFS(
        processed.thumbnailPath,
        `thumbnail-${req.file.originalname}.webp`
      );

      // 3. Tạo metadata JSON chuẩn ERC-721
      const metadata = {
        name: title.trim(),
        description: description || "",
        image: originalIpfsCid,
        external_url: thumbnailUrl,
        attributes: [
          {
            trait_type: "Artist",
            value: req.user.walletAddress || req.user.userId,
          },
          {
            trait_type: "Original Filename",
            value: req.file.originalname,
          },
          {
            trait_type: "Created Timestamp",
            value: new Date().toISOString(),
          },
        ],
      };

      // 4. Tải metadata JSON lên IPFS
      const metadataIpfsCid = await uploadJSONToIPFS(metadata, title);
      const metadataUri = metadataIpfsCid;

      // 5. Lưu bản ghi vào PostgreSQL
      phase = "database";
      const artwork = await prisma.artwork.create({
        data: {
          title: title.trim(),
          description: description || "",
          price: numericPrice,
          thumbnailUrl,
          originalIpfsCid,
          metadataIpfsCid,
          status: exhibition ? ArtworkStatus.DRAFT : ArtworkStatus.PENDING,
          artistId: req.user.userId,
          ownerId: req.user.userId,
        },
        include: {
          artist: {
            select: { id: true, walletAddress: true, username: true, avatarUrl: true },
          },
        },
      });

      console.log(`[Upload] Artwork created successfully with DB ID: ${artwork.id}, Metadata URI: ${metadataUri}`);

      res.status(201).json({
        success: true,
        message: exhibition ? "Đã đăng tác phẩm trưng bày." : "Tải ảnh và chuẩn bị metadata IPFS thành công!",
        artwork,
        metadataUri,
        metadataIpfsCid,
        originalIpfsCid,
        thumbnailUrl,
      });
    } catch (error: any) {
      console.error(`[Upload] Failed during ${phase}:`, error);
      const messages = {
        image: "Không xử lý được ảnh. Hãy chọn ảnh JPG, PNG, WEBP hoặc GIF hợp lệ.",
        storage: "Không lưu được ảnh hoặc metadata. Hãy kiểm tra cấu hình lưu trữ rồi thử lại.",
        database: "Ảnh đã xử lý nhưng không lưu được tác phẩm vào cơ sở dữ liệu. Hãy thử lại.",
      };
      res.status(phase === "image" ? 422 : phase === "storage" ? 503 : 500).json({ error: messages[phase] });
    } finally {
      if (req.file) fs.promises.unlink(req.file.path).catch(() => undefined);
    }
  }

  static async prepareMint(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.walletAddress) { res.status(403).json({ error: "Hãy liên kết MetaMask trước khi tạo NFT." }); return; }
      const artwork = await prisma.artwork.findUnique({ where: { id: req.params.id } });
      if (!artwork || artwork.artistId !== req.user.userId || artwork.archivedAt) { res.status(404).json({ error: "Không tìm thấy tác phẩm của bạn." }); return; }
      if (artwork.tokenId !== null || artwork.status !== ArtworkStatus.DRAFT || !artwork.metadataIpfsCid) { res.status(409).json({ error: "Tác phẩm không ở trạng thái chờ tạo NFT." }); return; }
      res.json({ success: true, artwork, metadataUri: artwork.metadataIpfsCid });
    } catch { res.status(500).json({ error: "Không chuẩn bị được NFT." }); }
  }

  /**
   * Cập nhật tokenId sau khi ví người dùng đúc thành công trên blockchain
   */
  static async confirmMinted(
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> {
    try {
      if (!req.user?.walletAddress) { res.status(403).json({ error: "Hãy liên kết ví trước khi xác nhận NFT." }); return; }
      const { id } = req.params;
      const artwork = await prisma.artwork.findUnique({ where: { id } });
      if (!artwork || artwork.artistId !== req.user?.userId) { res.status(403).json({ error: "Không có quyền xác nhận tác phẩm." }); return; }
      const nft = getArtNFTContract();
      const receipt = await verifiedReceipt(req.body.txHash, String(nft.target));
      if (receipt.from.toLowerCase() !== req.user.walletAddress) throw new Error("Giao dịch không thuộc ví đang đăng nhập.");
      const mint = parsedEvents(receipt, nft).find(event => event.name === "ArtworkMinted" && event.args.artist.toLowerCase() === req.user!.walletAddress && event.args.tokenURI === artwork.metadataIpfsCid);
      if (!mint) throw new Error("Không tìm thấy sự kiện mint khớp tác phẩm.");
      const tokenId = Number(mint.args.tokenId);
      if (!Number.isSafeInteger(tokenId) || (artwork.tokenId && artwork.tokenId !== tokenId)) throw new Error("Token không khớp.");
      if (await nft.tokenURI(tokenId) !== artwork.metadataIpfsCid) throw new Error("Metadata không khớp.");
      if (process.env.STORAGE_MODE === "local" && Number(process.env.CHAIN_ID) === 31337) {
        const previous = await prisma.artwork.findUnique({ where: { tokenId } });
        if (previous && previous.id !== id) {
          // A reset local chain can reuse token numbers. Keep the old artwork and
          // history, but detach its obsolete chain identity only after URI verification.
          if (previous.metadataIpfsCid === artwork.metadataIpfsCid) throw new Error("Token đã được liên kết với tác phẩm khác.");
          await prisma.artwork.update({ where: { id: previous.id }, data: { tokenId: null, status: ArtworkStatus.PENDING } });
        }
      }
      await prisma.artwork.update({ where: { id }, data: { tokenId, ...(artwork.tokenId ? {} : { status: ArtworkStatus.DRAFT }) } });
      const updated = await reconcileArtwork(id);
      res.json({ success: true, artwork: updated });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  static async syncTransaction(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.walletAddress) { res.status(403).json({ error: "Hãy liên kết ví trước khi đồng bộ giao dịch." }); return; }
      const artwork = await prisma.artwork.findUnique({ where: { id: req.params.id } });
      if (!artwork?.tokenId) throw new Error("Tác phẩm chưa được mint.");
      const market = getArtMarketplaceContract();
      const nft = getArtNFTContract();
      const submitted = await provider.getTransactionReceipt(req.body.txHash);
      const isTransfer = submitted?.to?.toLowerCase() === String(nft.target).toLowerCase();
      const receipt = await verifiedReceipt(req.body.txHash, String(isTransfer ? nft.target : market.target));
      if (receipt.from.toLowerCase() !== req.user?.walletAddress) throw new Error("Giao dịch không thuộc ví đang đăng nhập.");
      const match = isTransfer
        ? parsedEvents(receipt, nft).some(event => event.name === "Transfer" && Number(event.args.tokenId) === artwork.tokenId && event.args.from.toLowerCase() === req.user!.walletAddress)
        : parsedEvents(receipt, market).some(event => ["ItemListed", "ItemSold", "ItemCanceled", "ListingPriceUpdated"].includes(event.name) && event.args.nftAddress.toLowerCase() === String(nft.target).toLowerCase() && Number(event.args.tokenId) === artwork.tokenId);
      if (!match) throw new Error("Giao dịch không khớp tác phẩm.");
      res.json({ success: true, artwork: await reconcileArtwork(artwork.id) });
    } catch (error: any) { res.status(400).json({ error: error.message }); }
  }

  /**
   * Lấy danh sách tác phẩm hiển thị ngoài trang Gallery/Chợ
   */
  static async getArtworks(req: any, res: Response): Promise<void> {
    try {
      const { status, artist } = req.query;

      const whereClause: any = { tokenId: { not: null }, archivedAt: null };
      if (status) {
        if (typeof status !== "string" || !Object.values(ArtworkStatus).includes(status as ArtworkStatus)) { res.status(400).json({ error: "Trạng thái không hợp lệ." }); return; }
        whereClause.status = status as ArtworkStatus;
      }
      const minted = await prisma.artwork.findMany({ where: { tokenId: { not: null }, archivedAt: null }, select: { id: true, tokenId: true, metadataIpfsCid: true } });
      const currentIds: string[] = [];
      const localChain = process.env.STORAGE_MODE === "local" && Number(process.env.CHAIN_ID) === 31337;
      const nft = getArtNFTContract();
      for (const item of minted) {
        if (localChain) {
          // Hardhat resets independently of PostgreSQL. Preserve old rows, but do not
          // display/reconcile a token missing from this chain or reused for another URI.
          try {
            if (await nft.tokenURI(item.tokenId) !== item.metadataIpfsCid) continue;
          } catch (error: any) {
            if (ethers.isError(error, "CALL_EXCEPTION") && error.data && nft.interface.parseError(error.data)?.name === "ERC721NonexistentToken") continue;
            throw error;
          }
        }
        await reconcileArtwork(item.id);
        currentIds.push(item.id);
      }
      whereClause.OR = [{ id: { in: currentIds } }, { tokenId: null, status: ArtworkStatus.DRAFT }];
      delete whereClause.tokenId;
      if (artist) {
        whereClause.artist = {
          walletAddress: (artist as string).toLowerCase(),
        };
      }

      const artworks = await prisma.artwork.findMany({
        where: whereClause,
        orderBy: { createdAt: "desc" },
        include: {
          artist: {
            select: { id: true, walletAddress: true, username: true, avatarUrl: true },
          },
          owner: {
            select: { id: true, walletAddress: true, username: true, avatarUrl: true },
          },
        },
      });

      res.status(200).json({ success: true, count: artworks.length, artworks });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * Chi tiết 1 tác phẩm
   */
  static async getArtworkById(req: any, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const artwork = await prisma.artwork.findUnique({
        where: { id },
        include: {
          artist: {
            select: { id: true, walletAddress: true, username: true, avatarUrl: true },
          },
          owner: {
            select: { id: true, walletAddress: true, username: true, avatarUrl: true },
          },
          collection: { select: { id: true, name: true } },
          category: { select: { id: true, name: true } },
          seedRun: { select: { chainId: true, nftAddress: true } },
          seedOperations: { where: { kind: { in: ["MINT", "LIST", "BUY", "TRANSFER", "PRICE_UPDATE", "CANCEL"] } }, orderBy: { createdAt: "desc" }, select: { kind: true, txHash: true, blockNumber: true, price: true, fromAddress: true, toAddress: true, createdAt: true } },
          transactions: {
            orderBy: { createdAt: "desc" },
            include: {
              seller: { select: { walletAddress: true, username: true } },
              buyer: { select: { walletAddress: true, username: true } },
            },
          },
        },
      });

      if (!artwork || artwork.archivedAt || (artwork.tokenId === null && artwork.status !== ArtworkStatus.DRAFT)) {
        res.status(404).json({ error: "Không tìm thấy tác phẩm." });
        return;
      }

      const attributes = await readArtworkAttributes(artwork.metadataIpfsCid);
      const operationHashes = new Set(artwork.seedOperations.map(item => item.txHash));
      const saleHashes = new Set(artwork.transactions.map(item => item.txHash));
      const transferHistory: { kind: string; txHash: string; blockNumber: number; price: null; fromAddress: string | null; toAddress: string; createdAt: Date }[] = [];
      const marketplaceHistory: { kind: string; txHash: string; blockNumber: number; price: string | null; fromAddress: string | null; toAddress: string | null; createdAt: Date }[] = [];
      if (artwork.tokenId) {
        try {
          const nft = getArtNFTContract();
          const market = getArtMarketplaceContract();
          const latest = await provider.getBlockNumber();
          const firstBlock = artwork.seedOperations.length ? Math.max(...artwork.seedOperations.map(item => item.blockNumber)) + 1 : Number(process.env.DEPLOYMENT_BLOCK || 0);
          for (let start = firstBlock; start <= latest; start += 2000) {
            const end = Math.min(start + 1999, latest);
            const logs = await nft.queryFilter(nft.filters.Transfer(null, null, artwork.tokenId), start, end);
            for (const log of logs) {
              if (!(log instanceof ethers.EventLog) || operationHashes.has(log.transactionHash) || saleHashes.has(log.transactionHash)) continue;
              const block = await provider.getBlock(log.blockNumber);
              transferHistory.push({ kind: log.args.from === ethers.ZeroAddress ? "MINT" : "TRANSFER", txHash: log.transactionHash, blockNumber: log.blockNumber,
                price: null, fromAddress: log.args.from === ethers.ZeroAddress ? null : log.args.from.toLowerCase(), toAddress: log.args.to.toLowerCase(), createdAt: new Date(Number(block?.timestamp || 0) * 1000) });
            }
            const marketLogs: ethers.Log[][] = await Promise.all([
              market.queryFilter(market.filters.ItemListed(null, nft.target, artwork.tokenId), start, end),
              market.queryFilter(market.filters.ItemCanceled(null, nft.target, artwork.tokenId), start, end),
              market.queryFilter(market.filters.ListingPriceUpdated(null, nft.target, artwork.tokenId), start, end),
              market.queryFilter(market.filters.ItemSold(null, null, nft.target), start, end),
            ]);
            for (const [index, entries] of marketLogs.entries()) for (const log of entries) {
              if (!(log instanceof ethers.EventLog) || Number(log.args.tokenId) !== artwork.tokenId || operationHashes.has(log.transactionHash) || saleHashes.has(log.transactionHash)) continue;
              const block = await provider.getBlock(log.blockNumber);
              marketplaceHistory.push({ kind: ["LIST", "CANCEL", "PRICE_UPDATE", "BUY"][index], txHash: log.transactionHash, blockNumber: log.blockNumber,
                price: log.args.price === undefined && log.args.newPrice === undefined ? null : ethers.formatEther(log.args.price ?? log.args.newPrice),
                fromAddress: log.args.seller?.toLowerCase() || null, toAddress: log.args.buyer?.toLowerCase() || null, createdAt: new Date(Number(block?.timestamp || 0) * 1000) });
            }
          }
        } catch { /* Existing database history remains available if RPC is offline. */ }
      }
      const history = [
        ...artwork.seedOperations.map(item => ({ kind: item.kind, txHash: item.txHash, blockNumber: item.blockNumber, price: item.price, fromAddress: item.fromAddress, toAddress: item.toAddress, createdAt: item.createdAt })),
        ...artwork.transactions.filter(item => !operationHashes.has(item.txHash)).map(item => ({ kind: "BUY", txHash: item.txHash, blockNumber: item.blockNumber, price: item.price, fromAddress: item.seller.walletAddress, toAddress: item.buyer.walletAddress, createdAt: item.createdAt })),
        ...transferHistory,
        ...marketplaceHistory,
      ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      res.status(200).json({ success: true, artwork: {
        ...artwork, attributes, history,
        blockchain: { chainId: artwork.seedRun?.chainId || Number(process.env.CHAIN_ID || ArtNFTConfig.chainId || 31337), contractAddress: artwork.seedRun?.nftAddress || process.env.NFT_CONTRACT_ADDRESS || ArtNFTConfig.address,
          mintTxHash: artwork.seedOperations.find(item => item.kind === "MINT")?.txHash || transferHistory.find(item => item.kind === "MINT")?.txHash || null },
      } });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
}

