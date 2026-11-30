/**
 * Réduit une photo avant envoi : 1600 px max, JPEG qualité 0,82 (≈ 300 Ko au
 * lieu de 4 à 8 Mo). Les photos de téléphone sont ainsi stockées sans saturer
 * l'espace Supabase, et s'envoient vite même en 4G faible dans un champ.
 * Si le navigateur ne sait pas décoder le fichier (ex. HEIC sous Chrome),
 * on renvoie l'original tel quel.
 */
export async function compressImage(file, maxSize = 1600, quality = 0.82) {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const ratio = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height))
    const w = Math.round(bitmap.width * ratio)
    const h = Math.round(bitmap.height * ratio)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h)
    bitmap.close?.()
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (!blob || blob.size >= file.size) return file
    return new File([blob], `${Date.now()}.jpg`, { type: 'image/jpeg' })
  } catch {
    return file
  }
}
