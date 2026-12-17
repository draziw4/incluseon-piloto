import { ArrowDown, ArrowUp, Trash2 } from "lucide-react"

type Props = {
  label: string
  index: number
  total: number
  onMove: (offset: -1 | 1) => void
  onRemove: () => void
}

const buttonClass = "flex h-11 w-11 items-center justify-center rounded-lg disabled:opacity-30"

export function SectionControls({ label, index, total, onMove, onRemove }: Props) {
  return (
    <div className="flex shrink-0">
      <button type="button" onClick={() => onMove(-1)} disabled={index === 0} aria-label={`Mover ${label} para cima`} className={`${buttonClass} text-zinc-600 hover:bg-zinc-100`}>
        <ArrowUp size={16} />
      </button>
      <button type="button" onClick={() => onMove(1)} disabled={index === total - 1} aria-label={`Mover ${label} para baixo`} className={`${buttonClass} text-zinc-600 hover:bg-zinc-100`}>
        <ArrowDown size={16} />
      </button>
      <button type="button" onClick={onRemove} disabled={total === 1} aria-label={`Remover ${label}`} className={`${buttonClass} text-red-600 hover:bg-red-50`}>
        <Trash2 size={16} />
      </button>
    </div>
  )
}
