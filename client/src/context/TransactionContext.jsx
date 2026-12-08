import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ethers } from "ethers";
import artNft from "../contracts/ArtNFT.json";
import marketplace from "../contracts/ArtMarketplace.json";

export const TransactionContext = React.createContext();

const LOCAL_CHAIN_ID = 31337;
const LOCAL_CHAIN_HEX = "0x7a69";

const getErrorMessage = (error) => {
  if (error?.code === 4001) return "Bạn đã từ chối giao dịch trong MetaMask.";
  return error?.data?.message || error?.error?.message || error?.reason || error?.message || "Giao dịch không thể hoàn tất.";
};

const contractsAreValid = () => (
  ethers.utils.isAddress(artNft.address)
  && ethers.utils.isAddress(marketplace.address)
  && artNft.address !== ethers.constants.AddressZero
  && marketplace.address !== ethers.constants.AddressZero
);

export const TransactionsProvider = ({ children }) => {
  const [currentAccount, setCurrentAccount] = useState("");
  const [chainId, setChainId] = useState(null);
  const [artworks, setArtworks] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const isCorrectNetwork = chainId === LOCAL_CHAIN_ID;
  const contractsReady = contractsAreValid();

  const getProvider = useCallback(() => {
    if (!window.ethereum) throw new Error("Không tìm thấy MetaMask. Hãy cài extension rồi thử lại.");
    return new ethers.providers.Web3Provider(window.ethereum);
  }, []);

  const getContracts = useCallback((withSigner = false) => {
    const provider = getProvider();
    const runner = withSigner ? provider.getSigner() : provider;
    return {
      nft: new ethers.Contract(artNft.address, artNft.abi, runner),
      market: new ethers.Contract(marketplace.address, marketplace.abi, runner),
    };
  }, [getProvider]);

  const refreshArtworks = useCallback(async () => {
    if (!window.ethereum || !isCorrectNetwork || !contractsReady) return;
    try {
      const { nft, market } = getContracts();
      const totalSupply = (await nft.totalSupply()).toNumber();
      const tokens = await Promise.all(Array.from({ length: totalSupply }, async (_, index) => {
        const tokenId = index + 1;
        const [owner, metadataUri, listing] = await Promise.all([
          nft.ownerOf(tokenId),
          nft.tokenURI(tokenId),
          market.getListing(artNft.address, tokenId),
        ]);
        return {
          tokenId,
          owner,
          metadataUri,
          seller: listing.seller,
          price: ethers.utils.formatEther(listing.price),
          active: listing.active,
        };
      }));
      setArtworks(tokens);
    } catch (refreshError) {
      setError(`Không thể đọc dữ liệu marketplace: ${getErrorMessage(refreshError)}`);
    }
  }, [contractsReady, getContracts, isCorrectNetwork]);

  const switchToLocalNetwork = useCallback(async () => {
    if (!window.ethereum) {
      setError("Không tìm thấy MetaMask. Hãy cài extension rồi thử lại.");
      return false;
    }
    try {
      await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: LOCAL_CHAIN_HEX }] });
      setChainId(LOCAL_CHAIN_ID);
      return true;
    } catch (switchError) {
      if (switchError.code !== 4902) {
        setError(getErrorMessage(switchError));
        return false;
      }
      try {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [{
            chainId: LOCAL_CHAIN_HEX,
            chainName: "Hardhat Local",
            rpcUrls: ["http://127.0.0.1:8545"],
            nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
          }],
        });
        setChainId(LOCAL_CHAIN_ID);
        return true;
      } catch (addError) {
        setError(getErrorMessage(addError));
        return false;
      }
    }
  }, []);

  const connectWallet = useCallback(async () => {
    setError("");
    try {
      const provider = getProvider();
      const [accounts, network] = await Promise.all([
        provider.send("eth_requestAccounts", []),
        provider.getNetwork(),
      ]);
      setCurrentAccount(accounts[0] || "");
      setChainId(network.chainId);
      setNotice("Ví đã kết nối.");
    } catch (connectError) {
      setError(getErrorMessage(connectError));
    }
  }, [getProvider]);

  const runTransaction = useCallback(async (label, createTransaction) => {
    setError("");
    setNotice(`${label}: hãy xác nhận trong MetaMask…`);
    setIsLoading(true);
    try {
      const transaction = await createTransaction();
      setNotice(`${label}: đang được xác nhận trên blockchain…`);
      await transaction.wait();
      setNotice(`${label} thành công.`);
      await refreshArtworks();
    } catch (transactionError) {
      setError(getErrorMessage(transactionError));
    } finally {
      setIsLoading(false);
    }
  }, [refreshArtworks]);

  const mintArtwork = useCallback(async (metadataUri) => {
    if (!metadataUri?.trim()) {
      setError("Hãy nhập metadata URI, ví dụ ipfs://... hoặc một URL JSON.");
      return;
    }
    await runTransaction("Mint NFT", async () => {
      const { nft } = getContracts(true);
      return nft.mintArtwork(currentAccount, metadataUri.trim());
    });
  }, [currentAccount, getContracts, runTransaction]);

  const listArtwork = useCallback(async (tokenId, price) => {
    if (!price || Number(price) <= 0) {
      setError("Giá bán phải lớn hơn 0 ETH.");
      return;
    }
    setError("");
    setIsLoading(true);
    try {
      const { nft, market } = getContracts(true);
      setNotice("Approve NFT: hãy xác nhận trong MetaMask…");
      const approveTx = await nft.approve(marketplace.address, tokenId);
      await approveTx.wait();
      setNotice("Đăng bán NFT: hãy xác nhận trong MetaMask…");
      const listTx = await market.listItem(artNft.address, tokenId, ethers.utils.parseEther(price));
      await listTx.wait();
      setNotice("Đã đăng bán NFT thành công.");
      await refreshArtworks();
    } catch (listError) {
      setError(getErrorMessage(listError));
    } finally {
      setIsLoading(false);
    }
  }, [getContracts, refreshArtworks]);

  const buyArtwork = useCallback(async (tokenId, price) => {
    await runTransaction("Mua NFT", async () => {
      const { market } = getContracts(true);
      return market.buyItem(artNft.address, tokenId, { value: ethers.utils.parseEther(price) });
    });
  }, [getContracts, runTransaction]);

  const cancelListing = useCallback(async (tokenId) => {
    await runTransaction("Hủy niêm yết", async () => {
      const { market } = getContracts(true);
      return market.cancelListing(artNft.address, tokenId);
    });
  }, [getContracts, runTransaction]);

  useEffect(() => {
    if (!window.ethereum) return undefined;
    const initialise = async () => {
      try {
        const provider = getProvider();
        const [accounts, network] = await Promise.all([provider.send("eth_accounts", []), provider.getNetwork()]);
        setCurrentAccount(accounts[0] || "");
        setChainId(network.chainId);
      } catch (initialiseError) {
        setError(getErrorMessage(initialiseError));
      }
    };
    initialise();
    const onAccountsChanged = (accounts) => setCurrentAccount(accounts[0] || "");
    const onChainChanged = (newChainId) => setChainId(Number.parseInt(newChainId, 16));
    window.ethereum.on("accountsChanged", onAccountsChanged);
    window.ethereum.on("chainChanged", onChainChanged);
    return () => {
      window.ethereum.removeListener("accountsChanged", onAccountsChanged);
      window.ethereum.removeListener("chainChanged", onChainChanged);
    };
  }, [getProvider]);

  useEffect(() => { refreshArtworks(); }, [refreshArtworks, currentAccount]);

  const value = useMemo(() => ({
    artNftAddress: artNft.address, marketplaceAddress: marketplace.address, artworks,
    buyArtwork, cancelListing, chainId, connectWallet, contractsReady, currentAccount,
    error, isCorrectNetwork, isLoading, listArtwork, mintArtwork, notice, refreshArtworks,
    switchToLocalNetwork,
  }), [artworks, buyArtwork, cancelListing, chainId, connectWallet, contractsReady, currentAccount, error, isCorrectNetwork, isLoading, listArtwork, mintArtwork, notice, refreshArtworks, switchToLocalNetwork]);

  return <TransactionContext.Provider value={value}>{children}</TransactionContext.Provider>;
};
