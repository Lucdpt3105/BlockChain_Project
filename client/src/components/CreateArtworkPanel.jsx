import React from "react";
import { FiArrowUpRight, FiX } from "react-icons/fi";
import { useImagePreview } from "../hooks";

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

  const handleSubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const success = await onMint(new FormData(form));
    if (success) {
      form.reset();
      clearPreview();
      onSuccess();
    }
  };

  return (
    <section className="create-panel" aria-labelledby="create-title">
      <div className="row">
        <div>
          <span className="section-index">Tạo tác phẩm</span>
          <h2 id="create-title">NFT mới</h2>
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label="Đóng tạo NFT"
          disabled={isLoading}
          onClick={() => {
            clearPreview();
            onClose();
          }}
        >
          <FiX />
        </button>
      </div>

      <form onSubmit={handleSubmit}>
        <label htmlFor="art-image">Ảnh tác phẩm</label>
        <input
          id="art-image"
          name="image"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          required
          disabled={isLoading}
          onChange={handleFileChange}
        />
        {previewUrl && (
          <img className="upload-preview" src={previewUrl} alt="Ảnh đã chọn" />
        )}

        <label htmlFor="art-title">Tên tác phẩm</label>
        <input
          id="art-title"
          name="title"
          type="text"
          required
          maxLength={120}
          disabled={isLoading}
          placeholder="Tên tác phẩm của bạn"
        />

        <label htmlFor="art-description">Mô tả · tùy chọn</label>
        <input
          id="art-description"
          name="description"
          type="text"
          maxLength={1000}
          disabled={isLoading}
          placeholder="Câu chuyện hoặc thông tin về tác phẩm"
        />

        <label htmlFor="art-price">Giá dự kiến · ETH</label>
        <div className="mint-fields">
          <input
            id="art-price"
            name="price"
            required
            type="number"
            min="0.000001"
            step="any"
            defaultValue="0.1"
            disabled={isLoading}
          />
          <button
            type="submit"
            disabled={!canTransact || isLoading}
            className="button primary"
          >
            {isLoading ? "Đang xử lý…" : "Tạo NFT"}
            <FiArrowUpRight />
          </button>
        </div>

        <p className="form-hint">Tạo NFT trước, đăng bán sau. Chỉ dùng ETH thử nghiệm.</p>
        {!currentAccount && (
          <button type="button" onClick={onConnect} className="text-link">
            Kết nối ví để tiếp tục <FiArrowUpRight />
          </button>
        )}
      </form>
    </section>
  );
};
