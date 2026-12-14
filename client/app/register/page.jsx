import WalletAuthForm from "../../src/components/WalletAuthForm";

export const metadata = { title: "Đăng ký", robots: { index: false, follow: false } };
export default function RegisterPage() { return <WalletAuthForm mode="register" />; }
