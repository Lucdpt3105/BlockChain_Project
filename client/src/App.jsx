import React, { useContext, useState } from "react";
import { FiArrowDown, FiArrowUpRight, FiBox, FiExternalLink, FiPlus, FiRefreshCw, FiX } from "react-icons/fi";
import { SiEthereum } from "react-icons/si";
import { TransactionContext } from "./context/TransactionContext";
import { shortenAddress } from "./utils/shortenAddress";
import { assetUrl } from "./utils/api";

const metadataLink = (uri) => {
  const url = uri?.startsWith("ipfs://") ? `https://ipfs.io/ipfs/${uri.slice(7)}` : uri;
  return /^https?:\/\//i.test(url || "") ? url : null;
};

const ArtworkCard = ({ artwork, account, disabled, onBuy, onCancel, onList }) => {
  const [price, setPrice] = useState("0.1");
  const isOwner = account && artwork.owner.toLowerCase() === account.toLowerCase();
  const isSeller = account && artwork.seller.toLowerCase() === account.toLowerCase();
  const link = metadataLink(artwork.metadataUri);
  return (
    <article className="artwork-card">
      <div className="artwork-placeholder"><img src={assetUrl(artwork.thumbnailUrl)} alt={artwork.title} loading="lazy" /><span className="token-number">#{artwork.tokenId}</span></div>
      <div className="artwork-body">
        <div className="row"><h3>{artwork.title}</h3>{artwork.active && <strong>{artwork.price} <small>ETH</small></strong>}</div>
        <p className="owner">{shortenAddress(artwork.owner)} <span>{artwork.active ? "Đang bán" : "Trong bộ sưu tập"}</span></p>
        <details><summary>Chi tiết</summary><p className="metadata">{artwork.metadataUri}</p>{link && <a className="text-link" href={link} target="_blank" rel="noreferrer">Mở metadata <FiExternalLink /></a>}</details>
        {artwork.active && !isSeller && <button disabled={disabled || !account} onClick={() => onBuy(artwork.tokenId, artwork.price)} className="button primary full">Mua NFT <FiArrowUpRight /></button>}
        {artwork.active && isSeller && <button disabled={disabled} onClick={() => onCancel(artwork.tokenId)} className="button secondary full">Hủy niêm yết</button>}
        {!artwork.active && isOwner && <form className="listing-form" onSubmit={(event) => { event.preventDefault(); onList(artwork.tokenId, price); }}><label htmlFor={`price-${artwork.tokenId}`}>Giá bán · ETH</label><div className="row"><input id={`price-${artwork.tokenId}`} required value={price} onChange={(event) => setPrice(event.target.value)} type="number" min="0.000001" step="any" /><button disabled={disabled} className="button primary">Đăng bán</button></div></form>}
      </div>
    </article>
  );
};

const App = () => {
  const { artworks, buyArtwork, cancelListing, connectWallet, contractsReady, currentAccount, error, isCorrectNetwork, isLoading, listArtwork, mintArtwork, notice, refreshArtworks, retrySync, isRefreshing, switchToLocalNetwork } = useContext(TransactionContext);
  const [preview, setPreview] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [tab, setTab] = useState("market");
  const mine = artworks.filter((artwork) => currentAccount && artwork.owner.toLowerCase() === currentAccount.toLowerCase());
  const listings = artworks.filter((artwork) => artwork.active);
  const visible = tab === "market" ? listings : mine;
  const canTransact = currentAccount && isCorrectNetwork && contractsReady;
  const openCreate = () => setShowCreate(true);
  const goTo = (next) => { setTab(next); document.getElementById("collection")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
  return (
    <div className="app-shell">
      <div className="welcome-surface">
        <header className="site-header content-width">
          <a href="#" className="brand" aria-label="ArtMarket — Trang chủ"><span className="brand-mark"><SiEthereum /></span>artmarket<span className="brand-dot">.</span></a>
          <nav aria-label="Điều hướng chính"><button onClick={() => goTo("market")}>Khám phá</button><button onClick={() => goTo("mine")}>Của tôi</button></nav>
          {!currentAccount ? <button onClick={connectWallet} className="button primary wallet-button">Kết nối ví <FiArrowUpRight /></button> : <span className="connected-wallet">{shortenAddress(currentAccount)}</span>}
        </header>
        <main className="content-width">
          <section className="hero" aria-labelledby="hero-title">
            <div className="hero-copy"><span className="network-label">Ethereum · Hardhat Local</span><h1 id="hero-title">Nghệ thuật.<br /><span>Theo cách của bạn.</span></h1><p>Sưu tầm, sở hữu và trao đổi NFT.</p><div className="hero-actions"><button onClick={openCreate} className="button primary">Tạo NFT <FiPlus /></button><button onClick={() => goTo("market")} className="button quiet">Khám phá <FiArrowDown /></button></div><div className="hero-footnote"><SiEthereum /><span>Chạy trên mạng thử nghiệm · Không dùng ETH thật</span></div></div>
            <div className="wallet-stage"><div className="wallet-art"><div className="wallet-art-top"><span className="eth-ring"><SiEthereum /></span><span>ETHEREUM</span></div><div className="wallet-art-bottom"><span>{currentAccount ? shortenAddress(currentAccount) : "Ví của bạn"}</span><div><strong>Không gian sở hữu.</strong><FiArrowUpRight /></div></div></div><div className="wallet-caption"><span>01 / Ethereum</span><span>Nghệ thuật × Blockchain</span></div></div>
          </section>
          <div className="feedback" aria-live="polite">
            {!contractsReady && <p className="message error" role="alert">Chưa cấu hình contract. Cần deploy và xuất lại địa chỉ.</p>}
            {currentAccount && !isCorrectNetwork && <div className="message warning"><span>Hãy chuyển sang Hardhat Local để giao dịch.</span><button className="button secondary" onClick={switchToLocalNetwork}>Chuyển mạng</button></div>}
            {notice && <p className="message" role="status">{notice}</p>}
            {error && <div className="message error" role="alert"><span>{error}</span><button className="button secondary" disabled={isLoading} onClick={retrySync}>Đồng bộ lại</button></div>}
          </div>
          {showCreate && <section className="create-panel" aria-labelledby="create-title"><div className="row"><div><span className="section-index">Tạo tác phẩm</span><h2 id="create-title">NFT mới</h2></div><button className="icon-button" aria-label="Đóng tạo NFT" disabled={isLoading} onClick={() => setShowCreate(false)}><FiX /></button></div><form onSubmit={async (event) => { event.preventDefault(); const form = event.currentTarget; const success = await mintArtwork(new FormData(form)); if (success) { form.reset(); URL.revokeObjectURL(preview); setPreview(""); setTab("mine"); setShowCreate(false); } }}><label htmlFor="art-image">Ảnh tác phẩm</label><input id="art-image" name="image" type="file" accept="image/png,image/jpeg,image/webp,image/gif" required disabled={isLoading} onChange={event => { URL.revokeObjectURL(preview); const file = event.target.files[0]; if (file?.size > 25 * 1024 * 1024) { event.target.setCustomValidity("Ảnh tối đa 25 MB."); setPreview(""); } else { event.target.setCustomValidity(""); setPreview(file ? URL.createObjectURL(file) : ""); } }} />{preview && <img className="upload-preview" src={preview} alt="Ảnh đã chọn" />}<label htmlFor="art-title">Tên tác phẩm</label><input id="art-title" name="title" required maxLength={120} disabled={isLoading} placeholder="Tên tác phẩm của bạn" /><label htmlFor="art-description">Mô tả · tùy chọn</label><input id="art-description" name="description" maxLength={1000} disabled={isLoading} /><label htmlFor="art-price">Giá dự kiến · ETH</label><div className="mint-fields"><input id="art-price" name="price" required type="number" min="0.000001" step="any" defaultValue="0.1" disabled={isLoading} /><button disabled={!canTransact || isLoading} className="button primary">{isLoading ? "Đang xử lý…" : "Tạo NFT"}<FiArrowUpRight /></button></div><p className="form-hint">Tạo NFT trước, đăng bán sau. Chỉ dùng ETH thử nghiệm.</p>{!currentAccount && <button type="button" onClick={connectWallet} className="text-link">Kết nối ví để tiếp tục <FiArrowUpRight /></button>}</form></section>}
          <section className="collection" id="collection" aria-labelledby="collection-title">
            <div className="collection-heading"><div><span className="section-index">Bộ sưu tập</span><h2 id="collection-title">{tab === "market" ? "Khám phá tác phẩm" : "Không gian của tôi"}</h2></div><button onClick={refreshArtworks} disabled={isRefreshing || isLoading} className="icon-button" aria-label="Làm mới tác phẩm"><FiRefreshCw className={isLoading ? "loading-icon" : ""} /></button></div>
            <div className="collection-tabs" role="group" aria-label="Chọn bộ sưu tập"><button aria-pressed={tab === "market"} onClick={() => setTab("market")}>Đang bán <span>{listings.length}</span></button><button aria-pressed={tab === "mine"} onClick={() => setTab("mine")}>Của tôi <span>{mine.length}</span></button></div>
            {visible.length ? <div className="artwork-grid">{visible.map((artwork) => <ArtworkCard key={artwork.tokenId} artwork={artwork} account={currentAccount} disabled={!canTransact || isLoading} onBuy={buyArtwork} onCancel={cancelListing} onList={listArtwork} />)}</div> : <div className="empty-state"><span className="empty-icon"><FiBox /></span><h3>{tab === "mine" && !currentAccount ? "Bộ sưu tập bắt đầu từ ví của bạn." : "Chưa có tác phẩm ở đây."}</h3><p>{tab === "mine" && !currentAccount ? "Kết nối ví để xem NFT đã sở hữu." : "Tác phẩm mới sẽ xuất hiện tại đây."}</p><button className="button secondary" onClick={tab === "mine" && !currentAccount ? connectWallet : openCreate}>{tab === "mine" && !currentAccount ? "Kết nối ví" : "Tạo NFT đầu tiên"}<FiArrowUpRight /></button></div>}
          </section>
        </main>
      </div>
      <footer className="site-footer content-width"><a className="brand" href="#">artmarket.</a><span>Nghệ thuật, thuộc về bạn.</span><span>Hardhat Local · 31337</span></footer>
    </div>
  );
};

export default App;
