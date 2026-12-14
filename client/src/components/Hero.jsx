import React from "react";
import { FiArrowDown, FiArrowUpRight, FiPlus } from "react-icons/fi";
import { SiEthereum } from "react-icons/si";
import { shortenAddress } from "../utils/shortenAddress";
import { networkName } from "../utils/network";

export const Hero = ({ currentAccount, user, balance, onOpenCreate, onExplore }) => (
  <section className="hero" aria-labelledby="hero-title">
    <div className="hero-copy">
      <span className="network-label">Ethereum · {networkName}</span>
      <h1 id="hero-title">
        Nghệ thuật.
        <br />
        <span>Theo cách của bạn.</span>
      </h1>
      <p>Sưu tầm, sở hữu và trao đổi NFT.</p>
      <div className="hero-actions">
        <button type="button" onClick={onOpenCreate} className="button primary">
          Tạo NFT <FiPlus />
        </button>
        <button type="button" onClick={onExplore} className="button quiet">
          Khám phá <FiArrowDown />
        </button>
      </div>
      <div className="hero-footnote">
        <SiEthereum />
        <span>Chạy trên mạng thử nghiệm · Không dùng ETH thật</span>
      </div>
    </div>

    <div className="wallet-stage">
      <div className="wallet-art">
        <div className="wallet-art-top">
          <span className="eth-ring">
            <SiEthereum />
          </span>
          <span>{user?.walletAddress && currentAccount?.toLowerCase() === user.walletAddress.toLowerCase() && balance ? `${balance} ETH` : "KRYPT / DIGITAL ART"}</span>
        </div>
        <div className="wallet-art-bottom">
          <span>{user?.walletAddress ? shortenAddress(user.walletAddress) : "NGHỆ THUẬT · QUYỀN SỞ HỮU"}</span>
          <div>
            <strong>Không gian sở hữu.</strong>
            <FiArrowUpRight />
          </div>
        </div>
      </div>
      <div className="wallet-caption">
        <span>01 / Ethereum</span>
        <span>Nghệ thuật × Blockchain</span>
      </div>
    </div>
  </section>
);
