import type { ReactNode } from 'react'
import type { BreadcrumbItem } from './breadcrumbConfig'

/** Thông tin người dùng hiện tại (lấy từ /api/auth/me qua AuthContext). */
export interface ShellUser {
  userId?: string
  name?: string
  email?: string
  roles?: string[]
  roleLabel?: string
  permissions?: string[]
  avatarUrl?: string
  avatarBg?: string
  badgeColor?: string
}

/** Mục điều hướng của Sidebar. */
export interface NavItem {
  label: string
  icon: ReactNode
  path: string
  /** Danh sách mục con (nếu là nhóm menu có thể thu gọn / hover). */
  children?: NavItem[]
  /** Hiện nếu user có ít nhất một role trong danh sách (rỗng/không có = mọi role). */
  roles?: string[]
  /** Ẩn nếu user có bất kỳ role nào trong danh sách. */
  excludeRoles?: string[]
  /** Nếu có: hiện khi user có ít nhất một permission (ưu tiên hơn roles). */
  permissionCodes?: string[]
  /** Khóa số đếm hiển thị badge, tra trong NavCounts. */
  countKey?: keyof NavCounts
}

export interface NavCounts {
  labNewOrders: number
  projectApprovals: number
  finalSubmissions: number
  auditApprovals: number
  teamInvitations: number
}

/** Props giữ tương thích với PortalLayout cũ; headerTitle/headerSubtitle không còn được hiển thị. */
export interface AppShellProps {
  children?: ReactNode
  headerTitle?: string
  headerSubtitle?: string
  headerActions?: ReactNode
  breadcrumbParent?: BreadcrumbItem
  contentMaxWidth?: number
  currentRole?: string
  currentUser?: ShellUser
  activeMenuKey?: string
}

/** Bảng màu dùng chung đồng bộ với brand #0B4F96 và theme chính. */
export const SHELL_COLORS = {
  primary: '#0B4F96',
  primaryDark: '#083A70',
  primarySoft: 'rgba(11, 79, 150, 0.08)',
  hoverBg: 'rgba(15, 23, 42, 0.05)',
  focusRing: 'rgba(11, 79, 150, 0.32)',
  text: '#0F172A',
  textMuted: '#64748B',
  border: '#CBD5E1',
  pageBg: '#E2E8F0',
  sidebarBg: '#FFFFFF',
  white: '#FFFFFF',
  navText: '#334155',
} as const

export const SIDEBAR_WIDTH_EXPANDED = 240
export const SIDEBAR_WIDTH_COLLAPSED = 72
export const TOPBAR_HEIGHT = 56
/** Cao hơn Topbar (10) và vùng nội dung để tooltip/pill không bị che. */
export const TOOLTIP_Z_INDEX = 1500
