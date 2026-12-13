import { Response } from "express";
import { AuthenticatedRequest } from "../../common/middlewares/auth.middleware";
import { processArtworkImage } from "../../common/utils/imageProcessor";
import { uploadFileToIPFS, uploadJSONToIPFS } from "../../config/pinata";
import { prisma } from "../../config/prisma";
import { ArtworkStatus } from "@prisma/client";
import { ethers } from "ethers";
import fs from "fs";
import crypto from "crypto";
import { getArtNFTContract, getArtMarketplaceContract, provider } from "../../config/blockchain";
import { verifiedReceipt, parsedEvents, reconcileArtwork } from "./chainSync";
import { readArtworkAttributes } from "./metadataReader";
import { ArtNFTConfig } from "../../config/blockchain";
import { fingerprint, ALGORITHM_VERSION, isPotentialMatch, isMintEligible } from "./verification";
import { VerificationStatus } from "@prisma/client";
import { authorizeMint, declarationPayload, DECLARATION_TEXT as CREATOR_DECLARATION_TEXT, DECLARATION_VERSION } from "./mintAuthorization";

export class ArtworksController {
  static async mintContext(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { domain, types, value, text, version, verification } = await declarationPayload(req.params.id, req.user!.userId);
      res.json({ declaration: { domain, types, value, text, version, signed: Boolean(verification.declarationSignature) } });
    } catch (error: any) { res.status(403).json({ error: error.message }); }
  }

  static async signDeclaration(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const signature = req.body?.signature;
      if (typeof signature !== "string" || !/^0x[0-9a-f]{130}$/i.test(signature)) throw new Error("Chữ ký ví không hợp lệ.");
      const { artwork, verification, domain, types, value } = await declarationPayload(req.params.id, req.user!.userId);
      const recovered = ethers.verifyTypedData(domain, types, value, signature).toLowerCase();
      if (recovered !== artwork.artist.walletAddress?.toLowerCase()) throw new Error("Ví ký cam kết không khớp ví đã liên kết.");
      if (verification.declarationSignature && verification.declarationSignature !== signature) throw new Error("Tác phẩm đã có cam kết bằng chữ ký khác.");
      await prisma.artworkVerification.update({ where: { id: verification.id }, data: { declarationSignature: signature, declarationSignedAt: new Date(), declarationWalletAddress: recovered } });
      res.json({ success: true });
    } catch (error: any) { res.status(403).json({ error: error.message }); }
  }

  static async mintAuthorization(req: AuthenticatedRequest, res: Response): Promise<void> {
    try { res.json({ authorization: await authorizeMint(req.params.id, req.user!.userId) }); }
    catch (error: any) { res.status(403).json({ error: error.message }); }
  }

  static async categories(_req: any, res: Response): Promise<void> {
    const categories = await prisma.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
    res.json({ categories });
  }
  static async mine(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const artworks = await prisma.artwork.findMany({ where: { OR: [{ ownerId: req.user!.userId }, { artistId: req.user!.userId }] }, orderBy: { createdAt: "desc" }, include: { owner: { select: { id: true, walletAddress: true, username: true } }, artist: { select: { id: true, walletAddress: true, username: true } }, verifications: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, verificationStatus: true, verificationResult: true, contentModerationStatus: true, checkedAt: true } } } });
      res.json({ success: true, count: artworks.length, artworks });
    } catch { res.status(500).json({ error: "Không tải được NFT của bạn." }); }
  }
  static async deleteDraft(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = req.params.id;
      const userId = req.user!.userId;
      const paths = await prisma.$transaction(async tx => {
        const artwork = await tx.artwork.findFirst({ where: { id, artistId: userId }, select: { id: true, tokenId: true, mintTxHash: true, seedRunId: true, transactions: { select: { id: true }, take: 1 }, seedOperations: { select: { id: true }, take: 1 } } });
        if (!artwork) return null;
        if (artwork.tokenId !== null || artwork.mintTxHash || artwork.seedRunId || artwork.transactions.length || artwork.seedOperations.length) throw new Error("Tác phẩm đã phát hành hoặc có giao dịch nên không thể xóa.");
        const checks = await tx.artworkVerification.findMany({ where: { artworkId: id, userId }, select: { id: true, tempPath: true, evidence: { select: { storageKey: true } } } });
        await tx.artworkVerification.deleteMany({ where: { artworkId: id, userId } });
        const deleted = await tx.artwork.deleteMany({ where: { id, artistId: userId, tokenId: null, mintTxHash: null, seedRunId: null, transactions: { none: {} }, seedOperations: { none: {} } } });
        if (deleted.count !== 1) throw new Error("Tác phẩm đã thay đổi. Hãy tải lại trang.");
        return checks.flatMap(check => [check.tempPath, ...check.evidence.map(item => item.storageKey)].filter((value): value is string => Boolean(value)));
      });
      if (!paths) { res.status(404).json({ error: "Không tìm thấy bản nháp của bạn." }); return; }
      for (const file of paths) await fs.promises.unlink(file).catch(() => undefined);
      res.json({ success: true });
    } catch (error: any) { res.status(409).json({ error: error.message || "Không thể xóa bản nháp." }); }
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
      if (!req.user.walletAddress) { res.status(403).json({ error: "Hãy liên kết MetaMask trước khi tạo NFT." }); return; }

      const { title, description, price, verificationId, declaration, categoryId, collectionId } = req.body;
      const verification = typeof verificationId === "string" ? await prisma.artworkVerification.findFirst({ where: { id: verificationId, userId: req.user.userId } }) : null;
      if (!verification || !isMintEligible(verification) || declaration !== "true") { res.status(403).json({ error: "Tác phẩm cần vượt qua kiểm tra trùng lặp và nội dung hoặc được quản trị viên phê duyệt." }); return; }
      const fresh = await fingerprint(req.file.path);
      if (fresh.sha256 !== verification.sha256 || fresh.pHash !== verification.pHash || verification.algorithmVersion !== ALGORITHM_VERSION) { res.status(409).json({ error: "Ảnh đã thay đổi. Hãy kiểm tra lại tác phẩm." }); return; }
      if (verification.artworkId) {
        const existing = await prisma.artwork.findFirst({ where: { id: verification.artworkId, artistId: req.user.userId } });
        if (!existing || existing.tokenId) { res.status(409).json({ error: "Tác phẩm này đã được phát hành hoặc không còn khả dụng." }); return; }
        res.json({ success: true, artwork: existing, metadataUri: existing.metadataIpfsCid, resumed: true });
        return;
      }
      if (verification.verificationStatus === VerificationStatus.PASSED && verification.expiresAt < new Date()) { res.status(403).json({ error: "Hồ sơ xác minh đã hết hạn. Hãy kiểm tra lại ảnh." }); return; }
      if (verification.verificationStatus !== VerificationStatus.APPROVED) {
        const known = await prisma.artworkFingerprint.findMany({ where: { algorithmVersion: ALGORITHM_VERSION }, select: { sha256: true, pHash: true } });
        if (known.some(item => item.sha256 === fresh.sha256 || isPotentialMatch(item.pHash, fresh.pHash))) { res.status(409).json({ error: "Đã xuất hiện tác phẩm trùng hoặc tương đồng. Hãy kiểm tra lại và gửi yêu cầu xem xét." }); return; }
      }

      if (!title) {
        res.status(400).json({ error: "Tên tác phẩm là bắt buộc." });
        return;
      }

      const numericPrice = price ? String(price) : "0";
      if (typeof title !== "string" || title.trim().length > 120 || !title.trim() || !/^\d{1,18}(\.\d{1,18})?$/.test(numericPrice)) {
        res.status(400).json({ error: "Giá dự kiến không hợp lệ." });
        return;
      }
      const category = categoryId ? await prisma.category.findUnique({ where: { id: categoryId } }) : null;
      const collection = collectionId ? await prisma.collection.findFirst({ where: { id: collectionId, ownerId: req.user.userId } }) : null;
      if (categoryId && !category) { res.status(400).json({ error: "Danh mục không hợp lệ." }); return; }
      if (collectionId && !collection) { res.status(400).json({ error: "Bộ sưu tập không thuộc tài khoản." }); return; }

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

      // 3. Tạo metadata JSON chuẩn ERC-721 từ đúng ảnh đã xác minh.
      const artworkId = crypto.randomUUID();
      const publicSite = process.env.PUBLIC_SITE_URL?.replace(/\/$/, "");
      const metadata = {
        name: title,
        description: description || "",
        image: originalIpfsCid,
        ...(publicSite ? { external_url: `${publicSite}/artworks/${artworkId}` } : {}),
        creator_wallet_address: req.user.walletAddress,
        artwork_sha256: fresh.sha256,
        platform: "KRYPT",
        metadata_schema_version: "krypt-erc721-v2",
        ...(category ? { category: category.name } : {}),
        attributes: [
          {
            trait_type: "Artist",
            value: req.user.walletAddress,
          },
          ...(category ? [{ trait_type: "Category", value: category.name }] : []),
          ...(collection ? [{ trait_type: "Collection", value: collection.name }] : []),
        ],
      };

      // 4. Tải metadata JSON lên IPFS
      const metadataIpfsCid = await uploadJSONToIPFS(metadata, title);
      const metadataUri = metadataIpfsCid;

      // 5. Lưu bản ghi vào PostgreSQL
      phase = "database";
      const artwork = await prisma.$transaction(async tx => {
        const claimed = await tx.artworkVerification.updateMany({ where: { id: verification.id, artworkId: null, ...(verification.verificationStatus === VerificationStatus.PASSED ? { expiresAt: { gt: new Date() } } : {}) }, data: { expiresAt: new Date(), declarationVersion: DECLARATION_VERSION, declarationText: CREATOR_DECLARATION_TEXT, declaredAt: new Date(), declarationWalletAddress: req.user!.walletAddress, declarationNonce: ethers.hexlify(ethers.randomBytes(32)), declarationDeadline: new Date(Date.now() + 24 * 60 * 60 * 1000) } });
        if (claimed.count !== 1) throw new Error("Hồ sơ xác minh đã được sử dụng.");
        if (verification.verificationStatus !== VerificationStatus.APPROVED) {
          const known = await tx.artworkFingerprint.findMany({ where: { algorithmVersion: ALGORITHM_VERSION }, select: { sha256: true, pHash: true } });
          if (known.some(item => item.sha256 === fresh.sha256 || isPotentialMatch(item.pHash, fresh.pHash))) throw new Error("Tác phẩm trùng hoặc tương đồng đã được phát hành trong khi bạn chuẩn bị mint.");
        }
        const created = await tx.artwork.create({ data: {
          id: artworkId,
          title,
          description: description || "",
          price: numericPrice,
          thumbnailUrl: processed.thumbnailUrl,
          originalIpfsCid,
          metadataIpfsCid,
          metadataSchemaVersion: "krypt-erc721-v2",
          mintStatus: "PREPARED",
          status: ArtworkStatus.PENDING,
          artistId: req.user!.userId,
          ownerId: req.user!.userId,
          categoryId: categoryId || null,
          collectionId: collectionId || null,
        }, include: {
          artist: {
            select: { id: true, walletAddress: true, username: true, avatarUrl: true },
          },
        } });
        await tx.artworkFingerprint.create({ data: { artworkId: created.id, sha256: fresh.sha256, pHash: fresh.pHash, algorithmVersion: ALGORITHM_VERSION } });
        await tx.artworkVerification.update({ where: { id: verification.id }, data: { artworkId: created.id, tempPath: null } });
        return created;
      }, { isolationLevel: "Serializable" });
      if (verification.tempPath) fs.promises.unlink(verification.tempPath).catch(() => undefined);

      console.log(`[Upload] Artwork created successfully with DB ID: ${artwork.id}, Metadata URI: ${metadataUri}`);

      res.status(201).json({
        success: true,
        message: "Tải ảnh và chuẩn bị metadata IPFS thành công!",
        artwork,
        metadataUri,
        metadataIpfsCid,
        originalIpfsCid,
        thumbnailUrl: processed.thumbnailUrl,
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
      const verification = await prisma.artworkVerification.findUnique({ where: { artworkId: artwork.id } });
      if (verification && (verification.moderationSha256 ? !isMintEligible(verification) : verification.verificationStatus !== VerificationStatus.PASSED && verification.verificationStatus !== VerificationStatus.APPROVED) || verification && !verification.declaredAt || artwork.metadataSchemaVersion === "krypt-erc721-v2" && (!verification?.declarationSignature || verification.declarationWalletAddress?.toLowerCase() !== req.user.walletAddress)) { res.status(403).json({ error: "Tác phẩm chưa được phép mint." }); return; }
      const nft = getArtNFTContract();
      const receipt = await verifiedReceipt(req.body.txHash, String(nft.target));
      if (artwork.mintTxHash && artwork.mintTxHash.toLowerCase() !== receipt.hash.toLowerCase()) throw new Error("Tác phẩm đã được mint bằng giao dịch khác.");
      if (receipt.from.toLowerCase() !== req.user.walletAddress) throw new Error("Giao dịch không thuộc ví đang đăng nhập.");
      const mint = parsedEvents(receipt, nft).find(event => event.name === "ArtworkMinted" && event.args.artist.toLowerCase() === req.user!.walletAddress && event.args.tokenURI === artwork.metadataIpfsCid);
      if (!mint) throw new Error("Không tìm thấy sự kiện mint khớp tác phẩm.");
      const tokenId = Number(mint.args.tokenId);
      if (!Number.isSafeInteger(tokenId) || (artwork.tokenId && artwork.tokenId !== tokenId)) throw new Error("Token không khớp.");
      if (await nft.tokenURI(tokenId) !== artwork.metadataIpfsCid) throw new Error("Metadata không khớp.");
      if (artwork.mintTxHash && artwork.tokenId === tokenId) { res.json({ success: true, artwork: await reconcileArtwork(id) }); return; }
      if (process.env.STORAGE_MODE === "local" && Number(process.env.CHAIN_ID) === 31337) {
        const previous = await prisma.artwork.findUnique({ where: { tokenId } });
        if (previous && previous.id !== id) {
          // A reset local chain can reuse token numbers. Keep the old artwork and
          // history, but detach its obsolete chain identity only after URI verification.
          if (previous.metadataIpfsCid === artwork.metadataIpfsCid) throw new Error("Token đã được liên kết với tác phẩm khác.");
          await prisma.artwork.update({ where: { id: previous.id }, data: { tokenId: null, status: ArtworkStatus.PENDING } });
        }
      }
      const block = await provider.getBlock(receipt.blockNumber);
      const network = await provider.getNetwork();
      await prisma.artwork.update({ where: { id }, data: { tokenId, mintStatus: "CONFIRMED", mintTxHash: receipt.hash, mintedAt: block ? new Date(Number(block.timestamp) * 1000) : null, mintChainId: Number(network.chainId), mintContractAddress: String(nft.target), lastSyncedAt: new Date(), ...(artwork.tokenId ? {} : { status: ArtworkStatus.DRAFT }) } });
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

      const whereClause: any = { tokenId: { not: null } };
      if (status) {
        if (typeof status !== "string" || !Object.values(ArtworkStatus).includes(status as ArtworkStatus)) { res.status(400).json({ error: "Trạng thái không hợp lệ." }); return; }
        whereClause.status = status as ArtworkStatus;
      }
      const minted = await prisma.artwork.findMany({ where: { tokenId: { not: null } }, select: { id: true, tokenId: true, metadataIpfsCid: true } });
      const currentIds: string[] = [];
      const localChain = process.env.STORAGE_MODE === "local" && Number(process.env.CHAIN_ID) === 31337;
      const nft = getArtNFTContract();
      const contractMissing = localChain && await provider.getCode(String(nft.target)) === "0x";
      for (const item of minted) {
        if (contractMissing) continue;
        if (localChain) {
          // Hardhat resets independently of PostgreSQL. Preserve old rows, but do not
          // display/reconcile a token missing from this chain or reused for another URI.
          try {
            if (await nft.tokenURI(item.tokenId) !== item.metadataIpfsCid) continue;
          } catch (error: any) {
            if (ethers.isError(error, "CALL_EXCEPTION") && error.data && nft.interface.parseError(error.data)?.name === "ERC721NonexistentToken") continue;
            if (error?.code === "BAD_DATA" && error?.value === "0x") continue;
            throw error;
          }
        }
        await reconcileArtwork(item.id);
        currentIds.push(item.id);
      }
      whereClause.id = { in: currentIds };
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
      const existingToken = await prisma.artwork.findUnique({ where: { id }, select: { tokenId: true } });
      if (existingToken?.tokenId) await reconcileArtwork(id).catch(() => undefined);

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
          fingerprint: { select: { sha256: true } },
          seedOperations: { where: { kind: { in: ["MINT", "LIST", "BUY", "TRANSFER", "PRICE_UPDATE", "CANCEL"] } }, orderBy: { createdAt: "desc" }, select: { kind: true, txHash: true, blockNumber: true, price: true, fromAddress: true, toAddress: true, createdAt: true } },
          transactions: {
            orderBy: { createdAt: "desc" },
            include: {
              seller: { select: { walletAddress: true, username: true } },
              buyer: { select: { walletAddress: true, username: true } },
            },
          },
          verifications: { select: { verificationStatus: true, verificationResult: true, contentModerationStatus: true, moderationSha256: true, checkedAt: true }, take: 1, orderBy: { createdAt: "desc" } },
        },
      });

      if (!artwork || !artwork.tokenId) {
        res.status(404).json({ error: "Không tìm thấy tác phẩm." });
        return;
      }
      if (process.env.STORAGE_MODE === "local" && Number(process.env.CHAIN_ID) === 31337) {
        try {
          const contract = getArtNFTContract();
          if (await provider.getCode(String(contract.target)) === "0x" || await contract.tokenURI(artwork.tokenId) !== artwork.metadataIpfsCid) {
            res.status(404).json({ error: "NFT không tồn tại trên mạng hiện tại." }); return;
          }
        } catch { res.status(404).json({ error: "NFT không tồn tại trên mạng hiện tại." }); return; }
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
        blockchain: { chainId: artwork.mintChainId || artwork.seedRun?.chainId || Number(process.env.CHAIN_ID || ArtNFTConfig.chainId || 31337), contractAddress: artwork.mintContractAddress || artwork.seedRun?.nftAddress || process.env.NFT_CONTRACT_ADDRESS || ArtNFTConfig.address,
          mintTxHash: artwork.mintTxHash || artwork.seedOperations.find(item => item.kind === "MINT")?.txHash || transferHistory.find(item => item.kind === "MINT")?.txHash || null },
        provenance: { creatorWallet: artwork.artist.walletAddress, currentOwnerWallet: artwork.owner.walletAddress, mintedAt: artwork.mintedAt || history.find(item => item.kind === "MINT")?.createdAt || null, sha256: artwork.fingerprint?.sha256 || null,
          verification: artwork.verifications[0]?.moderationSha256 && artwork.verifications[0].moderationSha256 === artwork.fingerprint?.sha256 ? { status: artwork.verifications[0].verificationStatus, moderationStatus: artwork.verifications[0].contentModerationStatus } : null,
          imageUri: artwork.originalIpfsCid, metadataUri: artwork.metadataIpfsCid },
      } });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
}

