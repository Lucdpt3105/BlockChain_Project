import app from "./app";
import { cleanExpiredUploads } from "./modules/artworks/verification";
import { startBlockchainListener } from "./listeners/blockchainListener";

const PORT = process.env.PORT || 4000;

// Khởi chạy Server
app.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(`🚀 [Backend API] Server running on http://localhost:${PORT}`);
  console.log(`🖼️ [Uploads] Serving processed images at http://localhost:${PORT}/uploads`);
  console.log(`=======================================================`);
  void startBlockchainListener();
  const cleanup = () => cleanExpiredUploads().catch(() => console.error("Verification cleanup failed"));
  void cleanup();
  setInterval(cleanup, 60 * 60 * 1000).unref();
});

export default app;
