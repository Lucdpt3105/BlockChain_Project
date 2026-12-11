import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ethers } from "ethers";
import artNft from "../contracts/ArtNFT.json";
import marketplace from "../contracts/ArtMarketplace.json";
import { api } from "../utils/api";
import { createLinkChallenge, linkWalletSignature, verifyWalletSignature } from "../../app/actions/auth";
import { useAuth } from "./AuthContext";

export const TransactionContext = React.createContext();
const CHAIN_ID = artNft.chainId;
const messageFor = (address, nonce) => `${window.location.host} wants you to sign in with your Ethereum account:\n${ethers.utils.getAddress(address)}\n\nXác thực tài khoản KRYPT bằng chữ ký ví.\n\nURI: ${window.location.origin}\nVersion: 1\nChain ID: ${CHAIN_ID}\nNonce: ${nonce}\nIssued At: ${new Date().toISOString()}`;
const errorMessage = e => {
  const code = e?.code ?? e?.error?.code ?? e?.data?.code;
  if (code === 4001 || code === "ACTION_REJECTED") return "Bạn đã từ chối yêu cầu trong MetaMask.";
  if (code === 4100) return "MetaMask chưa cấp quyền cho tài khoản này. Hãy mở ví và cho phép kết nối.";
  if (code === -32002) return "MetaMask đang có yêu cầu chờ xử lý. Hãy mở ví để xác nhận hoặc hủy yêu cầu đó.";
  if (code === 4900 || code === 4901) return "MetaMask chưa kết nối được mạng. Hãy kiểm tra ví và thử lại.";
  if (/locked|unlock/i.test(e?.message || "")) return "MetaMask đang khóa. Hãy mở khóa ví rồi thử lại.";
  if (/not been authorized|unauthorized/i.test(e?.message || "")) return "MetaMask chưa cấp quyền cho tài khoản hoặc thao tác này. Hãy mở ví, chọn đúng tài khoản rồi cho phép yêu cầu.";
  return e?.reason || e?.data?.message || e?.message || "Không thể hoàn tất. Hãy thử lại.";
};
const PENDING_KEY = "artmarket.pendingSync";

export const TransactionsProvider = ({ children }) => {
  const { user, acceptSession, getAccessToken, setUser, status } = useAuth();
  const [currentAccount, setCurrentAccount] = useState("");
  const [chainId, setChainId] = useState(null);
  const [artworks, setArtworks] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const busy = useRef(false);
  const accountRef = useRef("");
  const isCorrectNetwork = chainId === CHAIN_ID;
  const contractsReady = ethers.utils.isAddress(artNft.address) && ethers.utils.isAddress(marketplace.address);
  const getProvider = useCallback(() => {
    if (!window.ethereum) throw new Error("Hãy cài MetaMask để kết nối ví.");
    return new ethers.providers.Web3Provider(window.ethereum, "any");
  }, []);
  const getContracts = useCallback(() => {
    const signer = getProvider().getSigner(accountRef.current);
    return { nft: new ethers.Contract(artNft.address, artNft.abi, signer), market: new ethers.Contract(marketplace.address, marketplace.abi, signer) };
  }, [getProvider]);
  const refreshArtworks = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const data = await api("/artworks");
      setArtworks(data.artworks.map(item => ({ ...item, ownerId: item.owner.id, owner: item.owner.walletAddress, seller: item.owner.walletAddress, active: item.status === "LISTED", metadataUri: item.metadataIpfsCid })));
      setError("");
    } catch (e) { setError(errorMessage(e)); } finally { setIsRefreshing(false); }
  }, []);
  const ensureAuthorizedAccount = useCallback(async (provider) => {
    let accounts;
    try { accounts = await provider.send("eth_requestAccounts", []); }
    catch (error) { throw new Error(errorMessage(error)); }
    const active = accounts[0]?.toLowerCase() || "";
    if (!active) throw new Error("Chưa có tài khoản ví được kết nối.");
    accountRef.current = active;
    setCurrentAccount(active);
    return active;
  }, []);
  const authenticate = useCallback(async () => {
    if (!user) throw new Error("Hãy đăng nhập trước khi giao dịch NFT.");
    const provider = getProvider();
    const address = await ensureAuthorizedAccount(provider);
    if (!user.walletAddress) throw new Error("Hãy liên kết MetaMask trong hồ sơ trước khi giao dịch.");
    if (user.walletAddress.toLowerCase() !== address) throw new Error("Ví đang kết nối không khớp ví đã liên kết trong hồ sơ.");
    const network = await provider.getNetwork();
    if (network.chainId !== CHAIN_ID) throw new Error("Hãy chuyển đúng mạng trước khi tiếp tục.");
    return getAccessToken();
  }, [user, ensureAuthorizedAccount, getProvider, getAccessToken]);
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
      if (user?.walletAddress && accountRef.current !== user.walletAddress.toLowerCase()) throw new Error("Ví đang chọn không khớp ví đã liên kết với tài khoản KRYPT.");
      setNotice("Đã kết nối MetaMask.");
      return accountRef.current;
    } catch (e) { setError(errorMessage(e)); }
  }, [getProvider, user]);
  const signInWithWallet = useCallback(async (intent, username) => {
    const provider = getProvider();
    const address = await ensureAuthorizedAccount(provider);
    const network = await provider.getNetwork();
    setChainId(network.chainId);
    if (network.chainId !== CHAIN_ID) throw new Error("Hãy chuyển đúng mạng trước khi tiếp tục.");
    const { nonce } = await api("/auth/nonce");
    const message = messageFor(address, nonce);
    let signature;
    try { signature = await provider.getSigner(address).signMessage(message); }
    catch (error) { throw new Error(errorMessage(error)); }
    const result = await verifyWalletSignature({ message, signature, intent, username });
    if (!result.success) throw new Error(result.error || "Không thể xác thực ví.");
    if (accountRef.current !== address) throw new Error("Ví đã thay đổi. Hãy thử lại.");
    acceptSession(result);
    setNotice(intent === "register" ? "Đã tạo tài khoản." : "Đã đăng nhập.");
    return result.user;
  }, [acceptSession, ensureAuthorizedAccount, getProvider]);
  const linkWallet = useCallback(async () => {
    if (!user) throw new Error("Hãy đăng nhập trước khi liên kết ví.");
    if (user.walletAddress) throw new Error("Tài khoản đã liên kết ví.");
    const provider = getProvider();
    const address = await ensureAuthorizedAccount(provider);
    const network = await provider.getNetwork();
    setChainId(network.chainId);
    if (network.chainId !== CHAIN_ID) throw new Error("Hãy chuyển đúng mạng trước khi liên kết ví.");
    const challenge = await createLinkChallenge();
    if (!challenge.success) throw new Error(challenge.error);
    const message = messageFor(address, challenge.nonce);
    let signature;
    try { signature = await provider.getSigner(address).signMessage(message); }
    catch (error) { throw new Error(errorMessage(error)); }
    if (accountRef.current !== address) throw new Error("Ví đã thay đổi. Hãy thử lại.");
    const result = await linkWalletSignature({ message, signature });
    if (!result.success) throw new Error(result.error);
    acceptSession(result);
    return result.user;
  }, [user, acceptSession, ensureAuthorizedAccount, getProvider]);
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
    const token = await getAccessToken();
    const result = await api("/users/profile", { method: "PUT", token, body: profile });
    setUser(result.user);
    return result;
  }, [getAccessToken, setUser]);
  useEffect(() => {
    refreshArtworks();
    if (!window.ethereum) return undefined;
    const accountsChanged = accounts => { accountRef.current = accounts[0]?.toLowerCase() || ""; setCurrentAccount(accountRef.current); setNotice(""); };
    const chainChanged = value => { setChainId(Number(value)); };
    getProvider().send("eth_accounts", []).then(accountsChanged).catch(e => setError(errorMessage(e)));
    getProvider().getNetwork().then(network => setChainId(network.chainId)).catch(e => setError(errorMessage(e)));
    window.ethereum.on("accountsChanged", accountsChanged);
    window.ethereum.on("chainChanged", chainChanged);
    return () => { window.ethereum.removeListener("accountsChanged", accountsChanged); window.ethereum.removeListener("chainChanged", chainChanged); };
  }, [getProvider, refreshArtworks]);
  const value = useMemo(() => ({ artworks, currentAccount, user, authStatus: status, chainId, contractsReady, isCorrectNetwork, isLoading, isRefreshing, notice, error, connectWallet, signInWithWallet, linkWallet, switchToLocalNetwork, refreshArtworks, mintArtwork, retrySync, updateProfile,
    listArtwork: (id, price) => marketTransaction(id, "list", price), buyArtwork: (id, price) => marketTransaction(id, "buy", price), cancelListing: id => marketTransaction(id, "cancel"),
  }), [artworks, currentAccount, user, status, chainId, contractsReady, isCorrectNetwork, isLoading, isRefreshing, notice, error, connectWallet, signInWithWallet, linkWallet, switchToLocalNetwork, refreshArtworks, mintArtwork, retrySync, updateProfile, marketTransaction]);
  return <TransactionContext.Provider value={value}>{children}</TransactionContext.Provider>;
};
