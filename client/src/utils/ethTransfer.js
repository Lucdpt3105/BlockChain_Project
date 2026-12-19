import { ethers } from "ethers";

export const SEPOLIA_CHAIN_ID = 11155111;
export const SEPOLIA_CHAIN_HEX = "0xaa36a7";
export const sepoliaTransactionUrl = hash => `https://sepolia.etherscan.io/tx/${hash}`;

export function validateTransfer(recipient, amount) {
  const to = recipient.trim();
  if (!ethers.utils.isAddress(to) || to.toLowerCase() === ethers.constants.AddressZero) throw new Error("Hãy nhập địa chỉ ví nhận hợp lệ (0x…).");
  if (!/^\d+(\.\d{1,18})?$/.test(amount.trim())) throw new Error("Nhập số ETH lớn hơn 0, tối đa 18 chữ số thập phân.");
  const value = ethers.utils.parseEther(amount.trim());
  if (value.lte(0)) throw new Error("Số ETH phải lớn hơn 0.");
  return { to: ethers.utils.getAddress(to), value };
}

export async function readTransferWallet(injected) {
  const [accounts, chain] = await Promise.all([
    injected.request({ method: "eth_accounts" }),
    injected.request({ method: "eth_chainId" }),
  ]);
  const address = accounts[0] || "";
  const balance = address ? await injected.request({ method: "eth_getBalance", params: [address, "pending"] }) : null;
  return { address, chainId: Number(chain), balance };
}

// No signing material leaves MetaMask. Recheck the selected account/network after preflight.
export async function sendSepoliaEth(injected, { sender, recipient, amount }) {
  const { to, value } = validateTransfer(recipient, amount);
  const assertWallet = async () => {
    const [accounts, chain] = await Promise.all([injected.request({ method: "eth_accounts" }), injected.request({ method: "eth_chainId" })]);
    if (Number(chain) !== SEPOLIA_CHAIN_ID) throw new Error("Hãy chuyển MetaMask sang mạng Sepolia.");
    if (!sender || accounts[0]?.toLowerCase() !== sender.toLowerCase()) throw new Error("Ví gửi đã thay đổi. Hãy kiểm tra lại địa chỉ Từ ví.");
  };
  await assertWallet();
  const transaction = { from: sender, to, value: value.toHexString(), chainId: SEPOLIA_CHAIN_HEX };
  const [gas, gasPrice, balance] = await Promise.all([
    injected.request({ method: "eth_estimateGas", params: [transaction] }),
    injected.request({ method: "eth_gasPrice" }),
    injected.request({ method: "eth_getBalance", params: [sender, "pending"] }),
  ]);
  const gasLimit = ethers.BigNumber.from(gas).mul(120).div(100);
  const estimatedTotal = value.add(gasLimit.mul(ethers.BigNumber.from(gasPrice)));
  if (ethers.BigNumber.from(balance).lt(estimatedTotal)) throw new Error("Số dư không đủ để gửi ETH và trả phí gas ước tính. Hãy giảm số lượng.");
  await assertWallet();
  const hash = await injected.request({ method: "eth_sendTransaction", params: [{ ...transaction, gas: gasLimit.toHexString() }] });
  if (!/^0x[0-9a-f]{64}$/i.test(hash || "")) throw new Error("MetaMask chưa trả về mã giao dịch hợp lệ.");
  return hash;
}

export function transferError(error) {
  const code = error?.code ?? error?.error?.code;
  if (code === 4001 || code === "ACTION_REJECTED") return "Bạn đã hủy xác nhận trong MetaMask. Chưa gửi ETH.";
  if (code === -32002) return "MetaMask đang có yêu cầu chờ. Hãy mở ví để xử lý trước.";
  if (code === "INSUFFICIENT_FUNDS" || /insufficient funds/i.test(error?.message || "")) return "Số dư không đủ cho số ETH và phí gas.";
  return error?.message || "Không thể gửi ETH. Hãy kiểm tra MetaMask và thử lại.";
}
