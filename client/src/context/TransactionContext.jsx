import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ethers } from "ethers";
import artNft from "../contracts/ArtNFT.json";
import marketplace from "../contracts/ArtMarketplace.json";
import { api } from "../utils/api";
import { refreshWalletSession, verifyWalletSignature } from "../../app/actions/auth";

export const TransactionContext = React.createContext();
const CHAIN_ID = artNft.chainId;
const messageFor = (address, nonce) => `${window.location.host} wants you to sign in with your Ethereum account:\n${ethers.utils.getAddress(address)}\n\nSign in to ArtMarket.\n\nURI: ${window.location.origin}\nVersion: 1\nChain ID: ${CHAIN_ID}\nNonce: ${nonce}\nIssued At: ${new Date().toISOString()}`;
const errorMessage = e => e?.code === 4001 || e?.code === "ACTION_REJECTED" ? "Bạn đã từ chối yêu cầu trong ví." : e?.reason || e?.data?.message || e?.message || "Không thể hoàn tất. Hãy thử lại.";
const PENDING_KEY = "artmarket.pendingSync";

export const TransactionsProvider = ({ children }) => {
  const [currentAccount, setCurrentAccount] = useState("");
  const [chainId, setChainId] = useState(null);
  const [artworks, setArtworks] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const session = useRef(null);
  const busy = useRef(false);
  const accountRef = useRef("");
  const isCorrectNetwork = chainId === CHAIN_ID;
  const contractsReady = ethers.utils.isAddress(artNft.address) && ethers.utils.isAddress(marketplace.address);
  const getProvider = useCallback(() => {
    if (!window.ethereum) throw new Error("Hãy cài MetaMask để kết nối ví.");
    return new ethers.providers.Web3Provider(window.ethereum, "any");
  }, []);
  const getContracts = useCallback(() => {
    const signer = getProvider().getSigner();
    return { nft: new ethers.Contract(artNft.address, artNft.abi, signer), market: new ethers.Contract(marketplace.address, marketplace.abi, signer) };
  }, [getProvider]);
  const refreshArtworks = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const data = await api("/artworks");
      setArtworks(data.artworks.map(item => ({ ...item, owner: item.owner.walletAddress, seller: item.owner.walletAddress, active: item.status === "LISTED", metadataUri: item.metadataIpfsCid })));
      setError("");
    } catch (e) { setError(errorMessage(e)); } finally { setIsRefreshing(false); }
  }, []);
  const ensureAuthorizedAccount = useCallback(async (provider) => {
    let accounts = await provider.send("eth_accounts", []);
    if (!accounts?.length) {
      accounts = await provider.send("eth_requestAccounts", []);
    }
    const active = accounts[0]?.toLowerCase() || "";
    if (!active) throw new Error("Chưa có tài khoản ví được kết nối.");
    accountRef.current = active;
    setCurrentAccount(active);
    return active;
  }, []);
  const authenticate = useCallback(async () => {
    const provider = getProvider();
    const address = await ensureAuthorizedAccount(provider);
    const network = await provider.getNetwork();
    if (network.chainId !== CHAIN_ID) throw new Error("Hãy chuyển đúng mạng trước khi tiếp tục.");
    if (session.current?.address === address && session.current.expires > Date.now()) return session.current.token;
    const refreshed = await refreshWalletSession();
    if (refreshed.success && refreshed.user?.walletAddress?.toLowerCase() === address) {
      session.current = { address, token: refreshed.token, expires: Date.now() + 14 * 60 * 1000 };
      return refreshed.token;
    }
    const { nonce } = await api("/auth/nonce");
    const message = messageFor(address, nonce);
    setNotice("Ký thông điệp để đăng nhập · Không mất phí.");
    const signature = await provider.getSigner().signMessage(message);
    const data = await verifyWalletSignature({ message, signature });
    if (!data.success) throw new Error(data.error || "Không thể xác thực chữ ký ví.");
    if (accountRef.current !== address) throw new Error("Ví đã thay đổi. Hãy thử lại.");
    session.current = { address, token: data.token, expires: Date.now() + 14 * 60 * 1000 };
    return data.token;
  }, [ensureAuthorizedAccount, getProvider]);
  const syncReceipt = useCallback(async (id, txHash, kind, token) => {
    const pending = { id, txHash, kind, address: accountRef.current };
    localStorage.setItem(PENDING_KEY, JSON.stringify(pending));
    try {
      await api(`/artworks/${id}/${kind}`, { method: "POST", token, body: { txHash } });
      localStorage.removeItem(PENDING_KEY);
    } catch (e) { throw new Error(`Giao dịch đã được xác nhận nhưng chưa đồng bộ. Bấm “Đồng bộ lại”, không gửi giao dịch lần nữa. ${errorMessage(e)}`); }
  }, []);
  const run = useCallback(async operation => {
    if (busy.current) return false;
    busy.current = true; setIsLoading(true); setError("");
    try {
      if (localStorage.getItem(PENDING_KEY)) throw new Error("Còn giao dịch chờ đồng bộ. Bấm “Đồng bộ lại” trước khi tiếp tục.");
      const token = await authenticate();
      await operation(token);
      await refreshArtworks();
      setNotice("Đã hoàn tất và đồng bộ.");
      return true;
    } catch (e) { setError(errorMessage(e)); return false; } finally { busy.current = false; setIsLoading(false); }
  }, [authenticate, refreshArtworks]);
  const retrySync = useCallback(async () => {
    if (busy.current) return;
    const pending = JSON.parse(localStorage.getItem(PENDING_KEY) || "null");
    if (!pending) { await refreshArtworks(); return; }
    busy.current = true; setIsLoading(true);
    try {
      await ensureAuthorizedAccount(getProvider());
      if (pending.address !== accountRef.current) throw new Error("Kết nối lại ví đã gửi giao dịch để đồng bộ.");
      const token = await authenticate();
      await syncReceipt(pending.id, pending.txHash, pending.kind, token);
      await refreshArtworks(); setNotice("Đã đồng bộ giao dịch."); setError("");
    } catch (e) { setError(errorMessage(e)); } finally { busy.current = false; setIsLoading(false); }
  }, [authenticate, ensureAuthorizedAccount, getProvider, refreshArtworks, syncReceipt]);
  const connectWallet = useCallback(async () => {
    try {
      const provider = getProvider();
      const accounts = await provider.send("eth_requestAccounts", []);
      accountRef.current = accounts[0]?.toLowerCase() || "";
      setCurrentAccount(accountRef.current);
      setChainId((await provider.getNetwork()).chainId);
      if ((await provider.getNetwork()).chainId === CHAIN_ID) { await authenticate(); setNotice("Đã đăng nhập ví."); }
    } catch (e) { setError(errorMessage(e)); }
  }, [authenticate, getProvider]);
  const signInWithWallet = useCallback(async (intent, username) => {
    const provider = getProvider();
    const address = await ensureAuthorizedAccount(provider);
    const network = await provider.getNetwork();
    setChainId(network.chainId);
    if (network.chainId !== CHAIN_ID) throw new Error("Hãy chuyển đúng mạng trước khi tiếp tục.");
    const { nonce } = await api("/auth/nonce");
    const message = messageFor(address, nonce);
    const signature = await provider.getSigner().signMessage(message);
    const result = await verifyWalletSignature({ message, signature, intent, username });
    if (!result.success) throw new Error(result.error || "Không thể xác thực ví.");
    if (accountRef.current !== address) throw new Error("Ví đã thay đổi. Hãy thử lại.");
    session.current = { address, token: result.token, expires: Date.now() + 14 * 60 * 1000 };
    setNotice(intent === "register" ? "Đã tạo tài khoản." : "Đã đăng nhập.");
    return result.user;
  }, [ensureAuthorizedAccount, getProvider]);
  const switchToLocalNetwork = useCallback(async () => {
    try {
      await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: ethers.utils.hexValue(CHAIN_ID) }] });
    } catch (e) {
      if (e.code === 4902 && CHAIN_ID === 31337) {
        try { await window.ethereum.request({ method: "wallet_addEthereumChain", params: [{ chainId: "0x7a69", chainName: "Hardhat Local", rpcUrls: ["http://127.0.0.1:8545"], nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 } }] }); }
        catch (addError) { setError(errorMessage(addError)); }
      } else setError(errorMessage(e));
    }
  }, []);
  const mintArtwork = useCallback(form => run(async token => {
    const { nft } = getContracts();
    setNotice("Đang tải ảnh và chuẩn bị metadata…");
    const prepared = await api("/artworks/upload", { method: "POST", token, body: form });
    setNotice("Xác nhận tạo NFT trong ví…");
    const transaction = await nft.mintArtwork(accountRef.current, prepared.metadataUri);
    // Save immediately after submission so reload/temporary API failures can recover.
    localStorage.setItem(PENDING_KEY, JSON.stringify({ id: prepared.artwork.id, txHash: transaction.hash, kind: "confirm-mint", address: accountRef.current }));
    setNotice("Đang chờ blockchain xác nhận…");
    const receipt = await transaction.wait();
    await syncReceipt(prepared.artwork.id, receipt.transactionHash, "confirm-mint", token);
  }), [getContracts, run, syncReceipt]);
  const marketTransaction = useCallback((tokenId, action, price) => run(async token => {
    const item = artworks.find(a => a.tokenId === tokenId);
    if (!item) throw new Error("Không tìm thấy tác phẩm. Hãy làm mới.");
    const { nft, market } = getContracts();
    if (action === "list") {
      if (!price || ethers.utils.parseEther(price).lte(0)) throw new Error("Giá bán phải lớn hơn 0 ETH.");
      setNotice("Xác nhận cấp quyền NFT trong ví…");
      await (await nft.approve(marketplace.address, tokenId)).wait();
    }
    setNotice("Xác nhận giao dịch trong ví…");
    const transaction = action === "list" ? await market.listItem(artNft.address, tokenId, ethers.utils.parseEther(price)) : action === "buy" ? await market.buyItem(artNft.address, tokenId, { value: ethers.utils.parseEther(price) }) : await market.cancelListing(artNft.address, tokenId);
    localStorage.setItem(PENDING_KEY, JSON.stringify({ id: item.id, txHash: transaction.hash, kind: "sync", address: accountRef.current }));
    const receipt = await transaction.wait();
    await syncReceipt(item.id, receipt.transactionHash, "sync", token);
  }), [artworks, getContracts, run, syncReceipt]);
  const updateProfile = useCallback(async profile => {
    const token = await authenticate();
    return api("/users/profile", { method: "PUT", token, body: profile });
  }, [authenticate]);
  useEffect(() => {
    refreshArtworks();
    if (!window.ethereum) return undefined;
    const accountsChanged = accounts => { accountRef.current = accounts[0]?.toLowerCase() || ""; setCurrentAccount(accountRef.current); session.current = null; setNotice(""); };
    const chainChanged = value => { setChainId(Number(value)); session.current = null; };
    getProvider().send("eth_accounts", []).then(accountsChanged).catch(e => setError(errorMessage(e)));
    getProvider().getNetwork().then(network => setChainId(network.chainId)).catch(e => setError(errorMessage(e)));
    window.ethereum.on("accountsChanged", accountsChanged);
    window.ethereum.on("chainChanged", chainChanged);
    return () => { window.ethereum.removeListener("accountsChanged", accountsChanged); window.ethereum.removeListener("chainChanged", chainChanged); };
  }, [getProvider, refreshArtworks]);
  const value = useMemo(() => ({ artworks, currentAccount, chainId, contractsReady, isCorrectNetwork, isLoading, isRefreshing, notice, error, connectWallet, signInWithWallet, switchToLocalNetwork, refreshArtworks, mintArtwork, retrySync, updateProfile,
    listArtwork: (id, price) => marketTransaction(id, "list", price), buyArtwork: (id, price) => marketTransaction(id, "buy", price), cancelListing: id => marketTransaction(id, "cancel"),
  }), [artworks, currentAccount, chainId, contractsReady, isCorrectNetwork, isLoading, isRefreshing, notice, error, connectWallet, signInWithWallet, switchToLocalNetwork, refreshArtworks, mintArtwork, retrySync, updateProfile, marketTransaction]);
  return <TransactionContext.Provider value={value}>{children}</TransactionContext.Provider>;
};
