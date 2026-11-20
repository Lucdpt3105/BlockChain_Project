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

  // Tạo watermark SVG overlay
  const watermarkSvg = Buffer.from(`
    <svg width="400" height="80">
      <style>
        .title { fill: rgba(255, 255, 255, 0.45); font-size: 22px; font-family: sans-serif; font-weight: bold; }
      </style>
      <text x="50%" y="50%" text-anchor="middle" class="title">ART MARKETPLACE • PREVIEW</text>
    </svg>
  `);

  // Xử lý nén và resize
  const image = sharp(inputFilePath);
  const metadata = await image.metadata();

  const pipeline = image
    .resize({
      width: 800,
      withoutEnlargement: true,
      fit: "inside",
    })
    .composite([
      {
        input: watermarkSvg,
        gravity: "southeast",
      },
    ])
    .webp({ quality: 80 });

  const info = await pipeline.toFile(outputPath);

  return {
    thumbnailPath: outputPath,
    thumbnailUrl: `/uploads/thumbnails/${outputFilename}`,
    width: info.width,
    height: info.height,
    format: info.format,
  };
}

