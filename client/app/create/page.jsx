"use client";

import { useRouter } from "next/navigation";
import { useMarketplace } from "../../src/hooks";
import { CreateArtworkPanel } from "../../src/components";
import { useAuth } from "../../src/context/AuthContext";
import Link from "next/link";

export default function CreateArtworkPage() {
  const router = useRouter();
  const { user, status } = useAuth();
  const { currentAccount, isCorrectNetwork, contractsReady, isLoading, connectWallet, mintArtwork, exhibitArtwork } = useMarketplace();

  if (status === "loading") return <main className="content-width editorial-page">Đang tải tài khoản…</main>;
  if (!user) return <main className="content-width editorial-page"><h1>Đăng nhập để đăng tác phẩm</h1><Link className="button primary" href="/login?next=%2Fcreate">Đăng nhập</Link></main>;
  const walletMatches = Boolean(user.walletAddress && currentAccount?.toLowerCase() === user.walletAddress.toLowerCase());

  return (
    <main className="content-width editorial-page create-page">
      <p className="section-index">DÀNH CHO NGHỆ SĨ</p>
      <h1>Đưa tác phẩm lên ArtMarket</h1>
      <p className="page-intro">Trưng bày ảnh miễn phí hoặc tạo NFT trên mạng thử nghiệm.</p>
      <CreateArtworkPanel
        canExhibit={true}
        canTransact={Boolean(walletMatches && isCorrectNetwork && contractsReady)}
        currentAccount={currentAccount}
        walletAddress={user.walletAddress}
        isCorrectNetwork={isCorrectNetwork}
        contractsReady={contractsReady}
        isLoading={isLoading}
        onClose={() => router.push("/")}
        onConnect={connectWallet}
        onMint={mintArtwork}
        onExhibit={exhibitArtwork}
        onSuccess={() => router.push("/dashboard")}
      />
    </main>
  );
}
