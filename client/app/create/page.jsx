"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useMarketplace } from "../../src/hooks";
import { CreateArtworkPanel } from "../../src/components";
import { useAuth } from "../../src/context/AuthContext";
import { Navbar } from "../../src/components/Navbar";
import MintProgressModal from "../../src/components/MintProgressModal";

export default function CreateArtworkPage() {
  const router = useRouter();
  const { user, status } = useAuth();
  const { currentAccount, isCorrectNetwork, contractsReady, isLoading, connectWallet, mintArtwork, mintProgress, dismissMintProgress, error, retrySync } = useMarketplace();
  if (status === "loading") return <main className="content-width creator-page">Đang tải tài khoản...</main>;
  if (!user) return <main className="content-width creator-page"><h1>Đăng nhập để tạo NFT</h1><Link className="button primary" href="/login?next=%2Fcreate">Đăng nhập</Link></main>;
  if (!user.walletAddress) return <main className="content-width creator-page"><h1>Liên kết ví để tạo NFT</h1><Link className="button primary" href="/profile/wallet?next=%2Fcreate">Liên kết MetaMask</Link></main>;
  const walletMatches = currentAccount?.toLowerCase() === user.walletAddress.toLowerCase();
  return <><Navbar currentAccount={currentAccount} onNavigate={() => router.push("/#explore")} /><main className="content-width creator-page"><nav className="nft-breadcrumb"><Link href="/dashboard/collection">NFT của tôi</Link><span>›</span><span>Tạo NFT mới</span></nav><p className="section-index">KRYPT / CREATOR STUDIO</p><h1>Tạo tác phẩm mới</h1><p className="page-intro">Biến tác phẩm sáng tạo của bạn thành tài sản số trên Blockchain.</p><CreateArtworkPanel canTransact={Boolean(walletMatches && isCorrectNetwork && contractsReady)} currentAccount={currentAccount} isLoading={isLoading} onConnect={connectWallet} onMint={mintArtwork} onSuccess={() => {}} /></main><MintProgressModal progress={mintProgress} error={error} onRetrySync={retrySync} onClose={dismissMintProgress} /></>;
}
