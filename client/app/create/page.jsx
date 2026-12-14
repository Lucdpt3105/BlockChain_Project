"use client";

import { useRouter } from "next/navigation";
import { useMarketplace } from "../../src/hooks";
import { CreateArtworkPanel } from "../../src/components";
import { useAuth } from "../../src/context/AuthContext";
import Link from "next/link";

export default function CreateArtworkPage() {
  const router = useRouter();
  const { user, status } = useAuth();
  const { currentAccount, isCorrectNetwork, contractsReady, isLoading, connectWallet, mintArtwork } = useMarketplace();

  if (status === "loading") return <main className="content-width editorial-page">Đang tải tài khoản…</main>;
  if (!user) return <main className="content-width editorial-page"><h1>Đăng nhập để tạo NFT</h1><Link className="button primary" href="/login?next=%2Fcreate">Đăng nhập</Link></main>;
  if (!user.walletAddress) return <main className="content-width editorial-page"><h1>Liên kết ví để tạo NFT</h1><Link className="button primary" href="/profile/wallet?next=%2Fcreate">Liên kết MetaMask</Link></main>;
  const walletMatches = currentAccount?.toLowerCase() === user.walletAddress.toLowerCase();

  return (
    <main className="content-width editorial-page create-page">
      <p className="section-index">DÀNH CHO NGHỆ SĨ</p>
      <h1>Đưa tác phẩm lên ArtMarket</h1>
      <p className="page-intro">Tải ảnh, tạo metadata và mint NFT trên mạng thử nghiệm.</p>
      <CreateArtworkPanel
        canTransact={Boolean(walletMatches && isCorrectNetwork && contractsReady)}
        currentAccount={currentAccount}
        isLoading={isLoading}
        onClose={() => router.push("/")}
        onConnect={connectWallet}
        onMint={mintArtwork}
        onSuccess={() => router.push("/dashboard")}
      />
    </main>
  );
}
