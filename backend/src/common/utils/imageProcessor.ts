import sharp from "sharp";
import path from "path";
import fs from "fs";

export interface ProcessedImageResult {
  thumbnailPath: string;
  thumbnailUrl: string;
  width: number;
  height: number;
  format: string;
}

const thumbnailDir = path.resolve(process.cwd(), "uploads", "thumbnails");
if (!fs.existsSync(thumbnailDir)) {
  fs.mkdirSync(thumbnailDir, { recursive: true });
}

/**
 * Xử lý ảnh bằng thư viện Sharp:
 * - Nén ảnh sang chuẩn WebP gọn nhẹ cho web
 * - Resize kích thước tối đa 800px để tải siêu nhanh trên trang chủ
 * - Thêm watermark chìm bảo vệ bản quyền ảnh nghệ thuật
 */
export async function processArtworkImage(
  inputFilePath: string,
  baseFilename: string
): Promise<ProcessedImageResult> {
  const outputFilename = `thumb-${path.parse(baseFilename).name}.webp`;
  const outputPath = path.join(thumbnailDir, outputFilename);

  // Resize first so the watermark never exceeds a small source image.
  const resized = await sharp(inputFilePath)
    .rotate()
    .resize({ width: 800, withoutEnlargement: true, fit: "inside" })
    .toBuffer({ resolveWithObject: true });
  const watermarkWidth = Math.min(400, resized.info.width);
  const watermarkHeight = Math.min(80, resized.info.height);
  const fontSize = Math.max(6, Math.min(22, Math.floor(watermarkWidth / 10)));
  const watermarkSvg = Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${watermarkWidth}" height="${watermarkHeight}">
      <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle"
        fill="rgba(255, 255, 255, 0.55)" font-size="${fontSize}"
        font-family="sans-serif" font-weight="bold">KRYPT PREVIEW</text>
    </svg>
  `);
  const info = await sharp(resized.data)
    .composite([{ input: watermarkSvg, gravity: "southeast" }])
    .webp({ quality: 80 })
    .toFile(outputPath);

  return {
    thumbnailPath: outputPath,
    thumbnailUrl: `/uploads/thumbnails/${outputFilename}`,
    width: info.width,
    height: info.height,
    format: info.format,
  };
}

