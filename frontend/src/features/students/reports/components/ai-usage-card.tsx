import type { AIUsage } from "../types/ai-usage"

type Props = {
  usage: AIUsage
}

export function AIUsageCard({ usage }: Props) {
  const percentage =
    usage.monthly_limit > 0 ? Math.min((usage.used_this_month / usage.monthly_limit) * 100, 100) : 0

  return (
    <div className="mt-5 flex flex-col gap-2 border-t border-blue-50 pt-4 text-sm sm:flex-row sm:items-center sm:gap-4">
      <p className="text-zinc-600">
        Você gerou <strong className="text-blue-950">{usage.used_this_month} de {usage.monthly_limit}</strong> estudos neste mês
      </p>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-blue-50">
        <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${percentage}%` }} />
      </div>
    </div>
  )
}
