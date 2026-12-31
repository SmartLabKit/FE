import { useLayoutEffect, useRef, useState } from 'react'

export default function useStableTableColumns(scope = '') {
  const ref = useRef(null)
  const [saved, setSaved] = useState(null)
  const layout = saved?.scope === scope ? saved : null

  useLayoutEffect(() => {
    const container = ref.current?.parentElement
    if (!layout || !container || typeof ResizeObserver === 'undefined') return undefined

    const observer = new ResizeObserver(() => {
      if (Math.round(container.getBoundingClientRect().width) !== layout.containerWidth) {
        setSaved((previous) => previous === layout ? null : previous)
      }
    })
    observer.observe(container, { box: 'border-box' })
    return () => observer.disconnect()
  }, [layout])

  const capture = () => {
    const table = ref.current
    const heading = table?.tHead?.rows[0]
    if (layout || !table?.offsetWidth || !heading) return

    setSaved({
      scope,
      containerWidth: Math.round(table.parentElement.getBoundingClientRect().width),
      tableWidth: table.getBoundingClientRect().width,
      columns: Array.from(heading.cells, (cell) => cell.getBoundingClientRect().width),
    })
  }

  return { tableProps: { ref, layout }, capture }
}
