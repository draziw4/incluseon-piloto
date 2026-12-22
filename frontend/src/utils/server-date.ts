/** A API envia as datas em UTC, sem indicar o fuso. */
export function parseServerDate(value: string) {
  return new Date(/(Z|[+-]\d{2}:\d{2})$/.test(value) ? value : `${value}Z`)
}
