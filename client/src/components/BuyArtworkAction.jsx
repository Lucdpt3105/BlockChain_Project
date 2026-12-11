"use client";

import Link from "next/link";
import { useAuth } from "../context/AuthContext";
import { useMarketplace } from "../hooks";

export default function BuyArtworkAction({ artwork }) {
  const { user } = useAuth();
  const { currentAccount, chainId, isLoading, buyArtwork, switchToLocalNetwork, error, notice } = useMarketplace();
  if (artwork.status !== "LISTED") return <p className="market-purchase-note">Tác phẩm này chưa mở bán.</p>;
  if (!user) return <Link className="button primary" href={`/login?next=${encodeURIComponent(`/artworks/${artwork.id}`)}`}>Đăng nhập để mua NFT</Link>;
  if (!user.walletAddress) return <Link className="button primary" href={`/profile/wallet?next=${encodeURIComponent(`/artworks/${artwork.id}`)}`}>Liên kết ví để mua NFT</Link>;
  if (user.walletAddress.toLowerCase() === artwork.owner?.walletAddress?.toLowerCase()) return <p className="market-purchase-note">Bạn đang sở hữu tác phẩm này.</p>;
  if (!currentAccount || currentAccount.toLowerCase() !== user.walletAddress.toLowerCase()) return <div className="market-purchase-action"><p>Hãy chọn ví {user.walletAddress} đã liên kết với tài khoản.</p><Link className="button secondary" href="/profile/wallet">Kiểm tra ví</Link></div>;
  if (chainId !== 31337) return <div className="market-purchase-action"><p>Hãy chuyển MetaMask sang Hardhat Local.</p><button type="button" className="button secondary" onClick={switchToLocalNetwork}>Chuyển mạng</button></div>;
  return <div className="market-purchase-action"><button type="button" className="button primary" disabled={isLoading} onClick={() => buyArtwork(artwork.tokenId, String(artwork.price), artwork.id)}>{isLoading ? "Đang xử lý…" : `Mua NFT · ${artwork.price} ETH`}</button>{error && <p className="auth-error" role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}</div>;
}
