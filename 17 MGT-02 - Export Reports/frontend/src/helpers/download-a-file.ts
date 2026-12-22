// Saves a file the server sends (used by the export and proof downloads).
import api from '../../../../01 Sprint 1.1 fixes, shared files and app setup/frontend/src/server-connection'

/** Download a file from the API with the signed-in session, keeping the server's file name. */
export async function downloadFile(url: string, fallbackName: string) {
  const response = await api.get(url, { responseType: 'blob' })
  const disposition = String(response.headers['content-disposition'] ?? '')
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? fallbackName
  const link = document.createElement('a')
  link.href = URL.createObjectURL(response.data as Blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}
