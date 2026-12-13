import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ethers } from "ethers";
import artNft from "../contracts/ArtNFT.json";
import marketplace from "../contracts/ArtMarketplace.json";
import { api } from "../utils/api";
import { createLinkChallenge, linkWalletSignature, verifyWalletSignature } from "../../app/actions/auth";
import { useAuth } from "./AuthContext";
import { discoverMetaMask, getMetaMaskProvider } from "../utils/metamaskProvider";

export const TransactionContext = React.createContext();
const CHAIN_ID = artNft.chainId;
const messageFor = (address, nonce) => `${window.location.host} wants you to sign in with your Ethereum account:\n${ethers.utils.getAddress(address)}\n\nSign in to KRYPT with your wallet.\n\nURI: ${window.location.origin}\nVersion: 1\nChain ID: ${CHAIN_ID}\nNonce: ${nonce}\nIssued At: ${new Date().toISOString()}`;
const errorMessage = e => {
  const code = e?.code ?? e?.error?.code ?? e?.data?.code;
  if (/Authorization expired/i.test(e?.reason || e?.message || "")) return "Quyền mint đã hết hạn. Hãy thử lại để nhận chữ ký mới.";
  if (/insufficient funds/i.test(e?.reason || e?.message || "")) return "Ví không đủ ETH để thanh toán phí gas.";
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
  const [mintProgress, setMintProgress] = useState({ step: 0, status: "idle", result: null });
  const dismissMintProgress = useCallback(() => setMintProgress(previous => previous.status === "processing" ? previous : { step: 0, status: "idle", result: null }), []);
  const busy = useRef(false);
  const accountRef = useRef("");
  const isCorrectNetwork = chainId === CHAIN_ID;
  const contractsReady = ethers.utils.isAddress(artNft.address) && ethers.utils.isAddress(marketplace.address);
  const getProvider = useCallback(() => {
    const injected = getMetaMaskProvider();
    if (!injected) throw new Error("Không tìm thấy MetaMask. Hãy mở khóa MetaMask hoặc kiểm tra tiện ích trong trình duyệt.");
    return new ethers.providers.Web3Provider(injected, "any");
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
    catch (error) { throw new Error(`Không thể cấp quyền kết nối ví. ${errorMessage(error)}`); }
    const active = accounts[0]?.toLowerCase() || "";
    if (!active) throw new Error("Chưa có tài khoản ví được kết nối.");
    const granted = await provider.send("eth_accounts", []);
    if (!granted.some(account => account.toLowerCase() === active)) throw new Error("Tài khoản MetaMask được chọn chưa được cấp quyền cho trang này. Hãy kết nối lại trang trong MetaMask.");
    accountRef.current = active;
    setCurrentAccount(active);
    return active;
  }, []);
  const signAuthMessage = useCallback(async (provider, address, message) => {
    const granted = await provider.send("eth_accounts", []);
    if (!granted.some(account => account.toLowerCase() === address)) throw new Error("MetaMask đã đổi tài khoản hoặc thu hồi quyền. Hãy kết nối lại ví.");
    try {
      const signature = await provider.send("personal_sign", [ethers.utils.hexlify(ethers.utils.toUtf8Bytes(message)), ethers.utils.getAddress(address)]);
      if (ethers.utils.verifyMessage(message, signature).toLowerCase() !== address) throw new Error("Chữ ký không khớp tài khoản đã cấp quyền.");
      return signature;
    } catch (error) { throw new Error(`Không ký được thông điệp bằng MetaMask. ${errorMessage(error)}`); }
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
      const result = await api(`/artworks/${id}/${kind}`, { method: "POST", token, body: { txHash } });
      localStorage.removeItem(PENDING_KEY);
      return result;
    } catch (e) { throw new Error(`Giao dịch đã được xác nhận nhưng chưa đồng bộ. Bấm “Đồng bộ lại”, không gửi giao dịch lần nữa. ${errorMessage(e)}`); }
  }, []);
  const run = useCallback(async operation => {
    if (busy.current) return false;
    busy.current = true; setIsLoading(true); setError("");
    try {
      if (localStorage.getItem(PENDING_KEY)) throw new Error("Còn giao dịch chờ đồng bộ. Bấm “Đồng bộ lại” trước khi tiếp tục.");
      const token = await authenticate();
      const result = await operation(token);
      await refreshArtworks();
      setNotice("Đã hoàn tất và đồng bộ.");
      return result || true;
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
      const result = await syncReceipt(pending.id, pending.txHash, pending.kind, token);
      if (pending.kind === "confirm-mint") setMintProgress({ step: 8, status: "completed", result: { artwork: result.artwork, txHash: pending.txHash } });
      await refreshArtworks(); setNotice("Đã đồng bộ giao dịch."); setError("");
    } catch (e) { setError(errorMessage(e)); } finally { busy.current = false; setIsLoading(false); }
  }, [authenticate, ensureAuthorizedAccount, getProvider, refreshArtworks, syncReceipt]);
  const connectWallet = useCallback(async () => {
    try {
      const provider = getProvider();
      const address = await ensureAuthorizedAccount(provider);
      setChainId((await provider.getNetwork()).chainId);
      if (user?.walletAddress && address !== user.walletAddress.toLowerCase()) throw new Error("Ví đang chọn không khớp ví đã liên kết với tài khoản KRYPT.");
      setNotice("Đã kết nối MetaMask.");
      return accountRef.current;
    } catch (e) { setError(errorMessage(e)); }
  }, [getProvider, ensureAuthorizedAccount, user]);
  const signInWithWallet = useCallback(async (intent, username) => {
    const provider = getProvider();
    const address = await ensureAuthorizedAccount(provider);
    const network = await provider.getNetwork();
    setChainId(network.chainId);
    if (network.chainId !== CHAIN_ID) throw new Error("Hãy chuyển đúng mạng trước khi tiếp tục.");
    const { nonce } = await api("/auth/nonce");
    const message = messageFor(address, nonce);
    const signature = await signAuthMessage(provider, address, message);
    const result = await verifyWalletSignature({ message, signature, intent, username });
    if (!result.success) throw new Error(result.error || "Không thể xác thực ví.");
    if (accountRef.current !== address) throw new Error("Ví đã thay đổi. Hãy thử lại.");
    acceptSession(result);
    setNotice(intent === "register" ? "Đã tạo tài khoản." : "Đã đăng nhập.");
    return result.user;
  }, [acceptSession, ensureAuthorizedAccount, getProvider, signAuthMessage]);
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
    const signature = await signAuthMessage(provider, address, message);
    if (accountRef.current !== address) throw new Error("Ví đã thay đổi. Hãy thử lại.");
    const result = await linkWalletSignature({ message, signature });
    if (!result.success) throw new Error(result.error);
    acceptSession(result);
    return result.user;
  }, [user, acceptSession, ensureAuthorizedAccount, getProvider, signAuthMessage]);
  const unlinkWallet = useCallback(async () => {
    if (!user?.walletAddress) throw new Error("Tài khoản chưa liên kết ví.");
    const token = await getAccessToken();
    const result = await api("/users/me/wallet", { method: "DELETE", token });
    setUser(result.user);
    setNotice("Đã gỡ liên kết ví khỏi hồ sơ.");
    setError("");
    return result.user;
  }, [user, getAccessToken, setUser]);
  const switchToLocalNetwork = useCallback(async () => {
    try {
      const injected = getMetaMaskProvider();
      if (!injected) throw new Error("Không tìm thấy MetaMask.");
      await injected.request({ method: "wallet_switchEthereumChain", params: [{ chainId: ethers.utils.hexValue(CHAIN_ID) }] });
    } catch (e) {
      if (e.code === 4902 && CHAIN_ID === 31337) {
        try { await getMetaMaskProvider().request({ method: "wallet_addEthereumChain", params: [{ chainId: "0x7a69", chainName: "Hardhat Local", rpcUrls: ["http://127.0.0.1:8545"], nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 } }] }); }
        catch (addError) { setError(errorMessage(addError)); }
      } else setError(errorMessage(e));
    }
  }, []);
  const mintArtwork = useCallback(async form => {
    const result = await run(async token => {
    const { nft } = getContracts();
    setMintProgress({ step: 3, status: "processing", result: null });
    setNotice("Đang kiểm tra quyền phát hành và lưu metadata…");
    const prepared = await api("/artworks/upload", { method: "POST", token, body: form });
    setMintProgress({ step: 5, status: "processing", result: null });
    const context = await api(`/artworks/${prepared.artwork.id}/mint-context`, { token });
    const signature = await getProvider().getSigner(accountRef.current)._signTypedData(context.declaration.domain, context.declaration.types, context.declaration.value);
    await api(`/artworks/${prepared.artwork.id}/declaration`, { method: "POST", token, body: { signature } });
    const authorized = new ethers.Contract(artNft.address, ["function mintSigner() view returns (address)", "function mintArtworkAuthorized(address,bytes32,string,bytes32,uint256,uint256,bytes) returns (uint256)"], getProvider().getSigner(accountRef.current));
    const hasAuthorization = await authorized.mintSigner().then(() => true).catch(() => false);
    const permission = hasAuthorization ? (await api(`/artworks/${prepared.artwork.id}/mint-authorization`, { method: "POST", token })).authorization : null;
    const args = permission ? [permission.recipient, permission.artworkId, permission.metadataURI, permission.artworkSha256, permission.nonce, permission.deadline, permission.signature] : [accountRef.current, prepared.metadataUri];
    const estimatedGas = await (permission ? authorized.estimateGas.mintArtworkAuthorized(...args) : nft.estimateGas.mintArtwork(...args));
    const fee = await getProvider().getFeeData();
    const balance = await getProvider().getBalance(accountRef.current);
    if (!fee.maxFeePerGas && !fee.gasPrice) throw new Error("Chưa ước tính được phí gas từ mạng hiện tại.");
    const estimatedCost = estimatedGas.mul(fee.maxFeePerGas || fee.gasPrice);
    if (balance.lt(estimatedCost)) throw new Error(`Không đủ ETH trả gas. Ước tính ${ethers.utils.formatEther(estimatedCost)} ETH, ví có ${ethers.utils.formatEther(balance)} ETH.`);
    setMintProgress({ step: 5, status: "processing", result: null, gas: ethers.utils.formatEther(estimatedCost), balance: ethers.utils.formatEther(balance) });
    setNotice("Xác nhận tạo NFT trong MetaMask…");
    const transaction = permission ? await authorized.mintArtworkAuthorized(...args) : await nft.mintArtwork(...args);
    localStorage.setItem(PENDING_KEY, JSON.stringify({ id: prepared.artwork.id, txHash: transaction.hash, kind: "confirm-mint", address: accountRef.current }));
    setMintProgress({ step: 6, status: "processing", result: null, txHash: transaction.hash });
    setNotice("Đang chờ blockchain xác nhận…");
    let receipt;
    try { receipt = await transaction.wait(); }
    catch (cause) { if (cause?.receipt?.status === 0) localStorage.removeItem(PENDING_KEY); throw cause; }
    if (receipt.status !== 1) { localStorage.removeItem(PENDING_KEY); throw new Error("Giao dịch mint thất bại trên blockchain."); }
    setMintProgress({ step: 7, status: "processing", result: null, txHash: receipt.transactionHash });
    const synced = await syncReceipt(prepared.artwork.id, receipt.transactionHash, "confirm-mint", token);
    const result = { artwork: synced.artwork || prepared.artwork, txHash: receipt.transactionHash };
    setMintProgress({ step: 8, status: "completed", result });
    return result;
    });
    if (!result) setMintProgress(previous => ({ ...previous, status: "failed" }));
    return result;
  }, [getContracts, getProvider, run, syncReceipt]);
  const marketTransaction = useCallback((tokenId, action, price, artworkId) => run(async token => {
    const item = artworks.find(a => a.tokenId === tokenId) || (artworkId ? { id: artworkId } : null);
    if (!item) throw new Error("Không tìm thấy tác phẩm. Hãy làm mới.");
    const { nft, market } = getContracts();
    const listing = await market.getListing(artNft.address, tokenId);
    if (action === "buy") {
      if (!listing.active) throw new Error("NFT không còn được niêm yết. Hãy tải lại trang.");
      if (listing.seller.toLowerCase() === accountRef.current) throw new Error("Bạn không thể tự mua NFT của mình.");
      if (!listing.price.eq(ethers.utils.parseEther(String(price)))) throw new Error("Giá NFT đã thay đổi. Hãy tải lại trang trước khi mua.");
      const balance = await getProvider().getBalance(accountRef.current);
      if (balance.lt(listing.price)) throw new Error("Số dư ví không đủ để mua NFT này.");
    }
    if (action === "list") {
      if (!price || ethers.utils.parseEther(price).lte(0)) throw new Error("Giá bán phải lớn hơn 0 ETH.");
      if (listing.active) throw new Error("NFT đã được niêm yết. Hãy tải lại trang.");
      setNotice("Xác nhận cấp quyền NFT trong ví…");
      await (await nft.approve(marketplace.address, tokenId)).wait();
    }
    if (action === "cancel" || action === "update") {
      if (!listing.active || listing.seller.toLowerCase() !== accountRef.current) throw new Error("Niêm yết không còn thuộc ví của bạn. Hãy tải lại trang.");
    }
    if (action === "update" && (!price || ethers.utils.parseEther(price).lte(0))) throw new Error("Giá mới phải lớn hơn 0 ETH.");
    setNotice("Xác nhận giao dịch trong ví…");
    const transaction = action === "list" ? await market.listItem(artNft.address, tokenId, ethers.utils.parseEther(price))
      : action === "buy" ? await market.buyItem(artNft.address, tokenId, { value: listing.price })
      : action === "update" ? await market.updateListingPrice(artNft.address, tokenId, ethers.utils.parseEther(price))
      : await market.cancelListing(artNft.address, tokenId);
    localStorage.setItem(PENDING_KEY, JSON.stringify({ id: item.id, txHash: transaction.hash, kind: "sync", address: accountRef.current }));
    setNotice("Đang chờ xác nhận trên blockchain…");
    const receipt = await transaction.wait();
    if (receipt.status !== 1) throw new Error("Giao dịch không thành công trên blockchain.");
    setNotice("Đang đồng bộ dữ liệu…");
    await syncReceipt(item.id, receipt.transactionHash, "sync", token);
  }), [artworks, getContracts, getProvider, run, syncReceipt]);
  const transferArtwork = useCallback((tokenId, recipient, artworkId) => run(async token => {
    if (!ethers.utils.isAddress(recipient) || recipient === ethers.constants.AddressZero) throw new Error("Địa chỉ ví nhận không hợp lệ.");
    const item = artworks.find(a => a.tokenId === tokenId) || (artworkId ? { id: artworkId } : null);
    if (!item) throw new Error("Không tìm thấy tác phẩm. Hãy tải lại trang.");
    const { nft, market } = getContracts();
    if ((await nft.ownerOf(tokenId)).toLowerCase() !== accountRef.current) throw new Error("Ví của bạn không còn sở hữu NFT này.");
    if ((await market.getListing(artNft.address, tokenId)).active) throw new Error("Hãy hủy niêm yết trước khi chuyển NFT.");
    setNotice("Xác nhận chuyển NFT trong ví…");
    const transaction = await nft.transferFrom(accountRef.current, recipient, tokenId);
    localStorage.setItem(PENDING_KEY, JSON.stringify({ id: item.id, txHash: transaction.hash, kind: "sync", address: accountRef.current }));
    setNotice("Đang chờ xác nhận trên blockchain…");
    const receipt = await transaction.wait();
    if (receipt.status !== 1) throw new Error("Giao dịch chuyển NFT không thành công.");
    setNotice("Đang đồng bộ dữ liệu…");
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
    const stopDiscovery = discoverMetaMask();
    const injected = getMetaMaskProvider();
    if (!injected) return stopDiscovery;
    const accountsChanged = accounts => { accountRef.current = accounts[0]?.toLowerCase() || ""; setCurrentAccount(accountRef.current); setNotice(""); };
    const chainChanged = value => { setChainId(Number(value)); };
    const provider = new ethers.providers.Web3Provider(injected, "any");
    provider.send("eth_accounts", []).then(accountsChanged).catch(e => setError(errorMessage(e)));
    provider.getNetwork().then(network => setChainId(network.chainId)).catch(e => setError(errorMessage(e)));
    injected.on?.("accountsChanged", accountsChanged);
    injected.on?.("chainChanged", chainChanged);
    return () => { stopDiscovery(); injected.removeListener?.("accountsChanged", accountsChanged); injected.removeListener?.("chainChanged", chainChanged); };
  }, [getProvider, refreshArtworks]);
  const value = useMemo(() => ({ artworks, currentAccount, user, authStatus: status, chainId, contractsReady, isCorrectNetwork, isLoading, isRefreshing, notice, error, mintProgress, dismissMintProgress, connectWallet, signInWithWallet, linkWallet, unlinkWallet, switchToLocalNetwork, refreshArtworks, mintArtwork, retrySync, updateProfile,
    listArtwork: (id, price, artworkId) => marketTransaction(id, "list", price, artworkId), buyArtwork: (id, price, artworkId) => marketTransaction(id, "buy", price, artworkId), cancelListing: (id, artworkId) => marketTransaction(id, "cancel", null, artworkId), updateListingPrice: (id, price, artworkId) => marketTransaction(id, "update", price, artworkId), transferArtwork,
  }), [artworks, currentAccount, user, status, chainId, contractsReady, isCorrectNetwork, isLoading, isRefreshing, notice, error, mintProgress, dismissMintProgress, connectWallet, signInWithWallet, linkWallet, unlinkWallet, switchToLocalNetwork, refreshArtworks, mintArtwork, retrySync, updateProfile, marketTransaction, transferArtwork]);
  return <TransactionContext.Provider value={value}>{children}</TransactionContext.Provider>;
};
