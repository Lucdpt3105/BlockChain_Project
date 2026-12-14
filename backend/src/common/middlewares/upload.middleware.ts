import multer from "multer";
import path from "path";
import fs from "fs";

// Đảm bảo thư mục uploads/temp tồn tại
const tempUploadDir = path.resolve(process.cwd(), "private-uploads", "temp");
if (!fs.existsSync(tempUploadDir)) {
  fs.mkdirSync(tempUploadDir, { recursive: true });
}

// Cấu hình storage lưu tạm file
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, tempUploadDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname);
    cb(null, `artwork-${uniqueSuffix}${ext}`);
  },
});

// Giới hạn định dạng file ảnh tranh nghệ thuật (jpg, png, webp, gif)
const fileFilter = (
  _req: any,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const allowedMimeTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
  ];

  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Chỉ chấp nhận file ảnh có định dạng JPG, PNG, WEBP hoặc GIF!"));
  }
};

// Giới hạn dung lượng tối đa 25MB cho ảnh nghệ thuật chất lượng cao
export const uploadArtworkImage = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 25 * 1024 * 1024, // 25MB
  },
});

