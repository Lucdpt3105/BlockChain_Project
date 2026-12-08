import React, { useContext, useState } from "react";
import { FiExternalLink, FiRefreshCw } from "react-icons/fi";
import { TransactionContext } from "./context/TransactionContext";
import { shortenAddress } from "./utils/shortenAddress";

const buttonClass = "rounded-lg px-4 py-2 font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";

const ArtworkCard = ({ artwork, account, disabled, onBuy, onCancel, onList }) => {
  const [price, setPrice] = useState("0.1");
  const isOwner = account && artwork.owner.toLowerCase() === account.toLowerCase();
  const isSeller = account && artwork.seller.toLowerCase() === account.toLowerCase();
  return (
    <article className="rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-lg">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Artwork #{artwork.tokenId}</p><h3 className="mt-1 break-all text-sm text-slate-300">{artwork.metadataUri}</h3></div>
        <a href={artwork.metadataUri} target="_blank" rel="noreferrer" title="Mở metadata URI" className="text-slate-400 hover:text-cyan-300"><FiExternalLink /></a>
      </div>
      <dl className="space-y-2 text-sm text-slate-400">
        <div className="flex justify-between gap-3"><dt>Owner</dt><dd className="font-mono text-slate-200">{shortenAddress(artwork.owner)}</dd></div>
        <div className="flex justify-between gap-3"><dt>Trạng thái</dt><dd className={artwork.active ? "font-semibold text-emerald-400" : "text-slate-300"}>{artwork.active ? "Đang bán" : "Chưa niêm yết"}</dd></div>
        {artwork.active && <div className="flex justify-between gap-3"><dt>Giá</dt><dd className="font-semibold text-amber-300">{artwork.price} ETH</dd></div>}
      </dl>
      <div className="mt-5 border-t border-slate-700 pt-4">
        {artwork.active && !isSeller && <button type="button" disabled={disabled || !account} onClick={() => onBuy(artwork.tokenId, artwork.price)} className={`${buttonClass} w-full bg-cyan-500 text-slate-950 hover:bg-cyan-400`}>Mua với {artwork.price} ETH</button>}
        {artwork.active && isSeller && <button type="button" disabled={disabled} onClick={() => onCancel(artwork.tokenId)} className={`${buttonClass} w-full border border-rose-400 text-rose-300 hover:bg-rose-400/10`}>Hủy niêm yết</button>}
        {!artwork.active && isOwner && <div className="flex gap-2"><input aria-label={`Giá cho NFT #${artwork.tokenId}`} value={price} onChange={(event) => setPrice(event.target.value)} type="number" min="0.000001" step="0.01" className="min-w-0 flex-1 rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm text-white" /><button type="button" disabled={disabled} onClick={() => onList(artwork.tokenId, price)} className={`${buttonClass} bg-indigo-500 text-white hover:bg-indigo-400`}>Đăng bán</button></div>}
        {!artwork.active && !isOwner && <p className="text-sm text-slate-500">Tác phẩm chưa được niêm yết.</p>}
      </div>
    </article>
  );
};

const App = () => {
  const { artNftAddress, artworks, buyArtwork, cancelListing, connectWallet, contractsReady, currentAccount, error, isCorrectNetwork, isLoading, listArtwork, marketplaceAddress, mintArtwork, notice, refreshArtworks, switchToLocalNetwork } = useContext(TransactionContext);
  const [metadataUri, setMetadataUri] = useState("");
  const mine = artworks.filter((artwork) => currentAccount && artwork.owner.toLowerCase() === currentAccount.toLowerCase());
  const listings = artworks.filter((artwork) => artwork.active);
  const canTransact = currentAccount && isCorrectNetwork && contractsReady;
  const handleMint = async (event) => { event.preventDefault(); await mintArtwork(metadataUri); setMetadataUri(""); };
  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <header className="border-b border-slate-800 bg-slate-950/95 px-5 py-4 sm:px-10"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4"><div><h1 className="text-xl font-bold tracking-tight text-cyan-300">ArtMarket Local</h1><p className="text-sm text-slate-400">NFT marketplace · Hardhat chain 31337</p></div>{!currentAccount ? <button type="button" onClick={connectWallet} className={`${buttonClass} bg-cyan-500 text-slate-950 hover:bg-cyan-400`}>Kết nối MetaMask</button> : <div className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 font-mono text-sm text-slate-200">{shortenAddress(currentAccount)}</div>}</div></header>
      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-10">
        {!contractsReady && <p className="mb-5 rounded-lg border border-rose-500/50 bg-rose-950/40 p-4 text-rose-200">Chưa có địa chỉ contract. Hãy chạy deploy local rồi `npm run export:frontend`.</p>}
        {currentAccount && !isCorrectNetwork && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/50 bg-amber-950/40 p-4 text-amber-100"><span>Ví đang không ở mạng Hardhat Local (chain 31337).</span><button type="button" onClick={switchToLocalNetwork} className={`${buttonClass} bg-amber-400 text-slate-950 hover:bg-amber-300`}>Chuyển mạng</button></div>}
        {notice && <p className="mb-5 rounded-lg border border-cyan-500/40 bg-cyan-950/40 p-4 text-cyan-100">{notice}</p>}
        {error && <p className="mb-5 rounded-lg border border-rose-500/50 bg-rose-950/40 p-4 text-rose-100">{error}</p>}
        <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]"><div className="rounded-2xl border border-slate-800 bg-gradient-to-br from-indigo-950 to-slate-900 p-6"><p className="mb-2 text-sm font-semibold uppercase tracking-widest text-cyan-400">Local demo</p><h2 className="text-3xl font-bold">Mint, list và mua NFT bằng test ETH.</h2><p className="mt-3 max-w-xl text-slate-300">Mọi giao dịch chạy trên Hardhat local. Nếu reset node, hãy deploy và export ABI/address lại trước khi mở trang.</p><div className="mt-5 flex flex-wrap gap-3 text-xs text-slate-400"><span className="rounded bg-slate-800 px-3 py-2">NFT: {shortenAddress(artNftAddress)}</span><span className="rounded bg-slate-800 px-3 py-2">Market: {shortenAddress(marketplaceAddress)}</span></div></div>
          <form onSubmit={handleMint} className="rounded-2xl border border-slate-800 bg-slate-900 p-6"><h2 className="text-xl font-bold">Tạo NFT</h2><p className="mt-1 text-sm text-slate-400">Nhập URL metadata JSON hoặc URI `ipfs://...`.</p><input value={metadataUri} onChange={(event) => setMetadataUri(event.target.value)} placeholder="ipfs://Qm..." className="mt-4 w-full rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-white placeholder:text-slate-500" /><button type="submit" disabled={!canTransact || isLoading} className={`${buttonClass} mt-3 w-full bg-indigo-500 text-white hover:bg-indigo-400`}>{isLoading ? "Đang xử lý…" : "Mint NFT"}</button></form></section>
        <section className="mt-10"><div className="mb-4 flex items-center justify-between gap-4"><div><h2 className="text-2xl font-bold">Marketplace</h2><p className="text-sm text-slate-400">{listings.length} NFT đang được niêm yết</p></div><button type="button" onClick={refreshArtworks} disabled={!isCorrectNetwork || isLoading} className={`${buttonClass} flex items-center gap-2 border border-slate-600 text-slate-200 hover:bg-slate-800`}><FiRefreshCw /> Làm mới</button></div>{listings.length ? <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{listings.map((artwork) => <ArtworkCard key={artwork.tokenId} artwork={artwork} account={currentAccount} disabled={!canTransact || isLoading} onBuy={buyArtwork} onCancel={cancelListing} onList={listArtwork} />)}</div> : <p className="rounded-xl border border-dashed border-slate-700 p-8 text-center text-slate-500">Chưa có NFT nào được đăng bán.</p>}</section>
        <section className="mt-10"><h2 className="text-2xl font-bold">Bộ sưu tập của tôi</h2><p className="mt-1 text-sm text-slate-400">Mint NFT trước, sau đó nhập giá và bấm “Đăng bán”.</p>{mine.length ? <div className="mt-4 grid gap-5 md:grid-cols-2 lg:grid-cols-3">{mine.map((artwork) => <ArtworkCard key={artwork.tokenId} artwork={artwork} account={currentAccount} disabled={!canTransact || isLoading} onBuy={buyArtwork} onCancel={cancelListing} onList={listArtwork} />)}</div> : <p className="mt-4 rounded-xl border border-dashed border-slate-700 p-8 text-center text-slate-500">Ví này chưa sở hữu NFT nào trên local chain.</p>}</section>
      </div>
    </main>
  );
};

export default App;
