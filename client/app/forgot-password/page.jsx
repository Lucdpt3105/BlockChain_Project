import RecoveryForm from "../../src/components/RecoveryForm";
export const metadata = { title: "Quên mật khẩu", robots: { index: false, follow: false } };
export default function ForgotPasswordPage() { return <RecoveryForm mode="forgot" />; }
