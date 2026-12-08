import React from "react";
import { FiArrowUpRight, FiBox, FiRefreshCw } from "react-icons/fi";
import { ArtworkCard } from "./ArtworkCard";

export const CollectionSection = ({
  tab,
  onTabChange,
  listings,
  mine,
  visible,
  currentAccount,
  canTransact,
  isLoading,
  isRefreshing,
  onRefresh,
  onBuy,
  onCancel,
  onList,
  onConnect,
  onOpenCreate,
}) => (
  <section className="collection" id="collection" aria-labelledby="collection-title">
    <div className="collection-heading">
      <div>
        <span className="section-index">Bộ sưu tập</span>
        <h2 id="collection-title">
          {tab === "market" ? "Khám phá tác phẩm" : "Không gian của tôi"}
        </h2>
      </div>
      <button
        type="button"
        onClick={onRefresh}
        disabled={isRefreshing || isLoading}
        className="icon-button"
        aria-label="Làm mới tác phẩm"
      >
        <FiRefreshCw className={isRefreshing || isLoading ? "loading-icon" : ""} />
      </button>
    </div>

    <div className="collection-tabs" role="group" aria-label="Chọn bộ sưu tập">
      <button
        type="button"
        aria-pressed={tab === "market"}
        onClick={() => onTabChange("market")}
      >
        Đang bán <span>{listings.length}</span>
      </button>
      <button
        type="button"
        aria-pressed={tab === "mine"}
        onClick={() => onTabChange("mine")}
      >
        Của tôi <span>{mine.length}</span>
      </button>
    </div>

    {visible.length ? (
      <div className="artwork-grid">
        {visible.map((artwork) => (
          <ArtworkCard
            key={artwork.tokenId}
            artwork={artwork}
            account={currentAccount}
            disabled={!canTransact || isLoading}
            onBuy={onBuy}
            onCancel={onCancel}
            onList={onList}
          />
        ))}
      </div>
    ) : (
      <div className="empty-state">
        <span className="empty-icon">
          <FiBox />
        </span>
        <h3>
          {tab === "mine" && !currentAccount
            ? "Bộ sưu tập bắt đầu từ ví của bạn."
            : "Chưa có tác phẩm ở đây."}
        </h3>
        <p>
          {tab === "mine" && !currentAccount
            ? "Kết nối ví để xem NFT đã sở hữu."
            : "Tác phẩm mới sẽ xuất hiện tại đây."}
        </p>
        <button
          type="button"
          className="button secondary"
          onClick={tab === "mine" && !currentAccount ? onConnect : onOpenCreate}
        >
          {tab === "mine" && !currentAccount ? "Kết nối ví" : "Tạo NFT đầu tiên"}
          <FiArrowUpRight />
        </button>
      </div>
    )}
  </section>
);
