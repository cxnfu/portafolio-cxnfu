import { useEffect, useState, useCallback, useRef } from "react"
import Head from "next/head"
import Script from "next/script"
import ThemeToggle from "../components/ThemeToggle"

// Cambia este valor por tu usuario de GitHub real si es diferente
const GITHUB_USERNAME = "cxnfu"
const REFRESH_MS = 30000 // auto-actualización cada 30 segundos

const skills = [
  { name: "JavaScript", level: 90 },
  { name: "TypeScript", level: 85 },
  { name: "React", level: 80 },
  { name: "Next.js", level: 75 },
  { name: "Tailwind CSS", level: 70 },
  { name: "Node.js", level: 65 },
  { name: "Python", level: 60 },
  { name: "Git", level: 85 },
]

// ===== Demo: solo se muestra el botón si la URL realmente existe =====
// Caché a nivel de módulo: solo se guarda el éxito de cada repo (para no
// volver a verificarla). Los fallos NO se cachean, así que si una demo se
// publica entre refrescos, aparece en el siguiente refresh.
const demoCache = new Map() // repoId -> url (solo éxitos)

// URL de demo fija por nombre de repo (tiene prioridad sobre todo lo demás).
// Úsalo cuando un repo tenga su demo en un dominio propio y quieras forzarlo:
//   "MiRepo": "https://mirepo.com",
const DEMO_OVERRIDES = {
  "confused.lat": "https://cxnfu.github.io/confused.lat/",
  cxnfu: "https://cxnfu.github.io/cxnfu/",
}

// Candidatas por repo, en orden de preferencia:
// 1) el override del mapa, 2) su sitio en GitHub Pages, 3) el campo
// "homepage" del repo. Solo se enlaza la primera que responda de verdad.
function demoCandidates(repo, username) {
  const list = []
  if (DEMO_OVERRIDES[repo.name]) list.push(DEMO_OVERRIDES[repo.name])
  if (repo.has_pages) {
    list.push(
      repo.name === username
        ? `https://${username}.github.io/`
        : `https://${username}.github.io/${repo.name}/`
    )
  }
  if (repo.homepage && /^https?:\/\//i.test(repo.homepage)) {
    list.push(repo.homepage)
  }
  return list
}

// Verificación desde el servidor (API local) para evitar bloqueos CORS.
async function urlViva(url) {
  try {
    const res = await fetch(`/api/demo?url=${encodeURIComponent(url)}`)
    const data = await res.json()
    return Boolean(data.alive)
  } catch {
    return false
  }
}

async function resolveDemo(repo, username) {
  if (demoCache.has(repo.id)) return demoCache.get(repo.id)
  for (const url of demoCandidates(repo, username)) {
    if (await urlViva(url)) {
      demoCache.set(repo.id, url) // solo cacheamos el éxito
      return url
    }
  }
  // FALLO: no se cachea. En el próximo refresh se vuelve a verificar,
  // así que si la demo se publica entre refrescos, aparece sola.
  return ""
}

function useGithubRepos(username) {
  const [repos, setRepos] = useState(null)
  const [error, setError] = useState(null)
  const [lastUpdated, setLastUpdated] = useState(null)
  const [loading, setLoading] = useState(true)

  // Peticiones condicionales: si GitHub devuelve 304 (cambios desde la
  // Etag), NO consume el rate limit. Así el auto-refresh de 30s no lo agota
  // en ~1 hora.
  const etagRef = useRef(null)

  const load = useCallback(async () => {
    const url = `https://api.github.com/users/${username}/repos?sort=updated&per_page=12&type=owner`
    try {
      const headers = { Accept: "application/vnd.github+json" }
      if (etagRef.current) headers["If-None-Match"] = etagRef.current
      const res = await fetch(url, { headers })

      if (res.status === 304) {
        // Nada cambió: reutilizamos los repos ya cargados.
        setLastUpdated(new Date())
        setError(null)
        return
      }
      if (res.status === 404) throw new Error(`Usuario "${username}" no encontrado en GitHub`)
      if (res.status === 403 || res.status === 429) {
        // Rate limit: informamos con el reset del límite, pero NO cargamos
        // el error cada 30s. El intervalo vuelve a intentar (la respuesta
        // de 403 no tiene Etag, así que la próxima será una petición
        // completa cuando el límite se haya restablecido).
        const reset = res.headers.get("x-ratelimit-reset")
        const msg = reset
          ? `Límite de GitHub alcanzado, se reanudará automáticamente`
          : "Límite de peticiones de GitHub alcanzado (rate limit)"
        setError((prev) => prev?.startsWith?.("Límite") ? prev : msg)
        return
      }
      if (!res.ok) throw new Error(`GitHub respondió ${res.status}`)
      etagRef.current = res.headers.get("ETag") || null
      const data = await res.json()
      // El más recientemente actualizado primero
      setRepos(
        [...data].sort(
          (a, b) => new Date(b.updated_at) - new Date(a.updated_at)
        )
      )
      setLastUpdated(new Date())
      setError(null)
    } catch (e) {
      setError(e.message)
      setRepos((prev) => prev) // conserva los últimos que se pudieron cargar
    } finally {
      setLoading(false)
    }
  }, [username])

  useEffect(() => {
    load()
    const id = setInterval(load, REFRESH_MS)
    return () => clearInterval(id)
  }, [load, REFRESH_MS])

  return { repos, error, lastUpdated, loading, refresh: load }
}

function formatFecha(iso) {
  return new Date(iso).toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

function ProyectosSection() {
  const { repos, error, lastUpdated, loading, refresh } = useGithubRepos(GITHUB_USERNAME)
  const [demos, setDemos] = useState({}) // repoId -> url demo viva

  // Resuelve en segundo plano la demo viva de cada repo al cargar/actualizar
  useEffect(() => {
    if (!repos) return
    let activo = true
    Promise.all(
      repos.map(async (repo) => ({ id: repo.id, url: await resolveDemo(repo, GITHUB_USERNAME) }))
    ).then((results) => {
      if (!activo) return
      setDemos((prev) => {
        const next = { ...prev }
        results.forEach(({ id, url }) => {
          next[id] = url || next[id] || ""
        })
        return next
      })
    })
    return () => {
      activo = false
    }
  }, [repos])

  return (
    <section id="proyectos" className="py-16 bg-gray-50 dark:bg-slate-900">
      <div className="max-w-6xl mx-auto px-4">
        <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-8">
          <h2 className="text-3xl font-bold text-center sm:text-left text-gray-900 dark:text-white">
            Mis Proyectos
          </h2>
          <div className="flex items-center gap-3 text-sm text-gray-500 dark:text-slate-400">
            {lastUpdated && (
              <span>
                Actualizado: {lastUpdated.toLocaleTimeString("es-ES")}
              </span>
            )}
            <button
              onClick={refresh}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-slate-600 text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              {loading ? "Cargando…" : "↻ Refrescar"}
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-sm">
            No se pudieron cargar los proyectos: {error}
          </div>
        )}

        {repos === null && !error && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="bg-white dark:bg-slate-800 rounded-lg p-6 shadow-sm dark:shadow-none animate-pulse"
              >
                <div className="h-5 w-3/4 bg-gray-200 dark:bg-slate-700 rounded mb-4" />
                <div className="h-3 w-full bg-gray-200 dark:bg-slate-700 rounded mb-2" />
                <div className="h-3 w-2/3 bg-gray-200 dark:bg-slate-700 rounded mb-4" />
                <div className="h-8 w-full bg-gray-200 dark:bg-slate-700 rounded" />
              </div>
            ))}
          </div>
        )}

        {repos !== null && repos.length === 0 && (
          <p className="text-center text-gray-500 dark:text-slate-400 py-8">
            No se encontraron repositorios para @{GITHUB_USERNAME}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {(repos || []).map((repo) => {
            const tags = [
              ...repo.topics.slice(0, 3),
              ...(repo.language ? [repo.language] : []),
            ]
            return (
              <div
                key={repo.id}
                className="bg-white dark:bg-slate-800 rounded-lg p-6 shadow-sm dark:shadow-none hover:shadow-lg dark:hover:shadow-slate-700/50 transition-shadow flex flex-col"
              >
                <div className="flex items-center gap-2 mb-2">
                  <h3 className="text-xl font-medium text-gray-900 dark:text-white break-words">
                    {repo.name}
                  </h3>
                  {repo.private && (
                    <span className="text-xs bg-gray-200 dark:bg-slate-700 text-gray-700 dark:text-slate-300 rounded-full px-2 py-0.5">
                      privado
                    </span>
                  )}
                </div>
                <p className="text-gray-600 dark:text-slate-400 mb-4 flex-1">
                  {repo.description ||
                    "Este proyecto aún no tiene descripción."}
                </p>
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-4">
                    {tags.map((tag, i) => (
                      <span
                        key={`${tag}-${i}`}
                        className="inline-flex items-center px-2.5 py-0.5 rounded-full text-sm font-medium bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-300"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
                <div className="text-xs text-gray-500 dark:text-slate-400 mb-4 flex items-center gap-3">
                  <span>Actualizado: {formatFecha(repo.updated_at)}</span>
                  <span>★ {repo.stargazers_count}</span>
                  <span>⑂ {repo.forks_count}</span>
                </div>
                <div className="flex gap-2">
                  <a
                    href={repo.html_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 text-center bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white px-4 py-2 rounded transition-colors"
                  >
                    Repositorio
                  </a>
                  {demos[repo.id] && (
                    <a
                      href={demos[repo.id]}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 text-center bg-green-600 hover:bg-green-700 dark:bg-green-600 dark:hover:bg-green-500 text-white px-4 py-2 rounded transition-colors"
                    >
                      Demo
                    </a>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        <p className="text-center text-xs text-gray-400 dark:text-slate-500 mt-6">
          Los proyectos se cargan desde GitHub ({GITHUB_USERNAME}) y se
          ordenan por última actividad. Se refrescan automáticamente cada{" "}
          {REFRESH_MS / 1000} segundos.
        </p>
      </div>
    </section>
  )
}

export default function Home() {
  return (
    <>
      <Head>
        <title>Mi Portafolio</title>
        <meta
          name="description"
          content="Portafolio personal de desarrollador"
        />
      </Head>
      {/* Aplica el tema guardado antes del primer render para evitar flash */}
      <Script
        strategy="beforeInteractive"
        dangerouslySetInnerHTML={{
          __html: `(function(){try{var t=localStorage.getItem('theme');if(t? t==='dark' : matchMedia('(prefers-color-scheme: dark)').matches){document.documentElement.classList.add('dark')}}catch(e){}})();`,
        }}
      />

      <header className="py-4 border-b border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 flex justify-between items-center">
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">Mi Portafolio</h1>
          <nav className="flex gap-4 sm:gap-6 items-center">
            <a
              href="#proyectos"
              className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors text-gray-700 dark:text-slate-300"
            >
              Proyectos
            </a>
            <a
              href="#about"
              className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors text-gray-700 dark:text-slate-300"
            >
              Sobre Mí
            </a>
            <a
              href="#skills"
              className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors text-gray-700 dark:text-slate-300"
            >
              Habilidades
            </a>
            <a
              href={`https://github.com/${GITHUB_USERNAME}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300"
            >
              GitHub
            </a>
            <ThemeToggle />
          </nav>
        </div>
      </header>

      <main>
        <section className="py-24 bg-white dark:bg-slate-900">
          <div className="max-w-4xl mx-auto px-4 text-center">
            <h2 className="text-5xl font-bold mb-4 text-gray-900 dark:text-white">
              ¡Hola! Soy {GITHUB_USERNAME}
            </h2>
            <p className="text-lg text-gray-600 dark:text-slate-300">
              Desarrollador apasionado por crear experiencias web modernas y
              responsivas.
            </p>
            <div className="mt-8 flex gap-4 justify-center">
              <a
                href="#proyectos"
                className="bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white px-6 py-3 rounded-lg transition-colors"
              >
                Ver proyectos
              </a>
              <a
                href={`https://github.com/${GITHUB_USERNAME}`}
                target="_blank"
                rel="noopener noreferrer"
                className="border border-gray-300 dark:border-slate-600 text-gray-700 dark:text-slate-300 px-6 py-3 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors"
              >
                Mi GitHub
              </a>
            </div>
          </div>
        </section>

        <ProyectosSection />

        <section id="about" className="py-16 bg-white dark:bg-slate-900">
          <div className="max-w-6xl mx-auto px-4">
            <div className="grid lg:grid-cols-2 gap-16 items-center">
              <div>
                <h2 className="text-3xl font-bold mb-6 text-gray-900 dark:text-white">
                  Sobre Mí
                </h2>
                <p className="text-gray-600 dark:text-slate-300 text-lg mb-6">
                  Desarrollador apasionado por crear aplicaciones web modernas
                  y responsivas. Me enfoco en crear experiencias de usuario
                  fluidas y código limpio y mantenible.
                </p>
                <ul className="space-y-3">
                  <li className="flex items-start">
                    <span className="text-2xl">👨‍💻</span>
                    <span className="ml-3 text-gray-700 dark:text-slate-300">
                      Experto en React y Next.js
                    </span>
                  </li>
                  <li className="flex items-start">
                    <span className="text-2xl">📚</span>
                    <span className="ml-3 text-gray-700 dark:text-slate-300">
                      Aprendiz constante de nuevas tecnologías
                    </span>
                  </li>
                  <li className="flex items-start">
                    <span className="text-2xl">🚀</span>
                    <span className="ml-3 text-gray-700 dark:text-slate-300">
                      Siempre listo para nuevos desafíos
                    </span>
                  </li>
                </ul>
              </div>
              <div className="flex justify-center">
                <div className="w-64 h-64 rounded-full bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center text-6xl">
                  👨‍💻
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="skills" className="py-16 bg-gray-50 dark:bg-slate-900">
          <div className="max-w-6xl mx-auto px-4">
            <h2 className="text-3xl font-bold mb-8 text-center text-gray-900 dark:text-white">
              Habilidades
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {skills.map((skill) => (
                <div
                  key={skill.name}
                  className="bg-white dark:bg-slate-800 rounded-lg p-4 shadow-sm dark:shadow-none"
                >
                  <div className="flex justify-between mb-2">
                    <span className="text-gray-700 dark:text-slate-200 font-medium">
                      {skill.name}
                    </span>
                    <span className="text-gray-500 dark:text-slate-400">
                      {skill.level}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-gray-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className="h-full bg-blue-600 dark:bg-blue-500 rounded-full"
                      style={{ width: `${skill.level}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="py-8 bg-gray-900 dark:bg-black text-white">
        <div className="max-w-6xl mx-auto px-4">
          <p className="text-center text-gray-400 dark:text-slate-500 text-sm">
            © 2026 cxnfu • Todos los derechos reservados • Hecho con ❤️ y Next.js
          </p>
        </div>
      </footer>
    </>
  )
}
