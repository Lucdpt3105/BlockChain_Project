"use client";

import { useRouter } from "next/navigation";
import { useMarketplace } from "../../src/hooks";
import { CreateArtworkPanel } from "../../src/components";

export default function CreateArtworkPage() {
  const router = useRouter();
  const { currentAccount, isCorrectNetwork, contractsReady, isLoading, connectWallet, mintArtwork } = useMarketplace();

  return (
    <main className="content-width editorial-page create-page">
      <p className="section-index">DÀNH CHO NGHỆ SĨ</p>
      <h1>Đưa tác phẩm lên ArtMarket</h1>
      <p className="page-intro">Tải ảnh, tạo metadata và mint NFT trên mạng thử nghiệm.</p>
      <CreateArtworkPanel
        canTransact={Boolean(currentAccount && isCorrectNetwork && contractsReady)}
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
