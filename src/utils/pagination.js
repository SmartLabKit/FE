export async function getAllPages(read, params) {
  const rows = []
  const size = 100
  for (let page = 1; ; page += 1) {
    const result = await read({ ...params, page, size })
    const items = Array.isArray(result) ? result : result?.items ?? []
    rows.push(...items)
    const hasNext = result?.hasNext ?? (rows.length < result?.totalCount)
    if (!hasNext || items.length === 0) return rows
  }
}
