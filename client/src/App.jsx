"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "./context/AuthContext";
import {
  CollectionSection,
  AssistantChat,
  CreateArtworkPanel,
  FeedbackBanner,
  Footer,
  Hero,
  Navbar,
} from "./components";
import { useMarketplace, useWalletBalance } from "./hooks";

const App = () => {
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
    notice,
    refreshArtworks,
    retrySync,
    switchToLocalNetwork,
  } = useMarketplace();

  const { balance } = useWalletBalance(currentAccount, chainId, artworks);
  const [showCreate, setShowCreate] = useState(false);
  const [tab, setTab] = useState("market");

  const mine = artworks.filter(
    (artwork) =>
      currentAccount && artwork.owner.toLowerCase() === currentAccount.toLowerCase()
  );
  const listings = artworks.filter((artwork) => artwork.active);
  const visible = tab === "market" ? listings : mine;
  const canTransact = Boolean(user?.walletAddress && currentAccount?.toLowerCase() === user.walletAddress.toLowerCase() && isCorrectNetwork && contractsReady);

  const openCreate = () => {
    if (!user) { router.push("/login?next=%2Fcreate"); return; }
    if (!user.walletAddress) { router.push("/profile/wallet?next=%2Fcreate"); return; }
    if (!currentAccount || currentAccount.toLowerCase() !== user.walletAddress.toLowerCase()) { connectWallet(); return; }
    setShowCreate(true);
  };
  const goTo = (next) => {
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
              canTransact={canTransact}
              currentAccount={currentAccount}
              isLoading={isLoading}
              onClose={() => setShowCreate(false)}
              onConnect={connectWallet}
              onMint={mintArtwork}
              onSuccess={() => {
                setTab("mine");
                setShowCreate(false);
              }}
            />
          )}

          <CollectionSection
            tab={tab}
            onTabChange={setTab}
            listings={listings}
            mine={mine}
            visible={visible}
            currentAccount={currentAccount}
            canTransact={canTransact}
            isLoading={isLoading}
            isRefreshing={isRefreshing}
            onRefresh={refreshArtworks}
            onBuy={buyArtwork}
            onCancel={cancelListing}
            onList={listArtwork}
            onConnect={connectWallet}
            onOpenCreate={openCreate}
          />
        </main>
      </div>

      <Footer />
      <AssistantChat />
    </div>
  );
};

export default App;
