"use client";

export default function AppError({ reset }) {
  return (
    <main className="content-width page-state" role="alert">
      <h1>Trang gặp sự cố</h1>
      <p>Không tải được nội dung. Bạn có thể thử lại.</p>
      <button className="button primary" onClick={reset} type="button">Thử lại</button>
    </main>
  );
}
