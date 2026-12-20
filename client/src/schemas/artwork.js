import { z } from "zod";

export const ArtworkFormSchema = z.object({
  image: z.any(),
  title: z.string().trim().min(3, "Tên tác phẩm cần ít nhất 3 ký tự.").max(120, "Tên tác phẩm tối đa 120 ký tự."),
  description: z.string().trim().max(1000, "Mô tả tối đa 1.000 ký tự."),
  mode: z.enum(["exhibit", "mint"]),
  collectionId: z.string().optional(),
  price: z.string().trim(),
}).superRefine((values, context) => {
  if (values.mode === "mint" && !/^(?=.*[1-9])\d+(\.\d{1,18})?$/.test(values.price)) {
    context.addIssue({ code: "custom", path: ["price"], message: "Nhập giá ETH lớn hơn 0, tối đa 18 chữ số thập phân." });
  }
});

export const ProfileFormSchema = z.object({
  username: z.string().trim().min(3, "Tên hiển thị cần ít nhất 3 ký tự.").max(40, "Tên hiển thị tối đa 40 ký tự.").regex(/^[\p{L}\p{N}_ .-]+$/u, "Tên chỉ được dùng chữ, số, dấu cách, dấu chấm, gạch ngang hoặc gạch dưới."),
  bio: z.string().trim().max(250, "Giới thiệu tối đa 250 ký tự."),
  avatarUrl: z.union([z.literal(""), z.string().url("Nhập URL ảnh hợp lệ.").max(500, "URL ảnh quá dài.")]),
});
