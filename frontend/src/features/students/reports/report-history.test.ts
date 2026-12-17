import { describe, expect, it } from "vitest"

import { filterByDay, groupByMonth, localDay } from "./report-history"

// Data local convertida para o formato da API (UTC, sem fuso), para o teste
// valer em qualquer fuso horário.
function fromLocal(year: number, month: number, day: number, hour = 12) {
  return { created_at: new Date(year, month - 1, day, hour).toISOString().replace("Z", "") }
}

describe("histórico de estudos de caso", () => {
  it("usa o dia local, mesmo perto da meia-noite", () => {
    expect(localDay(fromLocal(2026, 12, 16, 23).created_at)).toBe("2026-12-16")
    expect(localDay(fromLocal(2026, 12, 16, 0).created_at)).toBe("2026-12-16")
  })

  it("separa por mês, do mais recente para o mais antigo", () => {
    const groups = groupByMonth([
      fromLocal(2025, 12, 5),
      fromLocal(2026, 12, 1),
      fromLocal(2026, 11, 30, 23),
      fromLocal(2026, 12, 16),
    ])
    expect(groups.map((group) => [group.key, group.items.length])).toEqual([
      ["2026-12", 2],
      ["2026-11", 1],
      ["2025-12", 1],
    ])
    expect(groups[0].label).toBe("Dezembro de 2026")
    expect(localDay(groups[0].items[0].created_at)).toBe("2026-12-16")
  })

  it("filtra incluindo o primeiro e o último dia", () => {
    const items = [fromLocal(2026, 12, 1, 0), fromLocal(2026, 12, 10), fromLocal(2026, 12, 16, 23)]
    expect(filterByDay(items, "2026-12-01", "2026-12-16")).toHaveLength(3)
    expect(filterByDay(items, "2026-12-02", "")).toHaveLength(2)
    expect(filterByDay(items, "", "2026-12-10")).toHaveLength(2)
    expect(filterByDay(items, "", "")).toHaveLength(3)
  })
})
