import { describe, expect, it } from "vitest"

import { moveItem, withKeys, withoutKeys } from "./section-list"

describe("lista de seções", () => {
  it("move sem passar dos limites", () => {
    expect(moveItem(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"])
    expect(moveItem(["a", "b"], 0, -1)).toEqual(["a", "b"])
    expect(moveItem(["a", "b"], 1, 1)).toEqual(["a", "b"])
  })

  it("não envia as chaves internas para a API", () => {
    const sections = [{ title: "1", content: "x" }]
    const keyed = withKeys(sections)
    expect(keyed[0].key).toBeTruthy()
    expect(withoutKeys(keyed)).toEqual(sections)
  })
})
