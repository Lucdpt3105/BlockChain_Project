let announcedProvider = null;

export function discoverMetaMask() {
  if (typeof window === "undefined") return () => {};
  const onProvider = (event) => {
    if (event.detail?.info?.rdns === "io.metamask" && event.detail.provider?.request) {
      announcedProvider = event.detail.provider;
    }
  };
  window.addEventListener("eip6963:announceProvider", onProvider);
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  return () => window.removeEventListener("eip6963:announceProvider", onProvider);
}

export function getMetaMaskProvider() {
  if (typeof window === "undefined") return null;
  const injected = window.ethereum;
  const providers = Array.isArray(injected?.providers) ? injected.providers : [injected];
  return announcedProvider || providers.find(provider => provider?.isMetaMask && typeof provider.request === "function") || null;
}
