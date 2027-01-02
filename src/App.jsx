import { Suspense, lazy } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Box, CircularProgress } from '@mui/material'

import { AuthProvider } from './context/AuthContext'
import { BreadcrumbProvider } from './context/BreadcrumbContext'
import { ColorModeProvider, isPublicLightRoute } from './context/ColorModeContext.jsx'
import RequireRole from './components/common/RequireRole'

const HomePage = lazy(() => import('./pages/HomePage'))
const AuthLayout = lazy(() => import('./pages/Auth/AuthLayout.jsx'))
const Login = lazy(() => import('./pages/Login/Login.jsx'))
const ForgotPassword = lazy(() => import('./pages/Auth/ForgotPassword.jsx'))
const ResetPassword = lazy(() => import('./pages/Auth/ResetPassword.jsx'))
const Users = lazy(() => import('./pages/Users/Users.jsx'))
const Roles = lazy(() => import('./pages/Roles/Roles.jsx'))
const SystemSettings = lazy(() => import('./pages/Admin/SystemSettings.jsx'))
const AuditLogs = lazy(() => import('./pages/Admin/AuditLogs.jsx'))
const Profile = lazy(() => import('./pages/Profile/Profile.jsx'))
const ClassSetup = lazy(() => import('./pages/ClassSetup/ClassSetup.jsx'))
const Components = lazy(() => import('./pages/Components/Components.jsx'))
const ComponentCatalog = lazy(() => import('./pages/Components/ComponentCatalog.jsx'))
const ComponentDetail = lazy(() => import('./pages/Components/ComponentDetail.jsx'))
const NewComponent = lazy(() => import('./pages/Components/NewComponent.jsx'))
const ComponentExcelImport = lazy(() => import('./pages/Components/ComponentExcelImport.jsx'))
const StockInwards = lazy(() => import('./pages/Components/StockInwards.jsx'))

const CreateSupplementaryBorrow = lazy(() => import('./pages/Borrowing/CreateSupplementaryBorrow.jsx'))
const SupplementaryBorrowList = lazy(() => import('./pages/Borrowing/SupplementaryBorrowList.jsx'))
const BorrowRequestDetail = lazy(() => import('./pages/Borrowing/BorrowRequestDetail.jsx'))
const ReturnSlipDetail = lazy(() => import('./pages/Borrowing/ReturnSlipDetail.jsx'))
const LabBorrowManagement = lazy(() => import('./pages/Borrowing/LabBorrowManagement.jsx'))

const InventorySetup = lazy(() => import('./pages/Components/InventorySetup.jsx'))
const LabRoomManagement = lazy(() => import('./pages/Components/LabRoomManagement.jsx'))
const CabinetDetail = lazy(() => import('./pages/Components/CabinetDetail.jsx'))
const StockReceipts = lazy(() => import('./pages/Components/StockReceipts.jsx'))
const StockReceiptDetail = lazy(() => import('./pages/Components/StockReceiptDetail.jsx'))
const StockDisposals = lazy(() => import('./pages/Components/StockDisposals.jsx'))
const InventoryLedger = lazy(() => import('./pages/Components/InventoryLedger.jsx'))
const InventoryAudits = lazy(() => import('./pages/Components/InventoryAudits.jsx'))
const InventoryAuditDetail = lazy(() => import('./pages/Components/InventoryAuditDetail.jsx'))
const ProjectManagement = lazy(() => import('./pages/Projects/ProjectManagement.jsx'))
const StudentProjectList = lazy(() => import('./pages/Projects/StudentProjectList.jsx'))
const StudentGroupsPage = lazy(() => import('./pages/ClassSetup/StudentGroupsPage.jsx'))
const FinalSubmissionReview = lazy(() => import('./pages/Projects/FinalSubmissionReview.jsx'))
const Dashboard = lazy(() => import('./pages/Reports/Dashboard.jsx'))
const Reports = lazy(() => import('./pages/Reports/Reports.jsx'))
const Notifications = lazy(() => import('./pages/Notifications/Notifications.jsx'))
const IssueReports = lazy(() => import('./pages/IssueReports/IssueReports.jsx'))

function RouteFallback() {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', bgcolor: 'background.default' }}>
      <CircularProgress size={30} />
    </Box>
  )
}

function RouteAwareColorModeProvider({ children }) {
  const { pathname } = useLocation()
  return (
    <ColorModeProvider forceLight={isPublicLightRoute(pathname)}>
      {children}
    </ColorModeProvider>
  )
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <RouteAwareColorModeProvider>
          <BreadcrumbProvider>
            <Suspense fallback={<RouteFallback />}>
              <Routes>
              {/* Trang mặc định & Giới thiệu */}
              <Route path="/" element={<HomePage />} />
              <Route path="/homepage" element={<HomePage />} />

              {/* Luồng Xác thực & Tài khoản (Public) */}
              <Route element={<AuthLayout />}>
                <Route path="/login" element={<Login />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
              </Route>

              {/* Hồ sơ cá nhân & Bảo mật (Đăng nhập) */}
              <Route path="/profile" element={<RequireRole><Profile /></RequireRole>} />
              <Route path="/notifications" element={<RequireRole><Notifications /></RequireRole>} />

              {/* Quản trị Tài khoản & Phân quyền & Cài đặt (Admin) */}
              <Route path="/admin/users" element={<RequireRole roles={['Admin']}><Users /></RequireRole>} />
              <Route path="/admin/roles" element={<RequireRole roles={['Admin']}><Roles /></RequireRole>} />
              <Route path="/admin/system-settings" element={<RequireRole roles={['Admin']}><SystemSettings /></RequireRole>} />
              <Route path="/admin/audit-logs" element={<RequireRole roles={['Admin']}><AuditLogs /></RequireRole>} />

              {/* Tổng quan & Báo cáo thống kê (Admin / InventoryManager / LabStaff / Lecturer) */}
              <Route path="/dashboard" element={<RequireRole roles={['Admin', 'InventoryManager', 'LabStaff', 'Lecturer']}><Dashboard /></RequireRole>} />
              <Route path="/reports" element={<RequireRole roles={['Admin', 'InventoryManager', 'LabStaff', 'Lecturer']}><Reports /></RequireRole>} />
              <Route path="/issue-reports" element={<RequireRole roles={['Admin', 'LabStaff', 'InventoryManager']}><IssueReports /></RequireRole>} />

              {/* Class Setup Flow Routes */}
              <Route path="/class-setup" element={<RequireRole><ClassSetup /></RequireRole>} />
              <Route path="/class-setup/admin/semesters" element={<RequireRole roles={['Admin']}><ClassSetup /></RequireRole>} />
              <Route path="/class-setup/admin/courses" element={<RequireRole roles={['Admin']}><ClassSetup /></RequireRole>} />
              <Route path="/class-setup/admin/roster" element={<RequireRole roles={['Admin']}><ClassSetup /></RequireRole>} />
              <Route path="/class-setup/admin/components" element={<RequireRole roles={['Admin', 'InventoryManager', 'LabStaff']}><Components /></RequireRole>} />
              <Route path="/class-setup/admin/components/catalog" element={<RequireRole roles={['InventoryManager', 'LabStaff']}><ComponentCatalog /></RequireRole>} />
              <Route path="/class-setup/admin/components/:componentId" element={<RequireRole roles={['Admin', 'InventoryManager', 'LabStaff']}><ComponentDetail /></RequireRole>} />
              <Route path="/components/catalog" element={<RequireRole roles={['InventoryManager', 'LabStaff', 'Lecturer', 'Student']}><ComponentCatalog /></RequireRole>} />
              <Route path="/components/:componentId" element={<RequireRole roles={['InventoryManager', 'LabStaff', 'Lecturer', 'Student']}><ComponentDetail /></RequireRole>} />
              <Route path="/class-setup/admin/components/new" element={<RequireRole roles={['Admin', 'InventoryManager']}><NewComponent /></RequireRole>} />
              <Route path="/class-setup/admin/components/import" element={<RequireRole roles={['Admin', 'InventoryManager']}><ComponentExcelImport /></RequireRole>} />
              <Route path="/class-setup/admin/components/:componentId/edit" element={<RequireRole roles={['Admin', 'InventoryManager']}><NewComponent /></RequireRole>} />
              <Route path="/class-setup/admin/categories" element={<RequireRole roles={['Admin', 'InventoryManager', 'LabStaff']}><InventorySetup /></RequireRole>} />
              <Route path="/class-setup/admin/lab-rooms" element={<RequireRole roles={['InventoryManager', 'LabStaff']}><InventorySetup /></RequireRole>} />
              <Route path="/class-setup/admin/lab-room-management" element={<RequireRole roles={['Admin', 'InventoryManager']}><LabRoomManagement /></RequireRole>} />
              <Route path="/class-setup/admin/cabinets" element={<RequireRole roles={['Admin', 'InventoryManager', 'LabStaff']}><InventorySetup /></RequireRole>} />
              <Route path="/class-setup/admin/cabinets/:cabinetId" element={<RequireRole roles={['Admin', 'InventoryManager', 'LabStaff']}><CabinetDetail /></RequireRole>} />
              <Route path="/class-setup/admin/stock-inwards" element={<RequireRole roles={['InventoryManager']}><StockInwards /></RequireRole>} />
              <Route path="/class-setup/admin/stock-receipts" element={<RequireRole roles={['InventoryManager']}><StockReceipts /></RequireRole>} />
              <Route path="/class-setup/admin/stock-receipts/:receiptId" element={<RequireRole roles={['InventoryManager', 'Admin']}><StockReceiptDetail /></RequireRole>} />
              <Route path="/class-setup/admin/stock-disposals" element={<RequireRole roles={['InventoryManager', 'Admin']}><StockDisposals /></RequireRole>} />
              <Route path="/class-setup/admin/inventory-ledger" element={<RequireRole roles={['InventoryManager']}><InventoryLedger /></RequireRole>} />
              <Route path="/class-setup/admin/inventory-audits" element={<RequireRole roles={['InventoryManager', 'LabStaff']}><InventoryAudits /></RequireRole>} />
              <Route path="/class-setup/admin/inventory-audits/:auditId" element={<RequireRole roles={['InventoryManager', 'LabStaff']}><InventoryAuditDetail /></RequireRole>} />
              <Route path="/class-setup/lecturer/classes" element={<RequireRole roles={['Lecturer']}><ClassSetup /></RequireRole>} />
              <Route path="/class-setup/lecturer/final-submissions" element={<RequireRole roles={['Lecturer', 'Admin']}><FinalSubmissionReview /></RequireRole>} />
              <Route path="/class-setup/student/groups" element={<RequireRole roles={['Student']}><StudentGroupsPage /></RequireRole>} />
              <Route path="/class-setup/student/project" element={<RequireRole roles={['Student']}><StudentProjectList /></RequireRole>} />
              <Route path="/class-setup/student/project/:teamId" element={<RequireRole roles={['Student']}><ProjectManagement /></RequireRole>} />

              {/* Đơn mượn & mượn bổ sung */}
              <Route path="/borrow/lab-orders" element={<RequireRole roles={['LabStaff', 'Admin']}><LabBorrowManagement /></RequireRole>} />
              <Route path="/borrow/my-requests" element={<RequireRole roles={['Student', 'Lecturer']}><SupplementaryBorrowList /></RequireRole>} />
              <Route path="/borrow/requests/:id" element={<RequireRole><BorrowRequestDetail /></RequireRole>} />
              <Route path="/borrow/return-slips/:id" element={<RequireRole><ReturnSlipDetail /></RequireRole>} />
              <Route path="/borrow/supplementary" element={<RequireRole roles={['Student', 'Lecturer']}><SupplementaryBorrowList /></RequireRole>} />
              <Route path="/borrow/supplementary/create" element={<RequireRole roles={['Student']}><CreateSupplementaryBorrow /></RequireRole>} />

              {/* Đường dẫn không tồn tại */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BreadcrumbProvider>
        </RouteAwareColorModeProvider>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
