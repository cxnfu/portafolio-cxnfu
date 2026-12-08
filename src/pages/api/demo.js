// Verifica si una URL de demo existe (desde el servidor, para evitar CORS).
// Uso: GET /api/demo?url=https://...
export default async function handler(req, res) {
  const raw = req.query.url

  // Seguridad: solo permitimos http(s)
  let target
  try {
    target = new URL(raw)
  } catch {
    return res.status(400).json({ alive: false, error: "URL inválida" })
  }
  if (target.protocol !== "https:" && target.protocol !== "http:") {
    return res.status(400).json({ alive: false, error: "Protocolo no permitido" })
  }

  try {
    const r = await fetch(target, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    })
    // Solo 2xx-3xx: el sitio existe de verdad. Un 404 (incluido el
    // "Site not found" de GitHub Pages, es decir, Pages habilitado pero
    // aún sin publicación) se descarta para no mostrar enlaces rotos.
    const alive = r.status >= 200 && r.status < 400
    return res.status(200).json({ alive, status: r.status })
  } catch {
    return res.status(200).json({ alive: false, status: 0 })
  }
}
