"use client";

import { FiArrowUpRight, FiX } from "react-icons/fi";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArtworkFormSchema } from "../schemas/artwork";
import { useImagePreview } from "../hooks";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_IMAGE_SIZE = 25 * 1024 * 1024;

export const CreateArtworkPanel = ({
  canTransact,
  currentAccount,
  isLoading,
  onClose,
  onConnect,
  onMint,
  onSuccess,
}) => {
  const { previewUrl, handleFileChange, clearPreview } = useImagePreview();
  const { register, handleSubmit, reset, setError, clearErrors, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(ArtworkFormSchema),
    defaultValues: { image: undefined, title: "", description: "", price: "0.1" },
    mode: "onBlur",
  });

  const submit = async (values) => {
    const file = values.image?.[0];
    if (!file) {
      setError("image", { type: "validate", message: "Chọn ảnh tác phẩm trước khi tiếp tục." });
      return;
    }
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setError("image", { type: "validate", message: "Chỉ nhận ảnh JPG, PNG, WEBP hoặc GIF." });
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setError("image", { type: "validate", message: "Ảnh có dung lượng tối đa 25 MB." });
      return;
    }

    const formData = new FormData();
    formData.append("image", file);
    formData.append("title", values.title.trim());
    formData.append("description", values.description.trim());
    formData.append("price", values.price.trim());
    const success = await onMint(formData);
    if (success) {
      reset();
      clearPreview();
      onSuccess();
    }
  };

  const imageInput = register("image", { onChange: (event) => { clearErrors("image"); handleFileChange(event); } });

  return (
    <section className="create-panel" aria-labelledby="create-title">
      <div className="row">
        <div><span className="section-index">TẠO TÁC PHẨM</span><h2 id="create-title">NFT mới</h2></div>
        <button type="button" className="icon-button" aria-label="Đóng tạo NFT" disabled={isLoading} onClick={() => { clearPreview(); onClose(); }}><FiX /></button>
      </div>

      <form onSubmit={handleSubmit(submit)} noValidate>
        <label htmlFor="art-image">Ảnh tác phẩm</label>
        <input id="art-image" type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={isLoading} {...imageInput} />
        {errors.image && <p className="field-error" role="alert">{errors.image.message}</p>}
        {previewUrl && <img className="upload-preview" src={previewUrl} alt="Xem trước tác phẩm đã chọn" />}

        <label htmlFor="art-title">Tên tác phẩm</label>
        <input id="art-title" type="text" maxLength={120} disabled={isLoading} placeholder="Tên tác phẩm của bạn" {...register("title")} />
        {errors.title && <p className="field-error" role="alert">{errors.title.message}</p>}

        <label htmlFor="art-description">Mô tả · tùy chọn</label>
        <textarea id="art-description" rows={3} maxLength={1000} disabled={isLoading} placeholder="Câu chuyện hoặc thông tin về tác phẩm" {...register("description")} />
        {errors.description && <p className="field-error" role="alert">{errors.description.message}</p>}

        <label htmlFor="art-price">Giá dự kiến · ETH</label>
        <div className="mint-fields">
          <input id="art-price" type="text" inputMode="decimal" disabled={isLoading} {...register("price")} />
          <button type="submit" disabled={!canTransact || isLoading || isSubmitting} className="button primary">
            {isLoading || isSubmitting ? "Đang xử lý…" : "Tạo NFT"}<FiArrowUpRight />
          </button>
        </div>
        {errors.price && <p className="field-error" role="alert">{errors.price.message}</p>}
        <p className="form-hint">Tạo NFT trước, đăng bán sau. Chỉ dùng ETH thử nghiệm.</p>
        {!currentAccount && <button type="button" onClick={onConnect} className="text-link">Kết nối ví để tiếp tục <FiArrowUpRight /></button>}
      </form>
    </section>
  );
};
