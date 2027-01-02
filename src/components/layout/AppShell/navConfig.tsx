import {
  Category as CategoryIcon,
  CompareArrows as BorrowReturnIcon,
  AssignmentTurnedIn as ApprovalsIcon,
  People as PeopleIcon,
  Security as SecurityIcon,
  School as SchoolIcon,
  Groups as GroupsIcon,
  MenuBook as MenuBookIcon,
  Tune as TuneIcon,
  Dashboard as DashboardIcon,
  Assessment as ReportIcon,
  FactCheck as FinalSubmissionIcon,
  ReportProblem as IssueIcon,
  MeetingRoom as RoomIcon,
  History as AuditLogIcon,
  Inventory2Outlined as WarehouseIcon,
} from '@mui/icons-material'
import type { NavItem, ShellUser } from './types'

/** Danh sách điều hướng đầy đủ; việc ẩn/hiện do filterNavItems quyết định theo role/permission. */
export const NAV_ITEMS: NavItem[] = [
  { label: 'Tổng quan', icon: <DashboardIcon fontSize="small" />, path: '/dashboard', roles: ['Admin', 'InventoryManager', 'LabStaff', 'Lecturer'] },
  { label: 'Báo cáo', icon: <ReportIcon fontSize="small" />, path: '/reports', roles: ['Admin', 'InventoryManager', 'LabStaff', 'Lecturer'] },
  // Sinh viên
  { label: 'Nhóm & lời mời', icon: <GroupsIcon fontSize="small" />, path: '/class-setup/student/groups', roles: ['Student'], countKey: 'teamInvitations' },
  { label: 'Đề tài của tôi', icon: <MenuBookIcon fontSize="small" />, path: '/class-setup/student/project', roles: ['Student'] },
  { label: 'Mượn / Trả linh kiện', icon: <BorrowReturnIcon fontSize="small" />, path: '/borrow/my-requests', roles: ['Student'] },

  // Giảng viên
  {
    label: 'Quản lý lớp học',
    icon: <SchoolIcon fontSize="small" />,
    path: '#group-lecturer-classes',
    children: [
      { label: 'Lớp học & nhóm', icon: <GroupsIcon fontSize="small" />, path: '/class-setup/lecturer/classes', roles: ['Lecturer'] },
      { label: 'Đề tài & đơn mượn', icon: <ApprovalsIcon fontSize="small" />, path: '/borrow/my-requests', roles: ['Lecturer'], countKey: 'projectApprovals' },
      { label: 'Duyệt bài cuối kỳ', icon: <FinalSubmissionIcon fontSize="small" />, path: '/class-setup/lecturer/final-submissions', roles: ['Lecturer'], excludeRoles: ['Admin'], countKey: 'finalSubmissions' },
    ],
  },

  // Học vụ (Admin)
  {
    label: 'Học vụ & lớp học',
    icon: <SchoolIcon fontSize="small" />,
    path: '#group-admin-academic',
    roles: ['Admin'],
    children: [
      { label: 'Học kỳ & lớp học', icon: <SchoolIcon fontSize="small" />, path: '/class-setup/admin/semesters', roles: ['Admin'] },
      { label: 'Danh mục môn học', icon: <MenuBookIcon fontSize="small" />, path: '/class-setup/admin/courses', roles: ['Admin'] },
      { label: 'Danh sách lớp & phân công', icon: <ApprovalsIcon fontSize="small" />, path: '/class-setup/admin/roster', roles: ['Admin'] },
    ],
  },

  // Vận hành phòng lab (Admin)
  {
    label: 'Vận hành phòng lab',
    icon: <RoomIcon fontSize="small" />,
    path: '#group-admin-lab-ops',
    roles: ['Admin'],
    children: [
      { label: 'Quản lý linh kiện', icon: <CategoryIcon fontSize="small" />, path: '/class-setup/admin/components', roles: ['Admin'] },
      { label: 'Danh mục linh kiện', icon: <CategoryIcon fontSize="small" />, path: '/class-setup/admin/categories', roles: ['Admin'] },
      { label: 'Tủ lưu trữ', icon: <RoomIcon fontSize="small" />, path: '/class-setup/admin/cabinets', roles: ['Admin'] },
      { label: 'Quản lý phòng lab', icon: <RoomIcon fontSize="small" />, path: '/class-setup/admin/lab-room-management', roles: ['Admin'] },
      { label: 'Sự cố linh kiện', icon: <IssueIcon fontSize="small" />, path: '/issue-reports', roles: ['Admin'] },
      { label: 'Xử lý đơn', icon: <BorrowReturnIcon fontSize="small" />, path: '/borrow/lab-orders', roles: ['Admin'], countKey: 'labNewOrders' },
      { label: 'Phiếu xuất hủy', icon: <IssueIcon fontSize="small" />, path: '/class-setup/admin/stock-disposals', roles: ['Admin'] },
    ],
  },

  // Kho & linh kiện (gom nhóm gọn gàng)
  {
    label: 'Vận hành kho',
    icon: <WarehouseIcon fontSize="small" />,
    path: '#group-warehouse',
    children: [
      { label: 'Nhập kho', icon: <ApprovalsIcon fontSize="small" />, path: '/class-setup/admin/stock-receipts', roles: ['InventoryManager'] },
      { label: 'Phiếu xuất hủy', icon: <IssueIcon fontSize="small" />, path: '/class-setup/admin/stock-disposals', roles: ['InventoryManager'], excludeRoles: ['Admin'] },
      { label: 'Kiểm kê', icon: <ApprovalsIcon fontSize="small" />, path: '/class-setup/admin/inventory-audits', roles: ['InventoryManager'], countKey: 'auditApprovals' },
      { label: 'Sổ kho', icon: <AuditLogIcon fontSize="small" />, path: '/class-setup/admin/inventory-ledger', roles: ['InventoryManager'] },
    ],
  },
  {
    label: 'Vận hành phòng lab',
    icon: <CategoryIcon fontSize="small" />,
    path: '#group-catalog',
    children: [
      { label: 'Tra cứu linh kiện', icon: <CategoryIcon fontSize="small" />, path: '/components/catalog', roles: ['Lecturer', 'Student'] },
      { label: 'Quản lý linh kiện', icon: <CategoryIcon fontSize="small" />, path: '/class-setup/admin/components', roles: ['InventoryManager'], excludeRoles: ['Admin'] },
      { label: 'Danh mục linh kiện', icon: <CategoryIcon fontSize="small" />, path: '/class-setup/admin/categories', roles: ['InventoryManager'], excludeRoles: ['Admin'] },
      { label: 'Tủ lưu trữ', icon: <RoomIcon fontSize="small" />, path: '/class-setup/admin/cabinets', roles: ['InventoryManager'], excludeRoles: ['Admin'] },
      { label: 'Quản lý phòng lab', icon: <RoomIcon fontSize="small" />, path: '/class-setup/admin/lab-room-management', permissionCodes: ['COMPONENT_MANAGE', 'USER_MANAGE'], excludeRoles: ['Admin'] },
      { label: 'Sự cố linh kiện', icon: <IssueIcon fontSize="small" />, path: '/issue-reports', roles: ['InventoryManager'], excludeRoles: ['Admin', 'LabStaff'] },
    ],
  },

  // Bàn giao, trả đồ, sự cố & lưu trữ tại Lab (LabStaff)
  {
    label: 'Vận hành phòng lab',
    icon: <BorrowReturnIcon fontSize="small" />,
    path: '#group-lab-ops',
    roles: ['LabStaff'],
    children: [
      { label: 'Quản lý linh kiện', icon: <CategoryIcon fontSize="small" />, path: '/class-setup/admin/components', roles: ['LabStaff'], excludeRoles: ['Admin'] },
      { label: 'Tủ lưu trữ', icon: <RoomIcon fontSize="small" />, path: '/class-setup/admin/cabinets', roles: ['LabStaff'], excludeRoles: ['Admin'] },
      { label: 'Kiểm kê', icon: <ApprovalsIcon fontSize="small" />, path: '/class-setup/admin/inventory-audits', roles: ['LabStaff'], countKey: 'auditApprovals' },
      { label: 'Xử lý sự cố', icon: <IssueIcon fontSize="small" />, path: '/issue-reports', roles: ['LabStaff'], excludeRoles: ['Admin'] },
      { label: 'Xử lý đơn', icon: <BorrowReturnIcon fontSize="small" />, path: '/borrow/lab-orders', roles: ['LabStaff'], excludeRoles: ['Admin'], countKey: 'labNewOrders' },
    ],
  },

  // Quản trị hệ thống (Admin)
  {
    label: 'Quản trị hệ thống',
    icon: <SecurityIcon fontSize="small" />,
    path: '#group-admin-system',
    roles: ['Admin'],
    children: [
      { label: 'Người dùng', icon: <PeopleIcon fontSize="small" />, path: '/admin/users', roles: ['Admin'] },
      { label: 'Vai trò & quyền', icon: <SecurityIcon fontSize="small" />, path: '/admin/roles', roles: ['Admin'] },
      { label: 'Cài đặt hệ thống', icon: <TuneIcon fontSize="small" />, path: '/admin/system-settings', roles: ['Admin'] },
      { label: 'Nhật ký thao tác', icon: <AuditLogIcon fontSize="small" />, path: '/admin/audit-logs', roles: ['Admin'] },
    ],
  },
]

/** Chuẩn hóa danh sách role của user thành chữ hoa để so sánh. */
export function getUserRoles(user: ShellUser): string[] {
  return (user.roles || (user.roleLabel ? [user.roleLabel] : [])).map((r) => String(r).toUpperCase())
}

/** Lọc mục điều hướng theo role/permission của user hiện tại (hỗ trợ nhóm con). */
export function filterNavItems(
  items: NavItem[],
  user: ShellUser,
  hasPermission: (code: string) => boolean,
): NavItem[] {
  const userRoles = getUserRoles(user)
  const hasRole = (...targets: string[]) => targets.some((r) => userRoles.includes(r.toUpperCase()))

  const canSee = (item: NavItem) => {
    if (item.excludeRoles?.some((r) => hasRole(r))) return false
    if (item.permissionCodes) return item.permissionCodes.some((p) => hasPermission(p))
    if (!item.roles || item.roles.length === 0) return true
    return item.roles.some((r) => hasRole(r))
  }

  return items.flatMap((item) => {
    if (!canSee(item)) return []
    if (!item.children) return [item]
    const visibleChildren = filterNavItems(item.children, user, hasPermission)
    if (visibleChildren.length === 0) return []
    if (visibleChildren.length === 1) return visibleChildren
    return [{ ...item, children: visibleChildren }]
  })
}

/**
 * Xác định mục đang active. Một số mục gom nhiều route con nên dùng startsWith;
 * các mục còn lại so khớp chính xác pathname.
 */
export function isNavActive(item: NavItem, pathname: string, activeMenuKey?: string): boolean {
  if (item.children?.length) {
    return item.children.some((child) => isNavActive(child, pathname, activeMenuKey))
  }
  const starts = (prefix: string) => pathname.startsWith(prefix)

  switch (item.path) {
    case '/admin/users':
      return starts('/admin/users')
    case '/admin/roles':
      return starts('/admin/roles')
    case '/admin/system-settings':
      return starts('/admin/system-settings')
    case '/components/catalog':
      return starts('/components') || pathname === '/class-setup/admin/components/catalog'
    case '/class-setup/admin/components':
      return starts('/class-setup/admin/components') && !pathname.includes('/catalog')
    case '/class-setup/admin/categories':
      return starts('/class-setup/admin/categories')
    case '/class-setup/admin/cabinets':
      return (
        starts('/class-setup/admin/lab-rooms') ||
        starts('/class-setup/admin/cabinets')
      )
    case '/class-setup/admin/inventory-audits':
      return starts('/class-setup/admin/inventory-audits')
    case '/class-setup/admin/stock-disposals':
      return starts('/class-setup/admin/stock-disposals')
    case '/class-setup/admin/stock-receipts':
      return starts('/class-setup/admin/stock-receipts') || starts('/class-setup/admin/stock-inwards')
    case '/class-setup/student/project':
      return starts('/class-setup/student/project')
    case '/class-setup/lecturer/classes':
      return starts('/class-setup/lecturer/classes')
    case '/borrow/my-requests':
      return starts('/borrow') || activeMenuKey === 'borrow' || activeMenuKey === 'handover'
    default:
      return pathname === item.path
  }
}
