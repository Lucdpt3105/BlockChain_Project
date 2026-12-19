export default function Loading() {
  return <main className="content-width page-state" aria-busy="true" aria-label="Đang tải tác phẩm"><p role="status">Đang tải tác phẩm…</p><div className="route-skeleton-grid">{Array.from({ length: 6 }, (_, index) => <div key={index} className="route-skeleton-card"><div className="image-skeleton" /></div>)}</div></main>;
}
