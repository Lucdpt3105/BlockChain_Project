"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FiCopy, FiLink2, FiTag, FiUser, FiLayers, FiExternalLink } from "react-icons/fi";
import { Navbar } from "./Navbar";
import ArtworkPreview from "./ArtworkPreview";
import BuyArtworkAction from "./BuyArtworkAction";
import { useMarketplace, useWalletBalance } from "../hooks";
import { formatEthPrice } from "../utils/formatEthPrice";
import { assetUrl } from "../utils/api";

const short = value => value ? `${value.slice(0, 6)}…${value.slice(-4)}` : "—";
const sections = [["description", "Mô tả"], ["attributes", "Thuộc tính"], ["history", "Lịch sử giao dịch"], ["blockchain", "Thông tin blockchain"]];
const kinds = { MINT: "Mint", LIST: "Niêm yết", BUY: "Mua bán", TRANSFER: "Chuyển NFT", PRICE_UPDATE: "Cập nhật giá", CANCEL: "Hủy niêm yết" };
const traits = { Category: "Danh mục", Style: "Phong cách", Collection: "Bộ sưu tập", Edition: "Phiên bản", Artist: "Nghệ sĩ" };
const dateText = value => value ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(value)) : "—";
const metadataLink = uri => uri?.startsWith("ipfs://") ? `https://ipfs.io/ipfs/${uri.slice(7)}` : /^https?:\/\//i.test(uri || "") ? uri : null;

function CopyValue({ value, children, label }) {
  const [copied, setCopied] = useState(false);
  if (!value) return <span>—</span>;
  return <button type="button" className="nft-copy" title={value} aria-label={`Sao chép ${label}`} onClick={async () => { try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* Clipboard permission denied. */ } }}><span role="status">{copied ? "Đã sao chép" : children || short(value)}</span> <FiCopy /></button>;
}

export default function ArtworkDetail({ artwork }) {
  const router = useRouter();
  const { currentAccount, chainId, isCorrectNetwork } = useMarketplace();
  const [transactionVersion, setTransactionVersion] = useState(0);
  const { balance } = useWalletBalance(currentAccount, chainId, transactionVersion);
  const [active, setActive] = useState("description");
  const [showAll, setShowAll] = useState(false);
  const ownerAddress = artwork.owner?.walletAddress;
  const contractAddress = artwork.blockchain?.contractAddress;
  const history = artwork.history || [];
  const attributes = (artwork.attributes || []).filter(item => item.name !== "Seed Run");
  const status = artwork.status === "LISTED" ? "Đang mở bán" : artwork.status === "PENDING" ? "Đang xử lý" : artwork.status === "CANCELED" ? "Đã hủy niêm yết" : artwork.status === "SOLD" ? "Đã bán" : "Chưa mở bán";
  const network = artwork.blockchain?.chainId === 31337 ? "Ethereum · Hardhat Local" : artwork.blockchain?.chainId ? `Chain ID ${artwork.blockchain.chainId}` : "Chưa xác định";
  useEffect(() => {
    const observer = new IntersectionObserver(entries => { const visible = entries.filter(item => item.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]; if (visible) setActive(visible.target.id); }, { rootMargin: "-15% 0px -65% 0px" });
    sections.forEach(([id]) => { const node = document.getElementById(id); if (node) observer.observe(node); });
    return () => observer.disconnect();
  }, []);

  return <div className="nft-detail-page">
    <Navbar currentAccount={currentAccount} balance={balance} isCorrectNetwork={isCorrectNetwork} onNavigate={() => router.push("/#explore")} />
    <main className="content-width nft-detail-main">
      <nav className="nft-breadcrumb" aria-label="Đường dẫn"><Link href="/collections">Bộ sưu tập</Link>{artwork.collection && <><span>›</span><Link href={`/collections/${artwork.collection.id}`}>{artwork.collection.name}</Link></>}<span>›</span><span aria-current="page">{artwork.title}</span></nav>
      <div className="nft-detail-hero">
        <div className="nft-detail-visual"><ArtworkPreview artwork={artwork} /><div className="nft-ownership">
          <div><FiUser /><span><small>Chủ sở hữu</small><CopyValue value={ownerAddress} label="địa chỉ chủ sở hữu">{artwork.owner?.username || short(ownerAddress)}</CopyValue></span></div>
          <div><FiTag /><span><small>Token ID</small><strong>#{artwork.tokenId ?? "—"}</strong></span></div>
          <div><FiLink2 /><span><small>Contract Address</small><CopyValue value={contractAddress} label="địa chỉ contract" /></span></div>
        </div></div>
        <div className="nft-detail-info"><span className="nft-eyebrow">NFT DETAILS</span><h1>{artwork.title}</h1><div className="nft-collection-line"><FiLayers />{artwork.collection ? <Link href={`/collections/${artwork.collection.id}`}>{artwork.collection.name}</Link> : <span>Tác phẩm độc lập</span>}{artwork.category && <span>· {artwork.category.name}</span>}</div>
          <div className="nft-creator"><span className="nft-creator-avatar">{(artwork.artist?.username || artwork.artist?.walletAddress || "K").charAt(0).toUpperCase()}</span><div><small>Creator</small>{artwork.artist?.walletAddress ? <Link href={`/artists/${artwork.artist.walletAddress}`}>{artwork.artist.username || short(artwork.artist.walletAddress)}</Link> : <strong>{artwork.artist?.username || "Chưa cập nhật"}</strong>}</div></div>
          <div className="nft-price-line"><div><small>Giá niêm yết</small><strong>{artwork.status === "LISTED" ? `${formatEthPrice(artwork.price)} ETH` : "Chưa mở bán"}</strong></div><span className={`nft-listing-status ${artwork.status === "LISTED" ? "is-listed" : ""}`}>{status}</span></div>
          <p className="nft-verification-label">Xác minh tác phẩm: {artwork.provenance?.verification?.status === "PASSED" ? "Đạt kiểm tra" : artwork.provenance?.verification?.status === "APPROVED" ? "Đã qua kiểm duyệt thủ công" : "Chưa có thông tin xác minh"}</p>
          <BuyArtworkAction artwork={artwork} onSuccess={() => { setTransactionVersion(value => value + 1); router.refresh(); }} />
        </div>
      </div>
      <nav className="nft-section-nav" aria-label="Nội dung tác phẩm">{sections.map(([id, label]) => <a key={id} href={`#${id}`} className={active === id ? "active" : ""} onClick={() => setActive(id)}>{label}</a>)}</nav>
      <div className="nft-detail-columns nft-detail-overview"><section id="description"><h2>Mô tả</h2><p>{artwork.description || "Tác phẩm chưa có mô tả."}</p></section><section id="attributes"><h2>Thuộc tính</h2>{attributes.length ? <div className="nft-attributes">{attributes.map((item, index) => <div key={`${item.name}-${index}`}><small>{traits[item.name] || item.name}</small><strong>{item.value}</strong></div>)}</div> : <p>Chưa có thuộc tính metadata.</p>}</section></div>
      <div className="nft-detail-columns nft-detail-lower"><section id="history"><h2>Lịch sử giao dịch</h2>{history.length ? <><div className="nft-history-scroll"><table><thead><tr><th>Loại giao dịch</th><th>Giá (ETH)</th><th>Từ</th><th>Đến</th><th>Thời gian</th><th>Tx</th></tr></thead><tbody>{history.slice(0, showAll ? undefined : 6).map(item => <tr key={item.txHash}><td><span className={`nft-history-kind kind-${item.kind?.toLowerCase()}`}>{kinds[item.kind] || item.kind}</span></td><td>{item.price ? formatEthPrice(item.price) : "—"}</td><td><CopyValue value={item.fromAddress} label="địa chỉ gửi" /></td><td><CopyValue value={item.toAddress} label="địa chỉ nhận" /></td><td>{dateText(item.createdAt)}</td><td><CopyValue value={item.txHash} label="mã giao dịch" /></td></tr>)}</tbody></table></div>{history.length > 6 && <button type="button" className="nft-show-more" onClick={() => setShowAll(value => !value)}>{showAll ? "Thu gọn" : `Xem thêm ${history.length - 6} giao dịch`}</button>}</> : <p>Chưa có giao dịch được ghi nhận cho NFT này.</p>}</section>
        <section id="blockchain"><h2>Thông tin blockchain</h2><div className="nft-chain-card"><div><span>Blockchain / Network</span><strong>{network}</strong></div><div><span>Contract Address</span><CopyValue value={contractAddress} label="địa chỉ contract" /></div><div><span>Token ID</span><strong>#{artwork.tokenId ?? "—"}</strong></div><div><span>Tiêu chuẩn</span><strong>ERC-721</strong></div><div><span>Chain ID</span><strong>{artwork.blockchain?.chainId ?? "—"}</strong></div>{artwork.blockchain?.mintTxHash && <div><span>Tx Mint</span><CopyValue value={artwork.blockchain.mintTxHash} label="mã giao dịch mint" /></div>}{artwork.metadataIpfsCid && <div><span>Token URI</span><span className="nft-chain-uri"><CopyValue value={artwork.metadataIpfsCid} label="Token URI" />{metadataLink(artwork.metadataIpfsCid) && <a href={metadataLink(artwork.metadataIpfsCid)} target="_blank" rel="noreferrer" aria-label="Mở metadata"><FiExternalLink /></a>}</span></div>}</div></section>
      </div>
      <section className="nft-provenance" aria-labelledby="nft-provenance-title"><h2 id="nft-provenance-title">Nguồn gốc và xác minh tác phẩm</h2><p>Chữ ký ví xác nhận cam kết với tác phẩm; không chứng nhận tuyệt đối quyền tác giả.</p><dl>
        <div><dt>Người phát hành</dt><dd>{artwork.artist?.username || "Chưa có thông tin"}</dd></div>
        <div><dt>Ví người sáng tạo</dt><dd><CopyValue value={artwork.provenance?.creatorWallet} label="ví người sáng tạo" /></dd></div>
        <div><dt>Chủ sở hữu hiện tại</dt><dd><CopyValue value={artwork.provenance?.currentOwnerWallet} label="ví chủ sở hữu" /></dd></div>
        <div><dt>Thời điểm phát hành</dt><dd>{dateText(artwork.provenance?.mintedAt)}</dd></div>
        <div><dt>Xác minh tác phẩm</dt><dd>{artwork.provenance?.verification ? artwork.provenance.verification.status === "APPROVED" ? "Đã qua kiểm duyệt thủ công" : artwork.provenance.verification.status === "PASSED" ? "Đạt kiểm tra" : "Cần kiểm tra lại" : "Chưa có thông tin xác minh"}</dd></div>
        <div><dt>SHA-256</dt><dd><CopyValue value={artwork.provenance?.sha256} label="SHA-256" /></dd></div>
        <div><dt>Token ID</dt><dd>#{artwork.tokenId}</dd></div>
        <div><dt>Contract</dt><dd><CopyValue value={contractAddress} label="địa chỉ contract" /></dd></div>
        <div><dt>Mạng blockchain</dt><dd>{network}</dd></div>
        <div><dt>Giao dịch mint</dt><dd><CopyValue value={artwork.blockchain?.mintTxHash} label="mã giao dịch mint" />{artwork.blockchain?.chainId !== 31337 && process.env.NEXT_PUBLIC_EXPLORER_URL && artwork.blockchain?.mintTxHash && <a href={`${process.env.NEXT_PUBLIC_EXPLORER_URL.replace(/\/$/, "")}/tx/${artwork.blockchain.mintTxHash}`} target="_blank" rel="noreferrer">Xem trên Explorer</a>}</dd></div>
        <div><dt>Image URI</dt><dd><CopyValue value={artwork.provenance?.imageUri} label="Image URI" /></dd></div>
        <div><dt>Metadata URI</dt><dd><CopyValue value={artwork.provenance?.metadataUri} label="Metadata URI" /></dd></div>
      </dl></section>
    </main>
  </div>;
}
