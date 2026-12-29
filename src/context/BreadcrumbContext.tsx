import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'

interface BreadcrumbContextValue {
  /** Nhãn ngữ cảnh cấp 2 do trang con đẩy lên (vd: mã lớp IOT403_FA28_01). */
  subLabel: string | null
  setSubLabel: (label: string | null) => void
  /** Thông tin phụ hiển thị cạnh tiêu đề Topbar (vd: khoảng ngày báo cáo). */
  meta: string | null
  setMeta: (meta: string | null) => void
}

const BreadcrumbContext = createContext<BreadcrumbContextValue>({
  subLabel: null,
  setSubLabel: () => {},
  meta: null,
  setMeta: () => {},
})

/**
 * Provider chia sẻ nhãn breadcrumb động giữa các trang con và Topbar.
 * Tự động xóa nhãn phụ mỗi khi chuyển sang đường dẫn khác để tránh sót dữ liệu cũ.
 */
export function BreadcrumbProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const [subLabel, setSubLabel] = useState<string | null>(null)
  const [meta, setMeta] = useState<string | null>(null)

  useEffect(() => {
    setSubLabel(null)
    setMeta(null)
  }, [pathname])

  return (
    <BreadcrumbContext.Provider value={{ subLabel, setSubLabel, meta, setMeta }}>
      {children}
    </BreadcrumbContext.Provider>
  )
}

export function useBreadcrumb() {
  return useContext(BreadcrumbContext)
}

/**
 * Hook tiện ích để trang con đồng bộ nhãn cấp 2 lên Topbar theo state hiện tại
 * (vd: mã lớp đang chọn trong dropdown) và tự động dọn dẹp khi rời trang.
 */
export function useBreadcrumbLabel(label?: string | null) {
  const { setSubLabel } = useBreadcrumb()

  useEffect(() => {
    const trimmed = label ? String(label).trim() : ''
    setSubLabel(trimmed || null)
    return () => {
      setSubLabel(null)
    }
  }, [label, setSubLabel])
}

/**
 * Hook tiện ích để trang con đồng bộ thông tin phụ (meta) cạnh tiêu đề Topbar
 * và tự động dọn dẹp khi rời trang.
 */
export function useBreadcrumbMeta(meta?: string | null) {
  const { setMeta } = useBreadcrumb()

  useEffect(() => {
    const trimmed = meta ? String(meta).trim() : ''
    setMeta(trimmed || null)
    return () => {
      setMeta(null)
    }
  }, [meta, setMeta])
}
