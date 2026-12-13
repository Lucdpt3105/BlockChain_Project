import WalletAuthForm from "../../src/components/WalletAuthForm";

export const metadata = { title: "Đăng nhập", robots: { index: false, follow: false } };
export default function LoginPage() { return <WalletAuthForm mode="login" />; }
