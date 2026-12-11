import { matchPath } from 'react-router-dom'

export interface BreadcrumbItem {
  label: string
  path: string
}

export interface ResolvedBreadcrumb {
  parent?: BreadcrumbItem
  current: string
}

interface RouteConfig {
  label: string
  parentPath?: string
}

/**
 * Bảng ánh xạ các đường dẫn tĩnh trong App.jsx và Sidebar sang tên tiếng Việt.
 */
export const ROUTE_LABELS: Record<string, RouteConfig> = {
  '/dashboard': { label: 'Tổng quan' },
  '/reports': { label: 'Báo cáo' },
  '/issue-reports': { label: 'Xử lý sự cố' },
  '/profile': { label: 'Hồ sơ cá nhân' },
  '/notifications': { label: 'Thông báo' },

  // Quản trị hệ thống (Admin)
  '/admin/users': { label: 'Người dùng' },
  '/admin/roles': { label: 'Vai trò & Quyền' },
  '/admin/system-settings': { label: 'Cài đặt hệ thống' },
  '/admin/audit-logs': { label: 'Nhật ký thao tác' },

  // Học vụ & Lớp học
  '/class-setup': { label: 'Thiết lập lớp học' },
  '/class-setup/admin/semesters': { label: 'Kỳ học & Lớp môn' },
  '/class-setup/admin/courses': { label: 'Danh mục Môn học' },
  '/class-setup/admin/roster': { label: 'Quản lý lớp học' },
  '/class-setup/lecturer/classes': { label: 'Lớp giảng dạy & nhóm' },
  '/class-setup/lecturer/final-submissions': { label: 'Duyệt nộp cuối kỳ' },
  '/class-setup/student/groups': { label: 'Nhóm & Lời mời' },
  '/class-setup/student/project': { label: 'Dự án của tôi' },

  // Kho & Linh kiện
  '/class-setup/admin/components': { label: 'Quản lý linh kiện' },
  '/class-setup/admin/components/catalog': { label: 'Tra cứu linh kiện' },
  '/class-setup/admin/components/new': { label: 'Thêm linh kiện', parentPath: '/class-setup/admin/components' },
  '/class-setup/admin/components/import': { label: 'Nhập từ Excel', parentPath: '/class-setup/admin/components' },
  '/components/catalog': { label: 'Tra cứu linh kiện' },
  '/class-setup/admin/categories': { label: 'Danh mục', parentPath: '/class-setup/admin/cabinets' },
  '/class-setup/admin/lab-rooms': { label: 'Phòng lab', parentPath: '/class-setup/admin/cabinets' },
  '/class-setup/admin/lab-room-management': { label: 'Quản lý phòng lab' },
  '/class-setup/admin/cabinets': { label: 'Tủ & kiểm kê' },
  '/class-setup/admin/stock-inwards': { label: 'Tạo phiếu nhập kho', parentPath: '/class-setup/admin/stock-receipts' },
  '/class-setup/admin/stock-receipts': { label: 'Nhập kho' },
  '/class-setup/admin/inventory-ledger': { label: 'Sổ kho' },
  '/class-setup/admin/inventory-audits': { label: 'Kiểm kê tủ', parentPath: '/class-setup/admin/cabinets' },

  // Mượn / Trả linh kiện
  '/borrow/lab-orders': { label: 'Xử lý đơn mượn' },
  '/borrow/my-requests': { label: 'Mượn / Trả linh kiện' },
  '/borrow/supplementary': { label: 'Mượn bổ sung', parentPath: '/borrow/my-requests' },
  '/borrow/supplementary/create': { label: 'Tạo đơn mượn bổ sung', parentPath: '/borrow/my-requests' },
}

/**
 * Danh sách route động (chứa tham số :id) theo thứ tự ưu tiên từ cụ thể đến tổng quát.
 */
const DYNAMIC_ROUTES: Array<{ pattern: string; config: RouteConfig }> = [
  {
    pattern: '/class-setup/admin/components/:componentId/edit',
    config: { label: 'Chỉnh sửa linh kiện', parentPath: '/class-setup/admin/components' },
  },
  {
    pattern: '/class-setup/admin/components/:componentId',
    config: { label: 'Chi tiết linh kiện', parentPath: '/class-setup/admin/components' },
  },
  {
    pattern: '/components/:componentId',
    config: { label: 'Chi tiết linh kiện', parentPath: '/components/catalog' },
  },
  {
    pattern: '/class-setup/admin/cabinets/:cabinetId',
    config: { label: 'Chi tiết tủ', parentPath: '/class-setup/admin/cabinets' },
  },
  {
    pattern: '/class-setup/admin/stock-receipts/:receiptId',
    config: { label: 'Chi tiết phiếu nhập', parentPath: '/class-setup/admin/stock-receipts' },
  },
  {
    pattern: '/class-setup/admin/inventory-audits/:auditId',
    config: { label: 'Chi tiết kiểm kê', parentPath: '/class-setup/admin/cabinets' },
  },
  {
    pattern: '/class-setup/student/project/:teamId',
    config: { label: 'Chi tiết dự án', parentPath: '/class-setup/student/project' },
  },
  {
    pattern: '/borrow/requests/:id',
    config: { label: 'Chi tiết đơn mượn', parentPath: '/borrow/my-requests' },
  },
  {
    pattern: '/borrow/return-slips/:id',
    config: { label: 'Chi tiết phiếu trả', parentPath: '/borrow/lab-orders' },
  },
  {
    pattern: '/borrow/supplementary/review/:id',
    config: { label: 'Duyệt mượn bổ sung', parentPath: '/borrow/my-requests' },
  },
  {
    pattern: '/borrow/supplementary/:id',
    config: { label: 'Chi tiết mượn bổ sung', parentPath: '/borrow/my-requests' },
  },
]

/** Điều chỉnh nhãn theo vai trò đối với các route dùng chung giữa nhiều actor. */
function getRoleAwareLabel(path: string, defaultLabel: string, currentRole?: string): string {
  const role = String(currentRole || '').toUpperCase()
  if (path === '/issue-reports' && role === 'INVENTORYMANAGER') return 'Sự cố thiết bị'
  if (path === '/borrow/my-requests' && role === 'LECTURER') return 'Duyệt đề tài'
  return defaultLabel
}

/**
 * Phân giải đường dẫn hiện tại thành cấu trúc Breadcrumb tối đa 2 cấp.
 * Nếu trang con truyền subLabel (vd: mã lớp đang chọn), tự động nâng mục gốc thành cấp 1.
 */
export function resolveBreadcrumb(
  pathname: string,
  subLabel?: string | null,
  currentRole?: string,
): ResolvedBreadcrumb | null {
  let matchedPath = pathname
  let config: RouteConfig | undefined = ROUTE_LABELS[pathname]

  if (!config) {
    const dynamicMatch = DYNAMIC_ROUTES.find((entry) => matchPath({ path: entry.pattern, end: true }, pathname))
    if (dynamicMatch) {
      config = dynamicMatch.config
      matchedPath = dynamicMatch.pattern
    }
  }

  if (!config) return null

  const baseLabel = getRoleAwareLabel(matchedPath, config.label, currentRole)

  // Trang con đã có parentPath (ví dụ /components/:id, /new, /edit)
  if (config.parentPath) {
    const parentConfig = ROUTE_LABELS[config.parentPath]
    const parentLabel = parentConfig
      ? getRoleAwareLabel(config.parentPath, parentConfig.label, currentRole)
      : ''

    return {
      parent: parentLabel ? { label: parentLabel, path: config.parentPath } : undefined,
      current: subLabel || baseLabel,
    }
  }

  // Trang cấp 1 nhưng có ngữ cảnh con động (ví dụ chọn mã lớp IOT403_FA28_01 trong dropdown)
  if (subLabel) {
    return {
      parent: { label: baseLabel, path: pathname },
      current: subLabel,
    }
  }

  return { current: baseLabel }
}
