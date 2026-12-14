"use client";

import Link from "next/link";
import { FiAlertTriangle, FiCheckCircle, FiLoader, FiShield, FiXCircle } from "react-icons/fi";
import { assetUrl } from "../utils/api";

function Step({ label, tone, description }) {
  const Icon = tone === "success" ? FiCheckCircle : tone === "warning" ? FiAlertTriangle : tone === "error" ? FiXCircle : tone === "loading" ? FiLoader : FiShield;
  return <div className={`moderation-step tone-${tone}`}><Icon aria-hidden="true" /><span><strong>{label}</strong><small>{description}</small></span></div>;
}

export default function ArtworkVerificationFeedback({ verification, checking, onRetry }) {
  if (!checking && !verification) return null;
  if (checking) return <div className="verification-state checking"><strong>Đang kiểm tra tác phẩm...</strong><p>Hệ thống đang đối chiếu dấu vân tay ảnh và kiểm duyệt nội dung.</p>{["Kiểm tra file trùng lặp", "Kiểm tra hình ảnh tương đồng", "Kiểm duyệt nội dung bằng AI"].map(label => <Step key={label} label={label} tone="loading" description="Đang xử lý" />)}</div>;
  const exact = verification.result === "EXACT_DUPLICATE";
  const similar = ["HIGH_SIMILARITY", "POTENTIAL_DUPLICATE"].includes(verification.result);
  const ai = verification.moderation?.status || "NOT_CHECKED";
  const reviewed = verification.status === "APPROVED";
  const passed = (verification.status === "PASSED" && ai === "PASSED") || (reviewed && ["PASSED", "FLAGGED", "BLOCKED"].includes(ai));
  const failed = ai === "FAILED" || ai === "PENDING" || ai === "NOT_CHECKED" || verification.status === "FAILED";
  const title = reviewed ? "Đã qua kiểm duyệt" : failed ? "Chưa thể kiểm tra tác phẩm" : exact ? "Phát hiện file trùng lặp" : ai === "BLOCKED" ? "Nội dung tạm bị chặn" : similar || ai === "FLAGGED" ? "Tác phẩm cần kiểm duyệt" : "Đạt kiểm tra tác phẩm";
  const description = reviewed ? "Quản trị viên đã xem xét hồ sơ. Kết quả này không chứng nhận quyền tác giả." : failed ? "Vui lòng thử lại trước khi đăng tác phẩm." : passed ? "Chưa phát hiện nội dung hoặc bản trùng vượt ngưỡng kiểm tra của KRYPT." : "Bạn có thể thay ảnh hoặc gửi yêu cầu xem xét thủ công.";
  return <div className={`verification-state moderation-result ${passed ? "passed" : failed || ai === "BLOCKED" || exact ? "duplicate" : "warning"}`}><strong>{title}</strong><p>{description}</p>
    <div className="moderation-steps"><Step label="Kiểm tra file trùng lặp" tone={exact ? "error" : "success"} description={exact ? "Đã tìm thấy file trùng khớp." : "Không phát hiện file trùng khớp."} /><Step label="Kiểm tra hình ảnh tương đồng" tone={similar ? "warning" : "success"} description={similar ? "Có hình ảnh cần đối chiếu thủ công." : "Không phát hiện hình ảnh vượt ngưỡng cảnh báo."} /><Step label="Kiểm duyệt nội dung bằng AI" tone={reviewed ? "success" : ai === "PASSED" ? "success" : ai === "FLAGGED" ? "warning" : ai === "BLOCKED" || ai === "FAILED" ? "error" : "loading"} description={reviewed ? "Đã được xem xét thủ công." : verification.moderation?.reason || "Chưa có kết quả kiểm duyệt."} /></div>
    {verification.matches?.length > 0 && <div className="verification-matches">{verification.matches.map(match => <Link key={match.artwork.id} href={`/artworks/${match.artwork.id}`}><img src={assetUrl(match.artwork.thumbnailUrl)} alt="" /><span>{match.artwork.title}<small>{match.artwork.artist?.username || "Nghệ sĩ"} · {match.similarity.toFixed(1)}% bit tương đồng</small></span></Link>)}</div>}
    {failed && <button className="moderation-retry" type="button" onClick={onRetry}>Thử lại</button>}
  </div>;
}
