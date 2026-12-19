export const metadata = { robots: { index: false, follow: false } };

export default function ProfileLayout({ children }) {
  return <div className="profile-page">
    <div className="content-width profile-content">{children}</div>
  </div>;
}
