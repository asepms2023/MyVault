// Satu kartu di halaman Pengaturan
export default function Section({ sTitle, children }) {
  return (
    <section className="card section">
      <h2 className="section-title">{sTitle}</h2>
      <div className="space-y-5">{children}</div>
    </section>
  )
}
