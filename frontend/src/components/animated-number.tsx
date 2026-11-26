import { useEffect, useRef, useState } from "react"

const DURATION_MS = 700

function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
}

/** Counts up from the previous value to the new one, once, with ease-out. */
export function AnimatedNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(prefersReducedMotion() ? value : 0)
  const fromRef = useRef(display)

  useEffect(() => {
    const from = fromRef.current
    if (from === value || prefersReducedMotion()) {
      fromRef.current = value
      setDisplay(value)
      return
    }

    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / DURATION_MS)
      const eased = 1 - Math.pow(1 - progress, 3)
      const next = Math.round(from + (value - from) * eased)
      setDisplay(next)
      fromRef.current = next
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])

  return (
    <>
      <span aria-hidden="true" className="tabular-nums">{display.toLocaleString("pt-BR")}</span>
      <span className="sr-only">{value.toLocaleString("pt-BR")}</span>
    </>
  )
}
