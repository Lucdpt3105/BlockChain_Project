import AdminShell from "@/components/admin/AdminShell";
import "./admin-theme.css";

export const metadata = { title: "Quản trị", robots: { index: false, follow: false } };
export default function AdminLayout({ children }) { return <AdminShell>{children}</AdminShell>; }
