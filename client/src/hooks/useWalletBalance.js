import { useCallback, useEffect, useState } from "react";
import { ethers } from "ethers";
import { getMetaMaskProvider } from "../utils/metamaskProvider";

const formatEthBalance = (weiValue) => {
  const full = ethers.utils.formatEther(weiValue);
  const [whole, frac = ""] = full.split(".");
  const trimmedFrac = frac.slice(0, 4).replace(/0+$/, "");
  return trimmedFrac ? `${whole}.${trimmedFrac}` : whole;
};

export const useWalletBalance = (account, chainId, refreshTrigger) => {
  const [balance, setBalance] = useState("");

  const fetchBalance = useCallback(async () => {
    const injected = getMetaMaskProvider();
    if (!account || !injected) {
      setBalance("");
      return;
    }
    try {
      const provider = new ethers.providers.Web3Provider(injected, "any");
      const raw = await provider.getBalance(account);
      setBalance(formatEthBalance(raw));
    } catch {
      setBalance("");
    }
  }, [account]);

  useEffect(() => {
    fetchBalance();
  }, [fetchBalance, chainId, refreshTrigger]);

  return { balance, refreshBalance: fetchBalance };
};
