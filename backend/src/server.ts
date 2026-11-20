import express, { Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import path from "path";

import authRoutes from "./modules/auth/auth.routes";
import artworksRoutes from "./modules/artworks/artworks.routes";
import usersRoutes from "./modules/users/users.routes";
import { startBlockchainListener } from "./listeners/blockchainListener";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

// Cấu hình Middlewares bảo mật & CORS
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Phục vụ ảnh tĩnh (thumbnails nén và local IPFS simulator)
app.use("/uploads", express.static(path.resolve(process.cwd(), "uploads")));

// Đăng ký API Modules
app.use("/api/auth", authRoutes);
app.use("/api/artworks", artworksRoutes);
app.use("/api/users", usersRoutes);

// Health check endpoint
app.get("/health", (_req: Request, res: Response) => {
  res.status(200).json({
    status: "ok",
    service: "Art Marketplace Backend API",
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || "development",
  });
});

// Khởi chạy Server
app.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(`🚀 [Backend API] Server running on http://localhost:${PORT}`);
  console.log(`🖼️ [Uploads] Serving processed images at http://localhost:${PORT}/uploads`);
  console.log(`=======================================================`);

  // Khởi động tiến trình lắng nghe sự kiện Blockchain
  startBlockchainListener();
});

export default app;
