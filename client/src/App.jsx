"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "./context/AuthContext";
import {

  AssistantChat,
  FeedbackBanner,
  Footer,
  Hero,
  Navbar,
} from "./components";
import { useMarketplace, useWalletBalance } from "./hooks";
import HomeExplore from "./components/HomeExplore";

const App = ({ initialExplore }) => {
  const router = useRouter();
  const { user } = useAuth();
  const {
    artworks,
    chainId,
    connectWallet,
    contractsReady,
    currentAccount,
    error,
    isCorrectNetwork,
    isLoading,
    notice,
    retrySync,
    switchToLocalNetwork,
  } = useMarketplace();

  const { balance } = useWalletBalance(currentAccount, chainId, artworks);




  const openCreate = async () => {
    if (!user) { router.push("/login?next=%2Fcreate"); return; }
    if (!user.walletAddress) { router.push("/profile/wallet?next=%2Fcreate"); return; }
    if (!currentAccount || currentAccount.toLowerCase() !== user.walletAddress.toLowerCase()) {
      const connected = await connectWallet();
      if (connected !== user.walletAddress.toLowerCase()) return;
    }
    router.push("/create");
  };
  const goTo = (next) => {
    if (next === "mine" && !user) { router.push("/login?next=%2Fdashboard%2Fcollection"); return; }
    window.history.replaceState(null, "", "/#explore");
    document.getElementById("explore")?.scrollIntoView({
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
          <HomeExplore initialData={initialExplore} />
        </main>
      </div>

      <Footer />
      <AssistantChat />
    </div>
  );
};

export default App;
