type Props = {
  label: string
  rows?: number
  variant?: "list" | "cards"
  className?: string
}

/** Shimmering placeholder; the label is announced to screen readers. */
export function LoadingSkeleton({ label, rows = 3, variant = "list", className = "" }: Props) {
  const items = Array.from({ length: rows }, (_, index) => index)

  return (
    <div
      role="status"
      aria-live="polite"
      className={`motion-notice rounded-2xl border border-blue-100 bg-white p-5 shadow-sm ${className}`}
    >
      <span className="sr-only">{label}</span>
      {variant === "cards" ? (
        <div aria-hidden="true" className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <div key={item} className="space-y-3 rounded-2xl border border-blue-50 p-5">
              <div className="skeleton h-5 w-2/3 rounded-md" />
              <div className="skeleton h-3 w-1/3 rounded-md" />
              <div className="skeleton h-3 w-full rounded-md" />
              <div className="skeleton h-3 w-5/6 rounded-md" />
            </div>
          ))}
        </div>
      ) : (
        <div aria-hidden="true" className="space-y-4">
          {items.map((item) => (
            <div key={item} className="flex items-center gap-4">
              <div className="skeleton h-10 w-10 shrink-0 rounded-xl" />
              <div className="flex-1 space-y-2">
                <div className="skeleton h-3.5 rounded-md" style={{ width: `${70 - item * 12}%` }} />
                <div className="skeleton h-3 w-1/3 rounded-md" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
