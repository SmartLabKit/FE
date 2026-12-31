import { useEffect, useState } from 'react'

type GroupStates = Record<string, boolean>

const STORAGE_KEY = 'smartlabkit.sidebar.groups'
const cachedGroups = new Map<string, GroupStates>()

function readGroups(key: string): GroupStates {
  const cached = cachedGroups.get(key)
  if (cached) return cached

  try {
    const stored = JSON.parse(window.sessionStorage.getItem(key) ?? '{}')
    return Object.fromEntries(Object.entries(stored ?? {}).filter(([, open]) => typeof open === 'boolean')) as GroupStates
  } catch {
    return {}
  }
}

export function useSidebarGroups(userId: string | undefined, activeGroupPaths: string[]) {
  const key = userId ? `${STORAGE_KEY}.${userId}` : STORAGE_KEY
  const [stored, setStored] = useState(() => ({ key, groups: readGroups(key) }))
  const groups = stored.key === key ? stored.groups : readGroups(key)

  // Mở nhóm đang xem lần đầu, giữ nguyên lựa chọn đóng hoặc mở trước đó.
  const newActiveGroups = activeGroupPaths.filter((path) => groups[path] === undefined)
  const openGroups = newActiveGroups.length > 0
    ? { ...groups, ...Object.fromEntries(newActiveGroups.map((path) => [path, true])) }
    : groups
  if (stored.key !== key || openGroups !== groups) setStored({ key, groups: openGroups })

  // AppShell được dựng lại khi chuyển trang, nên ghi nhớ nhóm theo tab và tài khoản.
  useEffect(() => {
    cachedGroups.set(stored.key, stored.groups)
    try {
      window.sessionStorage.setItem(stored.key, JSON.stringify(stored.groups))
    } catch {
      // Trạng thái vẫn được giữ trong bộ nhớ khi trình duyệt chặn bộ nhớ phiên.
    }
  }, [stored])

  const toggleGroup = (path: string) => {
    setStored((current) => ({ ...current, groups: { ...current.groups, [path]: !current.groups[path] } }))
  }

  return { openGroups, toggleGroup }
}
