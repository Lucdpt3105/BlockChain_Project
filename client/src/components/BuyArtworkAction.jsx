"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "../context/AuthContext";
import { useMarketplace } from "../hooks";
import { formatEthPrice } from "../utils/formatEthPrice";
import { configuredChainId, networkName } from "../utils/network";

export default function BuyArtworkAction({ artwork, onSuccess }) {
  const { user } = useAuth();
  const { currentAccount, chainId, isLoading, buyArtwork, listArtwork, cancelListing, updateListingPrice, transferArtwork, mintExhibitedArtwork, connectWallet, switchToLocalNetwork, error, notice } = useMarketplace();
  const [confirmBuy, setConfirmBuy] = useState(false);
  const [price, setPrice] = useState(Number(artwork.price) > 0 ? String(artwork.price) : "0.1");
  const [recipient, setRecipient] = useState("");
  const [formError, setFormError] = useState("");
  const listed = artwork.status === "LISTED";
  const owner = Boolean(user?.walletAddress && artwork.owner?.walletAddress && user.walletAddress.toLowerCase() === artwork.owner.walletAddress.toLowerCase());
  const ready = Boolean(user?.walletAddress && currentAccount?.toLowerCase() === user.walletAddress.toLowerCase() && chainId === configuredChainId);
  const action = async (handler) => { setFormError(""); const done = await handler(); if (done) onSuccess?.(); return done; };
  const validPrice = () => /^\d+(?:\.\d{1,18})?$/.test(price) && Number(price) > 0;

  if (!artwork.tokenId && artwork.status === "DRAFT") {
    if (artwork.artistId !== user?.id) return <p className="market-purchase-note">Tác phẩm đang trưng bày, chưa được tạo NFT hoặc mở bán.</p>;
    if (!user.walletAddress) return <Link className="button primary" href={`/profile/wallet?next=${encodeURIComponent(`/artworks/${artwork.id}`)}`}>Liên kết ví để tạo NFT</Link>;
    if (!currentAccount || currentAccount.toLowerCase() !== user.walletAddress.toLowerCase()) return <div className="market-purchase-action"><p>Kết nối ví {user.walletAddress} đã liên kết để tạo NFT.</p><button type="button" className="button secondary" onClick={connectWallet}>Kết nối MetaMask</button>{error && <p className="auth-error" role="alert">{error}</p>}</div>;
    if (chainId !== configuredChainId) return <div className="market-purchase-action"><p>Hãy chuyển MetaMask sang {networkName}.</p><button type="button" className="button secondary" onClick={switchToLocalNetwork}>Chuyển mạng</button></div>;
    return <div className="market-purchase-action"><button type="button" className="button primary" disabled={isLoading} onClick={() => action(() => mintExhibitedArtwork(artwork.id))}>Tạo NFT từ tác phẩm này</button><p>MetaMask sẽ yêu cầu xác nhận và trả gas bằng ETH thử nghiệm.</p>{error && <p className="auth-error" role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}</div>;
  }
  if (!artwork.tokenId) return <p className="market-purchase-note">NFT đang chờ xác nhận mint trên blockchain.</p>;
  if (!listed && !owner) return <p className="market-purchase-note">Tác phẩm chưa mở bán.</p>;
  if (!user) return <Link className="button primary" href={`/login?next=${encodeURIComponent(`/artworks/${artwork.id}`)}`}>Mua ngay</Link>;
  if (!user.walletAddress) return <Link className="button primary" href={`/profile/wallet?next=${encodeURIComponent(`/artworks/${artwork.id}`)}`}>Liên kết MetaMask để giao dịch</Link>;
  if (!currentAccount || currentAccount.toLowerCase() !== user.walletAddress.toLowerCase()) return <div className="market-purchase-action"><p>Hãy chọn ví {user.walletAddress} đã liên kết với tài khoản.</p><Link className="button secondary" href="/profile/wallet">Kiểm tra ví</Link></div>;
  if (chainId !== configuredChainId) return <div className="market-purchase-action"><p>Hãy chuyển MetaMask sang {networkName}.</p><button type="button" className="button secondary" onClick={switchToLocalNetwork}>Chuyển mạng</button></div>;

  return <div className="market-purchase-action">
    {!owner && listed && <button type="button" className="button primary" disabled={isLoading || !ready} onClick={() => setConfirmBuy(true)}>Mua ngay</button>}
    {owner && !listed && <form className="nft-action-form" onSubmit={event => { event.preventDefault(); if (!validPrice()) { setFormError("Giá bán phải lớn hơn 0 và có tối đa 18 chữ số thập phân."); return; } action(() => listArtwork(artwork.tokenId, price, artwork.id)); }}><label htmlFor="nft-list-price">Giá bán · ETH</label><div><input id="nft-list-price" type="number" min="0.000000000000000001" step="any" value={price} onChange={event => setPrice(event.target.value)} /><button type="submit" className="button primary" disabled={isLoading}>Đăng bán NFT</button></div></form>}
    {owner && listed && <><form className="nft-action-form" onSubmit={event => { event.preventDefault(); if (!validPrice()) { setFormError("Giá mới phải lớn hơn 0 và có tối đa 18 chữ số thập phân."); return; } action(() => updateListingPrice(artwork.tokenId, price, artwork.id)); }}><label htmlFor="nft-update-price">Giá mới · ETH</label><div><input id="nft-update-price" type="number" min="0.000000000000000001" step="any" value={price} onChange={event => setPrice(event.target.value)} /><button type="submit" className="button primary" disabled={isLoading}>Cập nhật giá</button></div></form><button type="button" className="button secondary" disabled={isLoading} onClick={() => { if (window.confirm("Hủy niêm yết NFT này?")) action(() => cancelListing(artwork.tokenId, artwork.id)); }}>Hủy niêm yết</button></>}
    {owner && !listed && <form className="nft-action-form" onSubmit={event => { event.preventDefault(); if (!/^0x[a-fA-F0-9]{40}$/.test(recipient)) { setFormError("Địa chỉ ví nhận không hợp lệ."); return; } if (window.confirm(`Chuyển NFT #${artwork.tokenId} đến ${recipient}?`)) action(() => transferArtwork(artwork.tokenId, recipient, artwork.id)); }}><label htmlFor="nft-recipient">Chuyển NFT đến ví</label><div><input id="nft-recipient" value={recipient} onChange={event => setRecipient(event.target.value.trim())} placeholder="0x…" /><button type="submit" className="button secondary" disabled={isLoading}>Chuyển NFT</button></div></form>}
    {formError && <p className="auth-error" role="alert">{formError}</p>}{error && <p className="auth-error" role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {confirmBuy && <div className="nft-confirm-backdrop"><div className="nft-confirm-dialog" role="dialog" aria-modal="true" aria-label="Xác nhận mua NFT"><h2>Xác nhận mua NFT</h2><p>{artwork.title}</p><strong>{formatEthPrice(artwork.price)} ETH</strong><small>MetaMask sẽ hiển thị giao dịch để bạn xác nhận. Giá được kiểm tra lại trên blockchain trước khi gửi.</small><div><button type="button" className="button secondary" onClick={() => setConfirmBuy(false)} disabled={isLoading}>Để sau</button><button type="button" className="button primary" disabled={isLoading} onClick={async () => { setConfirmBuy(false); await action(() => buyArtwork(artwork.tokenId, String(artwork.price), artwork.id)); }}>Tiếp tục</button></div></div></div>}
  </div>;
}
