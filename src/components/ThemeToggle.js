import { useEffect, useState } from "react"

function resolveInitialTheme() {
  try {
    const stored = localStorage.getItem("theme")
    if (stored === "dark" || stored === "light") return stored
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light"
  } catch {
    return "light"
  }
}

export default function ThemeToggle() {
  const [theme, setTheme] = useState(null)

  useEffect(() => {
    const initial = resolveInitialTheme()
    document.documentElement.classList.toggle("dark", initial === "dark")
    setTheme(initial)

    // Sigue al sistema si el usuario no eligió explícitamente
    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const onSystemChange = (e) => {
      if (!localStorage.getItem("theme")) {
        document.documentElement.classList.toggle("dark", e.matches)
        setTheme(e.matches ? "dark" : "light")
      }
    }
    media.addEventListener("change", onSystemChange)
    return () => media.removeEventListener("change", onSystemChange)
  }, [])

  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark"
    setTheme(next)
    document.documentElement.classList.toggle("dark", next === "dark")
    try {
      localStorage.setItem("theme", next)
    } catch {
      // almacenamiento no disponible: solo cambia en la sesión
    }
  }

  if (theme === null) {
    return <div className="w-9 h-9" aria-hidden="true" />
  }

  return (
    <button
      onClick={toggle}
      aria-label={theme === "dark" ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
      title={theme === "dark" ? "Tema claro" : "Tema oscuro"}
      className="w-9 h-9 flex items-center justify-center rounded-lg border border-gray-300 dark:border-gray-600 text-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
    >
      {theme === "dark" ? "☀️" : "🌙"}
    </button>
  )
}
