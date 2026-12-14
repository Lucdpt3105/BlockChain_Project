import ProfileEditForm from "../../../src/components/ProfileEditForm";

export const metadata = { title: "Hồ sơ nghệ sĩ" };

export default function EditProfilePage() {
  return (
    <main className="content-width editorial-page">
      <p className="section-index">HỒ SƠ CỦA BẠN</p>
      <h1>Thông tin nghệ sĩ</h1>
      <p className="page-intro">Thông tin này được hiển thị cùng tác phẩm của bạn.</p>
      <ProfileEditForm />
    </main>
  );
}
