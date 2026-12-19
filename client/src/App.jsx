"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { FiMessageCircle } from "react-icons/fi";
import { useRouter } from "next/navigation";
import { useAuth } from "./context/AuthContext";
import { CollectionSection } from "./components/CollectionSection";
import { FeedbackBanner } from "./components/FeedbackBanner";
import { Footer } from "./components/Footer";
import { Hero } from "./components/Hero";
import { Navbar } from "./components/Navbar";
import { useMarketplace, useWalletBalance } from "./hooks";

const AssistantChat = dynamic(() => import("./components/AssistantChat").then(module => module.AssistantChat), { loading: () => <aside className="assistant-widget" role="status">Đang mở trợ lý…</aside> });
const CreateArtworkPanel = dynamic(() => import("./components/CreateArtworkPanel").then(module => module.CreateArtworkPanel), { loading: () => <p role="status">Đang mở biểu mẫu…</p> });

const App = () => {
  const [chatLoaded, setChatLoaded] = useState(false);
  const router = useRouter();
  const { user } = useAuth();
  const {
    artworks,
    buyArtwork,
    cancelListing,
    chainId,
    connectWallet,
    contractsReady,
    currentAccount,
    error,
    isCorrectNetwork,
    isLoading,
    isRefreshing,
    listArtwork,
    mintArtwork,
    exhibitArtwork,
    notice,
    refreshArtworks,
    retrySync,
    switchToLocalNetwork,
  } = useMarketplace();

  useEffect(() => { refreshArtworks(); }, [refreshArtworks]);

  const { balance } = useWalletBalance(currentAccount, chainId, artworks);
  const [showCreate, setShowCreate] = useState(false);
  const [tab, setTab] = useState("market");

  const mine = artworks.filter(
    (artwork) => user && artwork.ownerId === user.id
  );
  const listings = artworks.filter((artwork) => artwork.active);
  const visible = tab === "market" ? listings : mine;
  const canTransact = Boolean(user?.walletAddress && currentAccount?.toLowerCase() === user.walletAddress.toLowerCase() && isCorrectNetwork && contractsReady);

  const openCreate = async () => {
    if (!user) { router.push("/login?next=%2Fcreate"); return; }
    setShowCreate(true);
  };
  const needAccess = async () => {
    if (!user) { router.push("/login?next=%2F%23collection"); return; }
    if (!user.walletAddress) { router.push("/profile/wallet?next=%2F%23collection"); return; }
    if (!currentAccount || currentAccount.toLowerCase() !== user.walletAddress.toLowerCase()) { await connectWallet(); return; }
    if (!isCorrectNetwork) switchToLocalNetwork();
  };
  const goTo = (next) => {
    if (next === "mine" && !user) { router.push("/login?next=%2Fdashboard%2Fcollection"); return; }
    setTab(next);
    document.getElementById("collection")?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  };

  return (
    <div className="app-shell">
      <div className="welcome-surface">
        <Navbar
          currentAccount={currentAccount}
          balance={balance}
          isCorrectNetwork={isCorrectNetwork}
          onConnect={connectWallet}
          onNavigate={goTo}
        />

        <main className="content-width">
          <Hero
            currentAccount={currentAccount}
            user={user}
            balance={balance}
            onOpenCreate={openCreate}
            onExplore={() => goTo("market")}
          />

          <FeedbackBanner
            contractsReady={contractsReady}
            currentAccount={currentAccount}
            isCorrectNetwork={isCorrectNetwork}
            isLoading={isLoading}
            notice={notice}
            error={error}
            onSwitchNetwork={switchToLocalNetwork}
            onRetrySync={retrySync}
          />

          {showCreate && (
            <CreateArtworkPanel
              canExhibit={Boolean(user)}
              canTransact={canTransact}
              currentAccount={currentAccount}
              walletAddress={user?.walletAddress}
              isCorrectNetwork={isCorrectNetwork}
              contractsReady={contractsReady}
              isLoading={isLoading}
              onClose={() => setShowCreate(false)}
              onConnect={connectWallet}
              onMint={mintArtwork}
              onExhibit={exhibitArtwork}
              onSuccess={() => {
                setTab("mine");
                setShowCreate(false);
              }}
            />
          )}

          <CollectionSection
            tab={tab}
            onTabChange={goTo}
            listings={listings}
            mine={mine}
            visible={visible}
            currentAccount={canTransact ? currentAccount : ""}
            user={user}
            canTransact={canTransact}
            contractsReady={contractsReady}
            isLoading={isLoading}
            isRefreshing={isRefreshing}
            onRefresh={refreshArtworks}
            onBuy={buyArtwork}
            onCancel={cancelListing}
            onList={listArtwork}
            onConnect={connectWallet}
            onOpenCreate={openCreate}
            onNeedAccess={needAccess}
            accessLabel={!contractsReady ? "Chưa sẵn sàng" : !user ? "Đăng nhập để mua" : !user.walletAddress ? "Liên kết ví để mua" : !currentAccount || currentAccount.toLowerCase() !== user.walletAddress.toLowerCase() ? "Kết nối ví để mua" : !isCorrectNetwork ? "Chuyển mạng để mua" : "Mua NFT"}
          />
        </main>
      </div>

      <Footer />
      {chatLoaded ? <AssistantChat initialOpen /> : <aside className="assistant-widget"><button type="button" className="assistant-launcher" aria-label="Mở trợ lý" onClick={() => setChatLoaded(true)}><FiMessageCircle /><span>Hỏi trợ lý</span></button></aside>}
    </div>
  );
};

export default App;
