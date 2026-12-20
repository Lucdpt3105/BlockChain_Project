import { prisma } from "./config/prisma";
import { cleanExpiredUploads } from "./modules/artworks/verification";
import express, { Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import path from "path";

import authRoutes from "./modules/auth/auth.routes";
import artworksRoutes from "./modules/artworks/artworks.routes";
import usersRoutes from "./modules/users/users.routes";
import assistantRoutes from "./modules/assistant/assistant.routes";
import collectionsRoutes from "./modules/collections/collections.routes";
import adminRoutes from "./modules/admin/admin.routes";
import socialRoutes from "./modules/social/social.routes";
import { NextFunction } from "express";
import rateLimit from "express-rate-limit";
import { startBlockchainListener } from "./listeners/blockchainListener";

dotenv.config();

const app = express();
if (process.env.TRUST_PROXY_HOPS) app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS));
const PORT = process.env.PORT || 4000;

// Cấu hình Middlewares bảo mật & CORS
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  })
);
app.use(express.json({ limit: "32kb" }));
app.use("/api", rateLimit({ windowMs: 60000, limit: 120 }));
app.use(express.urlencoded({ extended: true }));

// Phục vụ ảnh tĩnh (thumbnails nén và local IPFS simulator)
app.use("/uploads", express.static(path.resolve(process.cwd(), "uploads")));

// Đăng ký API Modules
app.use("/api/auth", authRoutes);
app.use("/api/artworks", artworksRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/collections", collectionsRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/social", socialRoutes);
app.use("/api/assistant", assistantRoutes);

// Deployment readiness includes database connectivity.
app.get("/ready", async (_req: Request, res: Response) => {
  try { await prisma.$queryRaw`SELECT 1`; res.json({ status: "ok" }); }
  catch { res.status(503).json({ status: "unavailable" }); }
});

// Health check endpoint
app.get("/health", (_req: Request, res: Response) => {
  res.status(200).json({
    status: "ok",
    service: "Art Marketplace Backend API",
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || "development",
  });
});

app.use((_req: Request, res: Response) => { res.status(404).json({ error: "Không tìm thấy API." }); });
app.use((error: any, req: Request, res: Response, _next: NextFunction) => {
  const avatar = req.path === "/api/users/me/avatar" || req.path === "/api/collections/images";
  res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ error: error.code === "LIMIT_FILE_SIZE" ? avatar ? "Avatar tối đa 4 MB." : "Ảnh tối đa 25 MB." : "Yêu cầu không hợp lệ. Hãy kiểm tra tệp và thử lại." });
});

// Khởi chạy Server
app.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(`🚀 [Backend API] Server running on http://localhost:${PORT}`);
  console.log(`🖼️ [Uploads] Serving processed images at http://localhost:${PORT}/uploads`);
  console.log(`=======================================================`);
  startBlockchainListener();
  const cleanup = () => cleanExpiredUploads().catch(() => console.error("Verification cleanup failed"));
  void cleanup();
  setInterval(cleanup, 60 * 60 * 1000).unref();
});

export default app;
