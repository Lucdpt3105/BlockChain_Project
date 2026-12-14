import RecoveryForm from "../../src/components/RecoveryForm";
export const metadata = { title: "Xác thực email", robots: { index: false, follow: false } };
export default function VerifyEmailPage() { return <RecoveryForm mode="verify" />; }
