"use client";

import { useRef, useState, useCallback, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { api } from "../utils/api";
import ArtworkVerificationFeedback from "./ArtworkVerificationFeedback";
import VerificationDrawer from "./VerificationDrawer";
import { FiArrowUpRight, FiX } from "react-icons/fi";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArtworkFormSchema } from "../schemas/artwork";
import { useImagePreview } from "../hooks";
import { networkName } from "../utils/network";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_IMAGE_SIZE = 25 * 1024 * 1024;

export const CreateArtworkPanel = ({
  canTransact,
  canExhibit,
  currentAccount,
  walletAddress,
  isCorrectNetwork,
  contractsReady,
  isLoading,
  onClose,
  onConnect,
  onMint,
  onExhibit,
  onSuccess,
}) => {
  const { previewUrl, handleFileChange, clearPreview } = useImagePreview();
  const { register, handleSubmit, reset, setError, clearErrors, watch, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(ArtworkFormSchema),
    defaultValues: { image: undefined, title: "", description: "", price: "0.1", mode: "exhibit", collectionId: "" },
    mode: "onBlur",
  });
  const mode = watch("mode");
  const mintBlockReason = !walletAddress
    ? "Hãy liên kết MetaMask với tài khoản KRYPT trong Hồ sơ → Ví Blockchain."
    : !currentAccount
      ? "Hãy kết nối MetaMask với trang KRYPT."
      : currentAccount.toLowerCase() !== walletAddress.toLowerCase()
        ? "MetaMask đang chọn ví khác với ví đã liên kết trong KRYPT."
        : !isCorrectNetwork
          ? `Hãy chuyển MetaMask sang mạng ${networkName}.`
          : !contractsReady
            ? "Contract NFT chưa sẵn sàng trên mạng đã chọn."
            : "";
  const { getAccessToken } = useAuth();
  const [verification, setVerification] = useState(null);
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState("");
  const [history, setHistory] = useState([]);
  const [collections, setCollections] = useState([]);
  const [collectionsLoading, setCollectionsLoading] = useState(true);
  const [collectionsError, setCollectionsError] = useState("");
  const [collectionsReload, setCollectionsReload] = useState(0);
  useEffect(() => {
    let active = true;
    setCollectionsLoading(true); setCollectionsError("");
    getAccessToken().then(token => api("/collections/mine", { token, cache: "no-store" }))
      .then(data => { if (active) setCollections(data.collections || []); })
      .catch(error => { if (active) setCollectionsError(error.message); })
      .finally(() => { if (active) setCollectionsLoading(false); });
    return () => { active = false; };
  }, [getAccessToken, collectionsReload]);
  useEffect(() => { let active = true; getAccessToken().then(token => api("/artworks/verifications/mine", { token })).then(data => { if (active) setHistory(data.verifications.filter(item => !item.artworkId)); }).catch(() => {}); return () => { active = false; }; }, [getAccessToken]);
  async function resume(id) {
    if (!id) return;
    ++generation.current; setChecking(false);
    try { const data = await api(`/artworks/verifications/${id}`, { token: await getAccessToken() }); setVerification(data.verification); setNotice("Chọn lại đúng file gốc của hồ sơ này trước khi đăng. Nếu vừa chọn ảnh, hãy chọn hồ sơ sau đó."); } catch (error) { setNotice(error.message); }
  }
  const [drawer, setDrawer] = useState(false);
  const generation = useRef(0);
  const closeDrawer = useCallback(() => setDrawer(false), []);
  const eligible = verification && ["PASSED", "APPROVED"].includes(verification.status) && ["PASSED", "FLAGGED", "BLOCKED"].includes(verification.moderation?.status);
  async function checkImage(file) {
    const version = ++generation.current;
    setVerification(null); setNotice(""); setChecking(Boolean(file));
    if (!file) return;
    try {
      if (!ALLOWED_IMAGE_TYPES.includes(file.type) || file.size > MAX_IMAGE_SIZE) throw new Error("Chọn ảnh JPG, PNG, WEBP hoặc GIF tối đa 25 MB.");
      const body = new FormData(); body.append("image", file);
      const result = await api("/artworks/verifications/check", { method: "POST", token: await getAccessToken(), body });
      if (generation.current === version) setVerification(result.verification);
    } catch (error) { if (generation.current === version) setNotice(error.message); }
    finally { if (generation.current === version) setChecking(false); }
  }
  async function refreshReview(request = false) {
    try {
      const token = await getAccessToken();
      if (request) await api(`/artworks/verifications/${verification.id}/review-request`, { method: "POST", token, body: { declaration: true } });
      const result = await api(`/artworks/verifications/${verification.id}`, { token });
      setVerification(result.verification); setNotice(request ? "Đã gửi yêu cầu. Bạn có thể bổ sung bằng chứng và cập nhật kết quả tại đây." : "Đã cập nhật kết quả.");
    } catch (error) { setNotice(error.message); }
  }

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

    if (!eligible || checking) return;
    const formData = new FormData();
    formData.append("verificationId", verification.id);
    formData.append("image", file);
    formData.append("title", values.title.trim());
    formData.append("description", values.description.trim());
    formData.append("mode", values.mode);
    if (values.collectionId) formData.append("collectionId", values.collectionId);
    if (values.mode === "mint") formData.append("price", values.price.trim());
    const success = await (values.mode === "exhibit" ? onExhibit(formData) : onMint(formData));
    if (success) {
      setVerification(null);
      reset();
      clearPreview();
      onSuccess();
    }
  };

  const imageInput = register("image", { onChange: (event) => { clearErrors("image"); handleFileChange(event); void checkImage(event.target.files?.[0]); } });

  return (
    <section className="create-panel" aria-labelledby="create-title">
      <div className="row">
        <div><span className="section-index">TẠO TÁC PHẨM</span><h2 id="create-title">Đăng tác phẩm mới</h2></div>
        <button type="button" className="icon-button" aria-label="Đóng form đăng tác phẩm" disabled={isLoading || isSubmitting} onClick={() => { clearPreview(); onClose(); }}><FiX /></button>
      </div>

      <form onSubmit={handleSubmit(submit)} noValidate>
        <fieldset className="create-mode-options">
          <legend>Cách đăng tác phẩm</legend>
          <label><input type="radio" value="exhibit" {...register("mode")} /> Trưng bày miễn phí <small>Không cần ví, không tốn gas</small></label>
          <label><input type="radio" value="mint" {...register("mode")} /> Tạo NFT <small>Cần MetaMask và Sepolia ETH để trả gas</small></label>
        </fieldset>
        <label htmlFor="art-image">Ảnh tác phẩm</label>
        <input id="art-image" type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={isLoading || isSubmitting} {...imageInput} />
        {errors.image && <p className="field-error" role="alert">{errors.image.message}</p>}
        {previewUrl && <img className="upload-preview" src={previewUrl} alt="Xem trước tác phẩm đã chọn" />}

        {history.length > 0 && <label>Tiếp tục hồ sơ cũ (chọn sau khi chọn ảnh)<select defaultValue="" onChange={event => resume(event.target.value)} disabled={isSubmitting || isLoading}><option value="">Chọn hồ sơ</option>{history.map(item => <option key={item.id} value={item.id}>{item.originalName} · {item.verificationStatus}</option>)}</select></label>}
        <ArtworkVerificationFeedback verification={verification} checking={checking} onRetry={() => checkImage(watch("image")?.[0])} />
        {notice && <p role="status">{notice}</p>}
        {!verification && !checking && watch("image")?.[0] && <button type="button" onClick={() => checkImage(watch("image")?.[0])}>Kiểm tra lại ảnh</button>}
        {verification && <button type="button" onClick={() => setDrawer(true)}>Chi tiết kiểm tra / Bằng chứng</button>}
        {verification?.status === "REVIEW_REQUIRED" && <div><p>Chỉ yêu cầu xem xét nếu bạn có quyền hợp pháp sử dụng tác phẩm này.</p><button type="button" onClick={() => refreshReview(true)}>Tôi có quyền sử dụng — gửi xem xét</button><button type="button" onClick={() => refreshReview()}>Cập nhật kết quả</button></div>}
        <label htmlFor="art-title">Tên tác phẩm</label>
        <input id="art-title" type="text" maxLength={120} disabled={isLoading || isSubmitting} placeholder="Tên tác phẩm của bạn" {...register("title")} />
        {errors.title && <p className="field-error" role="alert">{errors.title.message}</p>}

        <label htmlFor="art-description">Mô tả · tùy chọn</label>
        <textarea id="art-description" rows={3} maxLength={1000} disabled={isLoading || isSubmitting} placeholder="Câu chuyện hoặc thông tin về tác phẩm" {...register("description")} />
        {errors.description && <p className="field-error" role="alert">{errors.description.message}</p>}

        <label htmlFor="art-collection">Bộ sưu tập · tùy chọn</label>
        <select id="art-collection" disabled={isLoading || isSubmitting || collectionsLoading} {...register("collectionId")}><option value="">{collectionsLoading ? "Đang tải bộ sưu tập…" : "Không thuộc bộ sưu tập"}</option>{collections.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
        <div className="collection-select-actions"><Link href="/profile/collections" target="_blank" rel="noopener noreferrer">Tạo / quản lý bộ sưu tập ↗</Link><button type="button" disabled={isLoading || isSubmitting || collectionsLoading} onClick={() => setCollectionsReload(value => value + 1)}>Tải lại danh sách</button></div>
        {collectionsError && <p className="field-error" role="alert">{collectionsError} Bạn vẫn có thể đăng tác phẩm độc lập và thêm vào bộ sau.</p>}

        {mode === "mint" && <><label htmlFor="art-price">Giá dự kiến · ETH</label><input id="art-price" type="text" inputMode="decimal" disabled={isLoading || isSubmitting} {...register("price")} />{errors.price && <p className="field-error" role="alert">{errors.price.message}</p>}</>}
        <button type="submit" disabled={!(mode === "exhibit" ? canExhibit : canTransact) || isLoading || isSubmitting || checking || !eligible} className="button primary">
          {isLoading || isSubmitting ? "Đang xử lý…" : mode === "exhibit" ? "Đăng để trưng bày" : "Tạo NFT"}<FiArrowUpRight />
        </button>
        {mode === "mint" && mintBlockReason && <p className="form-hint" role="status">{mintBlockReason} {!walletAddress && <Link href="/profile/wallet">Liên kết ví</Link>}</p>}
        <p className="form-hint">{mode === "exhibit" ? "Ảnh sẽ xuất hiện trong gallery. Bạn có thể tạo NFT sau." : "Tạo NFT trước, đăng bán sau. Chỉ dùng ETH thử nghiệm."}</p>
        {mode === "mint" && !currentAccount && <button type="button" onClick={onConnect} className="text-link">Kết nối ví để tiếp tục <FiArrowUpRight /></button>}
      </form>
    {drawer && verification && <VerificationDrawer id={verification.id} getAccessToken={getAccessToken} onClose={closeDrawer} />}
    </section>
  );
};
