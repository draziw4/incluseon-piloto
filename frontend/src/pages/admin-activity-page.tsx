import { useQuery } from "@tanstack/react-query"
import { Activity, AlertTriangle, PencilLine, ShieldAlert, Users, UserRoundCheck } from "lucide-react"
import { useMemo, useState } from "react"
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { api } from "@/api/client"
import { AnimatedNumber } from "@/components/animated-number"
import { LoadingSkeleton } from "@/components/loading-skeleton"
import { roleLabels } from "@/features/auth/access"

type ActivityOverview = {
  days: number
  summary: {
    events: number
    active_users: number
    active_users_today: number
    changes: number
    denied: number
    errors: number
  }
  daily: Array<{ date: string; events: number; active_users: number }>
  tools: Array<{ tool: string; events: number; users: number; changes: number }>
  users: Array<{
    id: number
    name: string
    email: string
    role: string
    last_seen: string
    events: number
    changes: number
    active_days: number
    top_tool: string | null
  }>
  recent: Array<{
    id: number
    created_at: string
    user_name: string | null
    method: string
    path: string
    tool: string
    status_code: number
  }>
}

const toolNames: Record<string, string> = {
  painel: "Painel",
  alunos: "Alunos",
  turmas: "Turmas",
  atendimentos: "Atendimentos",
  registros: "Registros de acompanhamento",
  avaliacoes: "Avaliações",
  timeline: "Timeline",
  relatorios: "Relatórios de evolução",
  metas: "PAEE, PEI e metas",
  ia: "Estudos de caso com IA",
  analises: "Métricas e análise",
  feedback: "Feedback do piloto",
  administracao: "Administração",
  login: "Login",
  notificacoes: "Notificações",
  outros: "Outros",
}

const methodVerbs: Record<string, string> = {
  GET: "consultou",
  POST: "criou",
  PUT: "atualizou",
  PATCH: "atualizou",
  DELETE: "excluiu",
}

const periods = [
  { days: 1, label: "Hoje" },
  { days: 7, label: "7 dias" },
  { days: 30, label: "30 dias" },
  { days: 90, label: "90 dias" },
]

async function getActivity(days: number) {
  const response = await api.get<ActivityOverview>("/admin/activity", { params: { days } })
  return response.data
}

const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" })
const shortDay = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "UTC" })

function relativeTime(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return "agora"
  if (minutes < 60) return `há ${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `há ${hours} h`
  const days = Math.round(hours / 24)
  return `há ${days} ${days === 1 ? "dia" : "dias"}`
}

function describeEvent(event: ActivityOverview["recent"][number]) {
  if (event.path === "/auth/login") {
    return event.status_code < 400 ? "entrou no sistema" : "tentativa de login recusada"
  }
  if (event.status_code === 403) return `acesso negado em ${toolNames[event.tool] ?? event.tool}`
  return `${methodVerbs[event.method] ?? event.method} · ${toolNames[event.tool] ?? event.tool}`
}

export function AdminActivityPage() {
  const [days, setDays] = useState(7)
  const activityQuery = useQuery({
    queryKey: ["admin-activity", days],
    queryFn: () => getActivity(days),
    refetchInterval: 60_000,
  })
  const data = activityQuery.data
  const maxToolEvents = useMemo(() => Math.max(1, ...(data?.tools.map((tool) => tool.events) ?? [])), [data])
  const chartData = useMemo(
    () => (data?.daily ?? []).map((day) => ({ ...day, label: shortDay.format(new Date(`${day.date}T00:00:00Z`)) })),
    [data],
  )

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-blue-100 bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-blue-600"><Activity size={18} />Uso do piloto</div>
            <h1 className="mt-2 text-3xl font-bold text-blue-950">Atividade no sistema</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-500">
              Quem está usando, quais ferramentas e quando. Registramos apenas a ação e a área do sistema, nunca o conteúdo dos casos. Os eventos ficam guardados por 180 dias.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {periods.map((period) => (
              <button
                key={period.days}
                type="button"
                onClick={() => setDays(period.days)}
                className={`rounded-xl px-4 py-3 text-sm font-medium transition-colors ${days === period.days ? "bg-blue-600 text-white" : "bg-blue-50 text-blue-700 hover:bg-blue-100"}`}
              >
                {period.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {activityQuery.isLoading ? <LoadingSkeleton label="Carregando atividade..." variant="cards" /> : null}
      {activityQuery.isError ? <div role="alert" className="rounded-2xl bg-red-50 p-6 text-sm text-red-700">Não foi possível carregar a atividade.</div> : null}

      {data ? (
        <>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard icon={<UserRoundCheck size={18} />} label="Ativos hoje" value={data.summary.active_users_today} />
            <StatCard icon={<Users size={18} />} label={`Ativos no período`} value={data.summary.active_users} />
            <StatCard icon={<Activity size={18} />} label="Ações registradas" value={data.summary.events} />
            <StatCard icon={<PencilLine size={18} />} label="Criações e edições" value={data.summary.changes} />
            <StatCard
              icon={<ShieldAlert size={18} />}
              label="Acessos negados"
              value={data.summary.denied}
              tone={data.summary.denied > 0 ? "warning" : "default"}
            />
          </section>

          {data.summary.errors > 0 ? (
            <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertTriangle size={18} />
              {data.summary.errors} {data.summary.errors === 1 ? "requisição terminou" : "requisições terminaram"} com erro do servidor no período. Veja os detalhes nos logs do Render.
            </div>
          ) : null}

          <section className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
            <div className="rounded-2xl border border-blue-100 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-blue-950">Profissionais ativos por dia</h2>
              <p className="text-sm text-zinc-500">Pessoas diferentes que usaram o sistema em cada dia.</p>
              <div className="mt-5 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} interval="preserveStartEnd" />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} width={32} />
                    <Tooltip
                      formatter={(value, name) => [value, name === "active_users" ? "Profissionais" : "Ações"]}
                      labelFormatter={(label) => `Dia ${label}`}
                    />
                    <Bar dataKey="active_users" fill="#2563eb" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-blue-100 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-blue-950">Ferramentas mais usadas</h2>
              <p className="text-sm text-zinc-500">Ações por área do sistema.</p>
              {data.tools.length === 0 ? <p className="mt-6 text-sm text-zinc-500">Nenhum uso no período.</p> : null}
              <ul className="mt-5 space-y-3">
                {data.tools.map((tool) => (
                  <li key={tool.tool}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="font-medium text-blue-950">{toolNames[tool.tool] ?? tool.tool}</span>
                      <span className="shrink-0 text-xs text-zinc-500">
                        {tool.events} {tool.events === 1 ? "ação" : "ações"} · {tool.users} {tool.users === 1 ? "pessoa" : "pessoas"}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-blue-50">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-[width] duration-700"
                        style={{ width: `${(tool.events / maxToolEvents) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="rounded-2xl border border-blue-100 bg-white shadow-sm">
            <div className="p-6 pb-3">
              <h2 className="text-lg font-bold text-blue-950">Quem está usando</h2>
              <p className="text-sm text-zinc-500">Profissionais com alguma ação no período, do acesso mais recente ao mais antigo.</p>
            </div>
            {data.users.length === 0 ? <p className="px-6 pb-6 text-sm text-zinc-500">Ninguém usou o sistema neste período.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="border-y border-blue-50 bg-slate-50 text-xs uppercase tracking-wide text-zinc-500">
                    <tr>
                      <th className="px-6 py-3 font-medium">Profissional</th>
                      <th className="px-3 py-3 font-medium">Perfil</th>
                      <th className="px-3 py-3 font-medium">Último acesso</th>
                      <th className="px-3 py-3 text-right font-medium">Dias ativos</th>
                      <th className="px-3 py-3 text-right font-medium">Ações</th>
                      <th className="px-3 py-3 text-right font-medium">Edições</th>
                      <th className="px-6 py-3 font-medium">Mais usa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-50">
                    {data.users.map((user) => (
                      <tr key={user.id} className="hover:bg-blue-50/40">
                        <td className="px-6 py-3">
                          <p className="font-semibold text-blue-950">{user.name}</p>
                          <p className="text-xs text-zinc-500">{user.email}</p>
                        </td>
                        <td className="px-3 py-3 text-zinc-700">{roleLabels[user.role]?.split(" — ")[0] ?? user.role}</td>
                        <td className="px-3 py-3 text-zinc-700" title={dateTime.format(new Date(user.last_seen))}>{relativeTime(user.last_seen)}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{user.active_days}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{user.events}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{user.changes}</td>
                        <td className="px-6 py-3 text-zinc-700">{user.top_tool ? toolNames[user.top_tool] ?? user.top_tool : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-blue-100 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-blue-950">Últimas ações</h2>
            <p className="text-sm text-zinc-500">As 60 ações mais recentes do período. Atualiza a cada minuto.</p>
            {data.recent.length === 0 ? <p className="mt-6 text-sm text-zinc-500">Nenhuma ação no período.</p> : null}
            <ol className="mt-5 space-y-2">
              {data.recent.map((event) => {
                const flagged = event.status_code === 403 || (event.path === "/auth/login" && (event.status_code === 401 || event.status_code === 429))
                return (
                  <li
                    key={event.id}
                    className={`flex flex-col gap-1 rounded-xl px-4 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between ${flagged ? "bg-amber-50 text-amber-900" : "bg-slate-50 text-zinc-700"}`}
                  >
                    <span>
                      <span className="font-semibold text-blue-950">{event.user_name ?? "Sem sessão"}</span>{" "}
                      {describeEvent(event)}
                      <span className="ml-2 font-mono text-xs text-zinc-400">{event.path}</span>
                    </span>
                    <time className="shrink-0 text-xs text-zinc-500" dateTime={event.created_at}>{dateTime.format(new Date(event.created_at))}</time>
                  </li>
                )
              })}
            </ol>
          </section>
        </>
      ) : null}
    </div>
  )
}

function StatCard({ icon, label, value, tone = "default" }: { icon: React.ReactNode; label: string; value: number; tone?: "default" | "warning" }) {
  return (
    <div className={`rounded-2xl border p-5 shadow-sm ${tone === "warning" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-blue-100 bg-white text-blue-950"}`}>
      <div className={`flex items-center gap-2 text-xs font-medium uppercase tracking-wide ${tone === "warning" ? "text-amber-700" : "text-blue-600"}`}>{icon}{label}</div>
      <p className="mt-2 text-3xl font-bold tabular-nums"><AnimatedNumber value={value} /></p>
    </div>
  )
}
