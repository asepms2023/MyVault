// Satu kartu di halaman Pengaturan
export default function Section({ sTitle, sHint, children }) {
  return (
    <section className="card section">
      <h2 className="section-title">{sTitle}</h2>
      {sHint && <p className="mt-1 text-muted">{sHint}</p>}
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  )
}
