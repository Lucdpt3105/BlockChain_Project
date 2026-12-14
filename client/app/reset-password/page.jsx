import RecoveryForm from "../../src/components/RecoveryForm";
export const metadata = { title: "Đặt lại mật khẩu", robots: { index: false, follow: false } };
export default function ResetPasswordPage() { return <RecoveryForm mode="reset" />; }
