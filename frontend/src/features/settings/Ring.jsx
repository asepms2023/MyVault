// Lingkaran pemakaian. Panjang busur sesuai angka sebenarnya, dengan ukuran minimum supaya tetap terlihat.
const nR = 42
const nROUND = 2 * Math.PI * nR
const nMIN = 1.2 // persen

export default function Ring({ sLabel, nLimit, aParts }) {
  let nStart = 0
  const aArcs = aParts.filter((v) => v.nSize > 0).map((v) => {
    const nPct = Math.max((v.nSize * 100) / nLimit, nMIN)
    const vArc = { sTone: v.sTone, nPct: Math.min(nPct, 100 - nStart), nStart }
    nStart += vArc.nPct
    return vArc
  })
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={sLabel} className="usage">
      <circle cx="50" cy="50" r={nR} className="usage-base" />
      {aArcs.map((v) => (
        <circle key={v.sTone} cx="50" cy="50" r={nR} transform={`rotate(${(v.nStart * 3.6) - 90} 50 50)`} strokeDasharray={`${(v.nPct / 100) * nROUND} ${nROUND}`} className={`usage-part ${v.sTone}`} />
      ))}
      <text x="50" y="50" textAnchor="middle" dominantBaseline="central">{sLabel}</text>
    </svg>
  )
}
