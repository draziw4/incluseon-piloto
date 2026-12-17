/** Item de uma lista editável, com chave estável para o React. */
export type Keyed<T> = T & { key: string }

export function withKeys<T extends object>(items: T[]): Keyed<T>[] {
  return items.map((item) => ({ ...item, key: crypto.randomUUID() }))
}

export function withoutKeys<T extends object>(items: Keyed<T>[]): T[] {
  return items.map((item) => {
    const copy: Partial<Keyed<T>> = { ...item }
    delete copy.key
    return copy as T
  })
}

export function moveItem<T>(items: T[], index: number, offset: -1 | 1): T[] {
  const target = index + offset
  if (target < 0 || target >= items.length) return items
  const next = [...items]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}
