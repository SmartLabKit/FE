import { useCallback, useMemo, useState } from 'react'
import { runViewModeTransition } from '../components/common/ViewModeToggle'

/**
 * Compare two values cleanly for table sorting (numbers, dates, Vietnamese strings).
 * Null/undefined/empty values always sink to the bottom regardless of sort direction.
 */
export function compareValues(a, b, type = 'string') {
  const emptyA = a === null || a === undefined || a === ''
  const emptyB = b === null || b === undefined || b === ''
  if (emptyA && emptyB) return 0
  if (emptyA) return 1
  if (emptyB) return -1

  if (type === 'number') {
    return Number(a) - Number(b)
  }
  if (type === 'date') {
    const ta = new Date(a).getTime()
    const tb = new Date(b).getTime()
    const na = Number.isNaN(ta) ? 0 : ta
    const nb = Number.isNaN(tb) ? 0 : tb
    return na - nb
  }
  return String(a).localeCompare(String(b), 'vi', { numeric: true, sensitivity: 'base' })
}

/**
 * Reusable client-side table sorting hook.
 *
 * @param {Array} rows - Data array to sort
 * @param {Object} accessors - Map of columnKey -> { get: (row) => value, type?: 'string'|'number'|'date' } or (row) => value
 * @param {Object} [options]
 * @param {string|null} [options.defaultBy=null] - Initial sort column key (null = preserve input order)
 * @param {'asc'|'desc'} [options.defaultDir='asc'] - Initial sort direction
 * @param {Function} [options.onSortChange] - Optional callback (e.g. reset pagination to 0)
 */
export function useTableSort(rows, accessors, { defaultBy = null, defaultDir = 'asc', onSortChange } = {}) {
  const [sortBy, setSortBy] = useState(defaultBy)
  const [sortDir, setSortDir] = useState(defaultDir)

  const handleSort = useCallback(
    (key, initialDir = 'asc') => {
      runViewModeTransition(() => {
        if (sortBy === key) {
          const flipped = initialDir === 'asc' ? 'desc' : 'asc'
          if (sortDir === initialDir) {
            setSortDir(flipped)
          } else {
            // Bấm lần 3: trả về thứ tự mặc định của bảng
            setSortBy(defaultBy)
            setSortDir(defaultDir)
          }
        } else {
          setSortBy(key)
          setSortDir(initialDir)
        }
        if (onSortChange) onSortChange(key)
      })
    },
    [sortBy, sortDir, defaultBy, defaultDir, onSortChange]
  )

  const sortedRows = useMemo(() => {
    if (!Array.isArray(rows) || !sortBy || !accessors?.[sortBy]) {
      return Array.isArray(rows) ? rows : []
    }
    const spec = accessors[sortBy]
    const getter = typeof spec === 'function' ? spec : spec.get
    const type = typeof spec === 'function' ? 'string' : (spec.type || 'string')

    return [...rows].sort((a, b) => {
      const va = getter(a)
      const vb = getter(b)
      const emptyA = va === null || va === undefined || va === ''
      const emptyB = vb === null || vb === undefined || vb === ''
      if (emptyA && emptyB) return 0
      if (emptyA) return 1
      if (emptyB) return -1
      const cmp = compareValues(va, vb, type)
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [rows, sortBy, sortDir, accessors])

  const getSortProps = useCallback(
    (key, initialDir = 'asc') => ({
      active: sortBy === key,
      direction: sortBy === key ? sortDir : initialDir,
      onClick: () => handleSort(key, initialDir),
    }),
    [sortBy, sortDir, handleSort]
  )

  const setSort = useCallback(
    (key, dir = 'asc') => {
      setSortBy(key)
      setSortDir(dir)
      if (onSortChange) onSortChange(key)
    },
    [onSortChange]
  )

  return {
    sortBy,
    sortDir,
    handleSort,
    setSort,
    sortedRows,
    getSortProps,
  }
}
