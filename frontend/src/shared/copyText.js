// Salin teks ke papan klip (dengan cara lama untuk alamat http biasa)
export async function copyText(pText) {
  try {
    await navigator.clipboard.writeText(pText)
  } catch {
    const vBox = document.createElement('textarea')
    vBox.value = pText
    document.body.appendChild(vBox)
    vBox.select()
    document.execCommand('copy')
    vBox.remove()
  }
}
