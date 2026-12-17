type Dated = { created_at: string }

export type MonthGroup<T> = {
  key: string
  label: string
  items: T[]
}

/** A API envia as datas em UTC, sem indicar o fuso. */
export function parseServerDate(value: string) {
  return new Date(/(Z|[+-]\d{2}:\d{2})$/.test(value) ? value : `${value}Z`)
}

/** Dia no fuso de quem está usando, como AAAA-MM-DD. */
export function localDay(value: string) {
  return parseServerDate(value).toLocaleDateString("sv-SE")
}

/** Os dois limites são incluídos; vazio significa sem limite. */
export function filterByDay<T extends Dated>(items: T[], from: string, to: string) {
  return items.filter((item) => {
    const day = localDay(item.created_at)
    return (!from || day >= from) && (!to || day <= to)
  })
}

/** Uma pasta por mês, da mais recente para a mais antiga. */
export function groupByMonth<T extends Dated>(items: T[]): MonthGroup<T>[] {
  const groups = new Map<string, MonthGroup<T>>()
  const newestFirst = [...items].sort(
    (a, b) => parseServerDate(b.created_at).getTime() - parseServerDate(a.created_at).getTime()
  )
  for (const item of newestFirst) {
    const key = localDay(item.created_at).slice(0, 7)
    const group = groups.get(key)
    if (group) group.items.push(item)
    else groups.set(key, { key, label: monthLabel(item.created_at), items: [item] })
  }
  return [...groups.values()]
}

function monthLabel(value: string) {
  const label = parseServerDate(value).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })
  return label.charAt(0).toUpperCase() + label.slice(1)
}
