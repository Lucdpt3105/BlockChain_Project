import React from "react";
import { networkName } from "../utils/network";

export const FeedbackBanner = ({
  contractsReady,
  currentAccount,
  isCorrectNetwork,
  isLoading,
  notice,
  error,
  onSwitchNetwork,
  onRetrySync,
}) => (
  <div className="feedback" aria-live="polite">
    {!contractsReady && (
      <p className="message error" role="alert">
        Chưa cấu hình contract. Cần deploy và xuất lại địa chỉ.
      </p>
    )}
    {currentAccount && !isCorrectNetwork && (
      <div className="message warning">
        <span>Hãy chuyển sang {networkName} để giao dịch.</span>
        <button type="button" className="button secondary" onClick={onSwitchNetwork}>
          Chuyển mạng
        </button>
      </div>
    )}
    {notice && (
      <p className="message" role="status">
        {notice}
      </p>
    )}
    {error && (
      <div className="message error" role="alert">
        <span>{error}</span>
        <button
          type="button"
          className="button secondary"
          disabled={isLoading}
          onClick={onRetrySync}
        >
          Đồng bộ lại
        </button>
      </div>
    )}
  </div>
);
