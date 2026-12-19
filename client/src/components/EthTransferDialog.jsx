"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ethers } from "ethers";
import { AlertCircle, ArrowDown, CheckCircle2, ExternalLink, Loader2, Send, Wallet } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { getMetaMaskProvider } from "../utils/metamaskProvider";
import { readTransferWallet, sendSepoliaEth, SEPOLIA_CHAIN_HEX, SEPOLIA_CHAIN_ID, sepoliaTransactionUrl, transferError, validateTransfer } from "../utils/ethTransfer";

export default function EthTransferDialog({ open, onOpenChange, onBalanceChange, onCloseAutoFocus }) {
  const [wallet, setWallet] = useState({ address: "", chainId: null, balance: null });
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("0.005");
  const [phase, setPhase] = useState("idle");
  const [hash, setHash] = useState("");
  const [submittedWallet, setSubmittedWallet] = useState(null);
  const [error, setError] = useState("");
  const [walletBusy, setWalletBusy] = useState(false);
  const busy = useRef(false);
  const snapshotVersion = useRef(0);
  const pending = phase === "confirming" || phase === "pending";
  const locked = pending || Boolean(hash);

  const refreshWallet = useCallback(async () => {
    const version = ++snapshotVersion.current;
    const injected = getMetaMaskProvider();
    if (!injected) { setWallet({ address: "", chainId: null, balance: null }); return; }
    try {
      const next = await readTransferWallet(injected);
      if (version === snapshotVersion.current) setWallet(next);
    } catch { if (version === snapshotVersion.current) setWallet({ address: "", chainId: null, balance: null }); }
  }, []);

  useEffect(() => {
    if (!open) return;
    refreshWallet();
    const injected = getMetaMaskProvider();
    injected?.on?.("accountsChanged", refreshWallet);
    injected?.on?.("chainChanged", refreshWallet);
    return () => { snapshotVersion.current++; injected?.removeListener?.("accountsChanged", refreshWallet); injected?.removeListener?.("chainChanged", refreshWallet); };
  }, [open, refreshWallet]);

  // Keep monitoring even if the dialog is closed. A hash alone is never success.
  useEffect(() => {
    if (!hash || phase !== "pending") return;
    let stopped = false;
    let timer;
    const poll = async () => {
      try {
        const injected = getMetaMaskProvider();
        if (!injected || Number(await injected.request({ method: "eth_chainId" })) !== SEPOLIA_CHAIN_ID) throw new Error("Chuyển ví về Sepolia để tiếp tục cập nhật giao dịch.");
        const receipt = await injected.request({ method: "eth_getTransactionReceipt", params: [hash] });
        if (stopped) return;
        setError("");
        if (receipt) {
          if (Number(receipt.status) === 1) {
            setPhase("success"); refreshWallet(); onBalanceChange?.();
            if (submittedWallet?.address) {
              injected.request({ method: "eth_getBalance", params: [submittedWallet.address, "latest"] })
                .then(balance => setSubmittedWallet(previous => previous ? { ...previous, balance } : previous)).catch(() => {});
            }
          }
          else { setPhase("failed"); setError("Giao dịch thất bại trên mạng. Phí gas có thể đã được tính."); }
          return;
        }
      } catch (cause) {
        if (!stopped) setError(`${transferError(cause)} Giao dịch đã gửi; xem Etherscan trước khi thao tác tiếp.`);
      }
      if (!stopped) timer = setTimeout(poll, 3000);
    };
    poll();
    return () => { stopped = true; clearTimeout(timer); };
  }, [hash, phase, refreshWallet, onBalanceChange, submittedWallet?.address]);

  const walletAction = async action => {
    if (busy.current) return;
    busy.current = true; setWalletBusy(true); setError("");
    try {
      const injected = getMetaMaskProvider();
      if (!injected) throw new Error("Không tìm thấy MetaMask. Hãy cài hoặc mở tiện ích MetaMask.");
      await action(injected);
      await refreshWallet();
    } catch (cause) { setError(transferError(cause)); }
    finally { busy.current = false; setWalletBusy(false); }
  };

  const submit = async event => {
    event.preventDefault();
    if (busy.current || locked) return;
    setError("");
    try { validateTransfer(recipient, amount); }
    catch (cause) { setError(transferError(cause)); return; }
    busy.current = true; setSubmittedWallet(wallet); setPhase("confirming");
    try {
      const injected = getMetaMaskProvider();
      if (!injected) throw new Error("Không tìm thấy MetaMask.");
      const transactionHash = await sendSepoliaEth(injected, { sender: wallet.address, recipient, amount });
      setHash(transactionHash); setPhase("pending");
    } catch (cause) { setError(transferError(cause)); setPhase("idle"); setSubmittedWallet(null); refreshWallet(); }
    finally { busy.current = false; }
  };

  const displayWallet = locked && submittedWallet ? submittedWallet : wallet;
  const sameAddress = displayWallet.address && recipient.trim().toLowerCase() === displayWallet.address.toLowerCase();
  const onSepolia = wallet.chainId === SEPOLIA_CHAIN_ID;
  const balance = displayWallet.balance === null ? "…" : ethers.utils.formatEther(displayWallet.balance);

  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="eth-transfer-dialog" onCloseAutoFocus={onCloseAutoFocus}>
    <div className="eth-transfer-heading"><span className="eth-transfer-icon"><Send size={22} /></span><div><DialogTitle>Chuyển ETH</DialogTitle><DialogDescription>Gửi ETH thử nghiệm giữa các ví trên Sepolia.</DialogDescription></div></div>
    <form onSubmit={submit} className="eth-transfer-form" noValidate>
      <div className="eth-transfer-field"><label htmlFor="eth-sender"><Wallet size={15} /> Từ ví (Sender)</label><div className="eth-sender"><output id="eth-sender">{displayWallet.address || "Chưa kết nối ví"}</output><span>{displayWallet.address ? `${balance} ${displayWallet.chainId === SEPOLIA_CHAIN_ID ? "SepoliaETH" : "ETH"}` : "MetaMask"}</span></div></div>
      {!wallet.address ? <button className="eth-wallet-action" type="button" disabled={walletBusy || phase === "confirming"} onClick={() => walletAction(injected => injected.request({ method: "eth_requestAccounts" }))}>{walletBusy ? "Đang kết nối…" : "Kết nối MetaMask"}</button> : !onSepolia && <button className="eth-wallet-action" type="button" disabled={walletBusy || phase === "confirming"} onClick={() => walletAction(injected => injected.request({ method: "wallet_switchEthereumChain", params: [{ chainId: SEPOLIA_CHAIN_HEX }] }))}>Chuyển sang Sepolia</button>}
      <div className="eth-transfer-divider" aria-hidden="true"><ArrowDown size={16} /></div>
      <div className="eth-transfer-field"><label htmlFor="eth-recipient">Đến ví (Recipient)</label><input id="eth-recipient" value={recipient} onChange={event => { setRecipient(event.target.value); setError(""); }} disabled={locked} placeholder="Dán địa chỉ ví nhận 0x…" autoComplete="off" spellCheck={false} maxLength={100} aria-describedby={sameAddress ? "eth-self-warning" : undefined} />{sameAddress && <p className="eth-self-warning" id="eth-self-warning"><AlertCircle size={14} /> Địa chỉ nhận trùng ví gửi; bạn vẫn sẽ mất phí gas.</p>}</div>
      <div className="eth-transfer-field"><label htmlFor="eth-amount">Số lượng (ETH)</label><div className="eth-amount-input"><input id="eth-amount" value={amount} onChange={event => { setAmount(event.target.value); setError(""); }} disabled={locked} inputMode="decimal" autoComplete="off" placeholder="0.005" maxLength={80} /><span>ETH</span></div><div className="eth-quick-amounts">{["0.002", "0.005", "0.01"].map(value => <button key={value} type="button" disabled={locked} aria-pressed={amount === value} onClick={() => { setAmount(value); setError(""); }}>{value}</button>)}</div></div>
      {phase !== "idle" && <div className={`eth-transfer-status is-${phase}`} role="status">{phase === "success" ? <CheckCircle2 size={18} /> : phase === "failed" ? <AlertCircle size={18} /> : <Loader2 size={18} className="eth-spin" />}<span>{phase === "confirming" ? "Đang chờ xác nhận trong MetaMask" : phase === "pending" ? "Đang xử lý trên mạng" : phase === "success" ? "Thành công" : "Giao dịch thất bại"}</span></div>}
      {hash && <a className="eth-explorer-link" href={sepoliaTransactionUrl(hash)} target="_blank" rel="noreferrer">Xem giao dịch trên Etherscan Sepolia <ExternalLink size={14} /></a>}
      {error && <p className="eth-transfer-error" role="alert">{error}</p>}
      {phase === "success" || phase === "failed" ? <button className="eth-send-button" type="button" onClick={() => { setHash(""); setSubmittedWallet(null); setPhase("idle"); setError(""); setRecipient(""); refreshWallet(); }}>Giao dịch mới</button> : <button className="eth-send-button" type="submit" disabled={pending || walletBusy || !wallet.address || !onSepolia || !recipient.trim() || !amount.trim()}>{pending ? <Loader2 size={17} className="eth-spin" /> : <Send size={17} />}{phase === "confirming" ? "Chờ MetaMask…" : phase === "pending" ? "Đang xử lý…" : "Gửi ETH"}</button>}
      <p className="eth-transfer-note">Phí gas được trả riêng bởi ví gửi. Kiểm tra địa chỉ, số lượng và phí trong MetaMask.</p>
    </form>
  </DialogContent></Dialog>;
}
