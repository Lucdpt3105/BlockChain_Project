import EmailVerificationForm from "../../src/components/EmailVerificationForm";
export const metadata = { title: "Xác thực email", robots: { index: false, follow: false } };
export default function VerifyEmailPage() { return <EmailVerificationForm />; }
