import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Container,
  InputAdornment,
  MenuItem,
  Paper,
  Snackbar,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  TextField,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material'
import {
  Add as AddIcon,
  Search as SearchIcon,
} from '@mui/icons-material'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import PortalLayout from '../../components/layout/PortalLayout'
import { runViewModeTransition } from '../../components/common/ViewModeToggle'
import DotStatus from '../../components/common/DotStatus'
import ProjectApprovalDialog from './ProjectApprovalDialog'
import ProjectStatusChip from '../../components/borrowing/ProjectStatusChip'
import { borrowService } from '../../services/borrowService'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import { useTableSort } from '../../hooks/useTableSort'
import { projectService } from '../../services/projectService'
import { useAuth } from '../../context/AuthContext'
import { formatVietnamDate } from '../../utils/dateFormatting'
import { BORROW_DOT_COLORS, borrowProgressOf, currentRequestOfProject, getBorrowRequestStatusMeta } from './borrowHelpers'
import LecturerBorrowTracking from './LecturerBorrowTracking'
import StudentBorrowSummary from './StudentBorrowSummary'
import { labCode, labLabel, labName } from '../../utils/labLabel'

const ACTIVE_BORROW_STATUSES = ['Pending', 'PendingApproval', 'PendingLecturer', 'Submitted', 'Approved', 'Ready', 'Borrowing']
const HISTORY_BORROW_STATUSES = ['Returned', 'ClosedWithLoss', 'Cancelled', 'Rejected']

function isRequestOverdue(borrow) {
  if (!borrow) return false
  if (borrow.status === 'Overdue') return true
  return Boolean(borrow.isOverdue) && !HISTORY_BORROW_STATUSES.includes(borrow.status)
}

/**
 * SupplementaryBorrowList Component
 * Danh sách Đơn mượn & Mượn bổ sung (MF5.1). Không có gia hạn: linh kiện được mượn theo học kỳ của lớp.
 */
export default function SupplementaryBorrowList() {
  const navigate = useNavigate()
  const location = useLocation()
  const theme = useTheme()
  const { user } = useAuth()
  const isDark = theme.palette.mode === 'dark'

  const isLecturer = user?.roleLabel === 'LECTURER' || user?.roles?.includes('Lecturer')

  const [supplementaryRequests, setSupplementaryRequests] = useState([])
  const [borrowRequests, setBorrowRequests] = useState([])
  const [loadingStudentData, setLoadingStudentData] = useState(false)
  const [studentDataError, setStudentDataError] = useState('')
  const [borrowStatusFilter, setBorrowStatusFilter] = useState('all') // 'all' | 'active' | 'overdue' | 'history'
  const [borrowSearch, setBorrowSearch] = useState('')
  const [lecturerProjects, setLecturerProjects] = useState([])
  const [classRequests, setClassRequests] = useState([])
  const [loadingLecturerProjects, setLoadingLecturerProjects] = useState(false)
  const [lecturerProjectsError, setLecturerProjectsError] = useState('')
  const [projectStatusFilter, setProjectStatusFilter] = useState('all') // 'all' | 'Submitted' | 'Approved' | 'Rejected' | 'borrow:*'
  const [projectSearch, setProjectSearch] = useState('')
  const [projectPage, setProjectPage] = useState(0)
  const PROJECT_PAGE_SIZE = 10
  const [selectedProject, setSelectedProject] = useState(null)
  // Bấm thông báo "Project chờ duyệt": ?project=<projectId> mở luôn hộp thoại duyệt của đề tài đó
  const [searchParams, setSearchParams] = useSearchParams()
  const lecturerTab = searchParams.get('tab') === 'borrows' ? 'borrows' : 'projects'
  const classFilter = searchParams.get('class') || ''
  const trackingClassId = searchParams.get('classId')
  const projectToOpen = searchParams.get('project')
  const requestToOpen = searchParams.get('request')
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' })

  const setLecturerFilter = (name, value) => {
    // BrowserRouter can still be rendering the previous URL when the next input event fires.
    const params = new URLSearchParams(window.location.search)
    if (name === 'class') params.delete('classId')
    if (value) params.set(name, value)
    else params.delete(name)
    setSearchParams(params, { replace: true })
  }
  const setLecturerTab = (value) => setLecturerFilter('tab', value === 'borrows' ? value : '')

  // Hàm tải toàn bộ dữ liệu theo vai trò (Sinh viên vs Giảng viên)
  useEffect(() => {
    if ((!projectToOpen && !requestToOpen) || lecturerProjects.length === 0) return
    const target = lecturerProjects.find((project) =>
      projectToOpen
        ? project.projectId === projectToOpen
        : project.pendingBorrowRequestId === requestToOpen
          || (project.borrowRequests || []).some((request) => request.borrowRequestId === requestToOpen))
    const timer = window.setTimeout(() => {
      if (target) setSelectedProject(target)
      const params = new URLSearchParams(window.location.search)
      params.delete('project')
      params.delete('request')
      setSearchParams(params, { replace: true })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [projectToOpen, requestToOpen, lecturerProjects, setSearchParams])

  const loadData = useCallback(async ({ silent = false } = {}) => {
    if (isLecturer) {
      if (!silent) setLoadingLecturerProjects(true)
      try {
        const [projects, requests] = await Promise.all([
          projectService.getLecturerProjects(),
          borrowService.getTeachingBorrowRequests().catch(() => []),
        ])
        const reqList = Array.isArray(requests) ? requests : []
        const projMap = new Map()
        ;(Array.isArray(projects) ? projects : []).forEach((p) => {
          if (p?.projectId) projMap.set(p.projectId, p)
        })
        setLecturerProjects([...projMap.values()])
        setClassRequests(reqList)
        setLecturerProjectsError('')
      } catch (err) {
        setLecturerProjectsError(err.message || 'Không thể tải danh sách đề tài của sinh viên.')
      } finally {
        setLoadingLecturerProjects(false)
      }
      return
    }

    if (!silent) setLoadingStudentData(true)
    setStudentDataError('')
    try {
      const overview = await borrowService.getStudentBorrowOverview()
      setBorrowRequests(overview.borrowRequests || [])
      setSupplementaryRequests(overview.supplementaryRequests || [])
      if (overview.error) {
        setStudentDataError(overview.error)
      }
    } catch (err) {
      setStudentDataError(err.message || 'Không thể tải danh sách đơn mượn của bạn.')
    } finally {
      setLoadingStudentData(false)
    }
  }, [isLecturer])

  // Tải dữ liệu ban đầu và khi tài khoản đăng nhập thay đổi
  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      if (active) loadData()
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [loadData, user?.userId])

  const refreshData = useCallback(async () => {
    await loadData()
  }, [loadData])

  // BE báo dữ liệu đổi (đề tài mới, đơn đổi trạng thái...) thì tải lại, không hiện vòng xoay
  const refreshSilently = useCallback(() => {
    loadData({ silent: true })
  }, [loadData])
  useEntityChanged(refreshSilently)

  // Lọc theo lớp, dùng chung cho tab Đề tài và tab Theo dõi mượn
  const classOptions = useMemo(() => {
    const codes = new Set()
    lecturerProjects.forEach((project) => project.classCode && codes.add(project.classCode))
    classRequests.forEach((request) => request.classCode && codes.add(request.classCode))
    return [...codes].sort()
  }, [lecturerProjects, classRequests])
  const classProjects = useMemo(
    () => lecturerProjects.filter((project) => !classFilter || project.classCode === classFilter),
    [lecturerProjects, classFilter]
  )
  const classScopedRequests = useMemo(
    () => classRequests.filter((request) => trackingClassId
      ? request.classId === trackingClassId
      : !classFilter || request.classCode === classFilter),
    [classRequests, classFilter, trackingClassId]
  )

  // Số đơn quá hạn của các lớp giảng viên dạy, hiện trên tab Theo dõi mượn
  const overdueClassRequests = useMemo(
    () => classScopedRequests.filter((request) => borrowProgressOf(request)?.key === 'overdue').length,
    [classScopedRequests]
  )

  // Xác định 1 trạng thái hiển thị duy nhất cho mỗi đề tài để bộ lọc và cột "Trạng thái" khớp nhau 1-1
  const getUnifiedProjectStatusKey = useCallback(
    (project) => {
      const isSupplementaryPending =
        Boolean(project.isSupplementary) ||
        (Boolean(project.hasPendingApproval) && project.status === 'Approved')
      if (
        isSupplementaryPending ||
        ['Submitted', 'PendingApproval', 'PendingLecturer', 'Pending'].includes(project.status) ||
        Boolean(project.hasPendingApproval)
      ) {
        return 'pending'
      }
      if (project.status === 'Approved') {
        const progressKey = borrowProgressOf(currentRequestOfProject(classRequests, project.projectId))?.key
        if (progressKey) return progressKey // 'preparing' | 'ready' | 'borrowing' | 'overdue' | 'returned'
        return 'approved'
      }
      if (project.status === 'Rejected') return 'rejected'
      return 'other'
    },
    [classRequests]
  )

  const statusCounts = useMemo(() => {
    const counts = {
      pending: 0,
      preparing: 0,
      ready: 0,
      borrowing: 0,
      overdue: 0,
      returned: 0,
      closedWithLoss: 0,
      approved: 0,
      rejected: 0,
    }
    classProjects.forEach((p) => {
      const key = getUnifiedProjectStatusKey(p)
      if (counts[key] !== undefined) counts[key] += 1
    })
    return counts
  }, [classProjects, getUnifiedProjectStatusKey])

  // Danh sách project đã lọc + sắp xếp ưu tiên việc cần xử lý lên đầu
  const filteredLecturerProjects = useMemo(() => {
    const priorityOf = (key) => {
      switch (key) {
        case 'pending': return 0
        case 'overdue': return 1
        case 'ready': return 2
        case 'preparing': return 3
        case 'borrowing': return 4
        case 'approved': return 5
        case 'returned': return 6
        case 'closedWithLoss': return 6
        case 'rejected': return 7
        default: return 8
      }
    }

    return classProjects
      .filter((project) => {
        if (projectStatusFilter !== 'all') {
          const statusKey = getUnifiedProjectStatusKey(project)
          if (projectStatusFilter === 'Submitted' && statusKey !== 'pending') return false
          if (projectStatusFilter === 'Approved' && statusKey !== 'approved') return false
          if (projectStatusFilter === 'Rejected' && statusKey !== 'rejected') return false
          if (projectStatusFilter === 'borrow:preparing' && statusKey !== 'preparing') return false
          if (projectStatusFilter === 'borrow:ready' && statusKey !== 'ready') return false
          if (projectStatusFilter === 'borrow:borrowing' && statusKey !== 'borrowing') return false
          if (projectStatusFilter === 'borrow:overdue' && statusKey !== 'overdue') return false
          if (projectStatusFilter === 'borrow:returned' && statusKey !== 'returned') return false
          if (projectStatusFilter === 'borrow:closedWithLoss' && statusKey !== 'closedWithLoss') return false
        }

        // Tìm kiếm từ khóa
        if (projectSearch.trim()) {
          const q = projectSearch.toLowerCase().trim()
          const matchTitle = project.title?.toLowerCase().includes(q)
          const matchTeam = project.teamName?.toLowerCase().includes(q)
          const matchClass = project.classCode?.toLowerCase().includes(q)
          if (!matchTitle && !matchTeam && !matchClass) {
            return false
          }
        }

        return true
      })
      .sort((a, b) => {
        const pa = priorityOf(getUnifiedProjectStatusKey(a))
        const pb = priorityOf(getUnifiedProjectStatusKey(b))
        if (pa !== pb) return pa - pb
        const ta = new Date(a.submittedAt || 0).getTime()
        const tb = new Date(b.submittedAt || 0).getTime()
        return tb - ta
      })
  }, [classProjects, getUnifiedProjectStatusKey, projectStatusFilter, projectSearch])

  const lecturerSortAccessors = useMemo(() => ({
    title: (p) => p.title || '',
    team: (p) => `${p.teamName || ''} ${p.classCode || ''}`.trim(),
    submittedAt: { get: (p) => p.submittedAt, type: 'date' },
    dueDate: {
      get: (p) => {
        const req = p.status === 'Approved' ? currentRequestOfProject(classRequests, p.projectId) : null
        return req?.dueDate || p.dueDate
      },
      type: 'date',
    },
    status: (p) => getUnifiedProjectStatusKey(p),
  }), [getUnifiedProjectStatusKey, classRequests])

  const {
    sortBy: lecturerSortBy,
    sortDir: lecturerSortDir,
    setSort: setLecturerSort,
    sortedRows: sortedLecturerProjects,
    getSortProps: getLecturerSortProps,
  } = useTableSort(filteredLecturerProjects, lecturerSortAccessors, {
    defaultBy: null,
    onSortChange: () => setProjectPage(0),
  })

  const rawLecturerSort = lecturerSortBy ? `${lecturerSortBy}:${lecturerSortDir}` : 'default'
  const lecturerSortValue = [
    'default',
    'submittedAt:desc',
    'submittedAt:asc',
    'dueDate:asc',
    'dueDate:desc',
    'title:asc',
  ].includes(rawLecturerSort)
    ? rawLecturerSort
    : 'default'

  // Thống kê đơn mượn của sinh viên theo nhóm trạng thái (đồng bộ với Mobile: Đang xử lý / Quá hạn / Lịch sử)
  const studentBorrowCounts = useMemo(() => {
    const active = borrowRequests.filter(
      (b) => ACTIVE_BORROW_STATUSES.includes(b.status) && !isRequestOverdue(b)
    ).length
    const overdue = borrowRequests.filter((b) => isRequestOverdue(b)).length
    const history = borrowRequests.filter((b) => HISTORY_BORROW_STATUSES.includes(b.status)).length
    return {
      all: borrowRequests.length,
      active,
      overdue,
      history,
    }
  }, [borrowRequests])

  const filteredBorrowRequests = useMemo(() => {
    return borrowRequests.filter((b) => {
      if (borrowStatusFilter === 'active') {
        if (!ACTIVE_BORROW_STATUSES.includes(b.status) || isRequestOverdue(b)) return false
      } else if (borrowStatusFilter === 'overdue') {
        if (!isRequestOverdue(b)) return false
      } else if (borrowStatusFilter === 'history') {
        if (!HISTORY_BORROW_STATUSES.includes(b.status)) return false
      }

      if (borrowSearch.trim()) {
        const q = borrowSearch.toLowerCase().trim()
        const matchCode = b.requestCode?.toLowerCase().includes(q)
        const matchTitle = b.projectTitle?.toLowerCase().includes(q)
        const matchClass = b.classCode?.toLowerCase().includes(q)
        const matchRoom = labLabel(b, '').toLowerCase().includes(q)
        if (!matchCode && !matchTitle && !matchClass && !matchRoom) return false
      }

      return true
    })
  }, [borrowRequests, borrowStatusFilter, borrowSearch])

  const studentSortAccessors = useMemo(() => ({
    requestCode: (b) => b.requestCode || '',
    projectTitle: (b) => b.projectTitle || '',
    classCode: (b) => b.classCode || '',
    dueDate: { get: (b) => b.dueDate, type: 'date' },
    status: (b) => (isRequestOverdue(b) ? 'Overdue' : b.status || ''),
  }), [])

  const {
    sortedRows: sortedBorrowRequests,
    getSortProps: getStudentSortProps,
  } = useTableSort(filteredBorrowRequests, studentSortAccessors, { defaultBy: null })

  const getProjectStatusChip = (status) => <ProjectStatusChip status={status} />

  // Sinh viên rút lại đơn mượn bổ sung đang chờ giảng viên duyệt
  const handleWithdrawSupplementary = async (req) => {
    if (!req?.projectId) return
    try {
      await borrowService.withdrawSupplementaryBorrow(req.projectId)
      setToast({ open: true, message: `Đã rút lại đơn mượn bổ sung ${req.requestCode || ''}.`, severity: 'success' })
      await refreshData()
    } catch (err) {
      setToast({ open: true, message: err.message || 'Không thể rút lại đơn mượn bổ sung.', severity: 'error' })
    }
  }

  return (
    <PortalLayout
      headerTitle={isLecturer ? 'Đề tài & đơn mượn' : 'Mượn / Trả linh kiện'}
      headerSubtitle={
        isLecturer
          ? 'Duyệt đề tài và mượn bổ sung của sinh viên'
          : 'Theo dõi đơn mượn và mượn bổ sung'
      }
    >
      <Container maxWidth="xl" disableGutters sx={{ maxWidth: 1240, mx: 'auto', py: 3 }}>
        {/* Header Bar */}
        <Box sx={{ mb: isLecturer ? 0 : 3, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 2 }}>
          {!isLecturer && (
            <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
              <Tooltip
                title={studentBorrowCounts.overdue > 0 ? 'Đang có đơn quá hạn nên tạm khóa tạo đơn mượn bổ sung' : ''}
                arrow
              >
                <span>
                  <Button
                    variant="contained"
                    startIcon={<AddIcon />}
                    disabled={studentBorrowCounts.overdue > 0}
                    onClick={() => navigate('/borrow/supplementary/create')}
                    sx={{
                      bgcolor: '#1F3A5F',
                      textTransform: 'none',
                      fontWeight: 700,
                      fontSize: 13,
                      borderRadius: 1.5,
                      boxShadow: 'none',
                      '&:hover': { bgcolor: '#162B47' },
                    }}
                  >
                    Tạo đơn mượn bổ sung
                  </Button>
                </span>
              </Tooltip>
            </Box>
          )}
        </Box>

        {isLecturer && (
          <Paper
            elevation={0}
            sx={{
              mb: 2,
              borderRadius: '14px',
              bgcolor: isDark ? '#18181B' : '#FFFFFF',
              border: `1px solid ${isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0'}`,
              overflow: 'hidden',
              display: 'grid',
              gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
            }}
          >
            {[
              {
                label: 'Tổng đề tài',
                value: classProjects.length.toLocaleString('vi-VN'),
                active: projectStatusFilter === 'all',
                dotColor: isDark ? '#60A5FA' : '#0B4F96',
                onClick: () => { setProjectStatusFilter('all'); setProjectPage(0) },
              },
              {
                label: 'Chờ GV duyệt',
                value: statusCounts.pending.toLocaleString('vi-VN'),
                color: statusCounts.pending > 0 ? (isDark ? '#FBBF24' : '#B45309') : null,
                dotColor: statusCounts.pending > 0 ? '#F59E0B' : (isDark ? '#52525B' : '#94A3B8'),
                active: projectStatusFilter === 'Submitted',
                onClick: () => { setProjectStatusFilter('Submitted'); setProjectPage(0) },
              },
              {
                label: 'Đang mượn',
                value: statusCounts.borrowing.toLocaleString('vi-VN'),
                color: statusCounts.borrowing > 0 ? (isDark ? '#60A5FA' : '#0B4F96') : null,
                dotColor: isDark ? '#3B82F6' : '#0B4F96',
                active: projectStatusFilter === 'borrow:borrowing',
                onClick: () => { setProjectStatusFilter('borrow:borrowing'); setProjectPage(0) },
              },
              {
                label: 'Quá hạn',
                value: statusCounts.overdue.toLocaleString('vi-VN'),
                color: statusCounts.overdue > 0 ? (isDark ? '#F87171' : '#B91C1C') : null,
                dotColor: statusCounts.overdue > 0 ? '#EF4444' : (isDark ? '#52525B' : '#94A3B8'),
                active: projectStatusFilter === 'borrow:overdue',
                onClick: () => { setProjectStatusFilter('borrow:overdue'); setProjectPage(0) },
              },
            ].map((kpi, idx) => (
              <Box
                key={kpi.label}
                onClick={kpi.onClick}
                sx={{
                  px: 2.5,
                  py: 2.25,
                  minWidth: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  bgcolor: kpi.active ? 'action.hover' : 'transparent',
                  transition: 'background-color 160ms ease',
                  '&:hover': { bgcolor: 'action.hover' },
                  borderRight: {
                    xs: idx % 2 === 0 ? `1px solid ${isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0'}` : 'none',
                    md: idx < 3 ? `1px solid ${isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0'}` : 'none',
                  },
                  borderBottom: {
                    xs: idx < 2 ? `1px solid ${isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0'}` : 'none',
                    md: 'none',
                  },
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                  <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: kpi.dotColor, flexShrink: 0 }} />
                  <Typography sx={{ fontSize: 12, fontWeight: 500, color: isDark ? '#A1A1AA' : '#64748B' }} noWrap>
                    {kpi.label}
                  </Typography>
                </Box>
                <Typography
                  sx={{
                    mt: 1.5,
                    fontSize: 'clamp(2rem, 2.5vw, 2.5rem)',
                    fontWeight: 700,
                    lineHeight: 1,
                    letterSpacing: '-0.02em',
                    color: kpi.color || (isDark ? '#FAFAFA' : '#0F172A'),
                    fontVariantNumeric: 'tabular-nums',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {kpi.value}
                </Typography>
              </Box>
            ))}
          </Paper>
        )}

        {isLecturer && (
          <Paper
            elevation={0}
            sx={{ p: { xs: 2, sm: 2.5 }, mb: 4, borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}
          >
            {/* Thanh lọc duy nhất: Tìm kiếm + Lớp + Trạng thái (gộp Đề tài & Theo dõi mượn) */}
            <Box
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 1.25,
                mb: 2,
              }}
            >
              <TextField
                placeholder="Tìm theo đề tài, nhóm, lớp..."
                size="small"
                value={projectSearch}
                onChange={(e) => { setProjectSearch(e.target.value); setProjectPage(0) }}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon sx={{ color: 'text.secondary', fontSize: 18 }} />
                      </InputAdornment>
                    ),
                  },
                }}
                sx={{ minWidth: 220, flex: '1 1 240px', maxWidth: 320 }}
              />
              <TextField
                select
                size="small"
                label="Lớp"
                value={classFilter}
                onChange={(event) => { setLecturerFilter('class', event.target.value); setProjectPage(0) }}
                slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
                sx={{ minWidth: 185 }}
              >
                <MenuItem value="">Tất cả lớp</MenuItem>
                {classFilter && !classOptions.includes(classFilter) && <MenuItem value={classFilter}>{classFilter}</MenuItem>}
                {classOptions.map((code) => (
                  <MenuItem key={code} value={code}>{code}</MenuItem>
                ))}
              </TextField>
              <TextField
                select
                size="small"
                label="Trạng thái"
                value={projectStatusFilter}
                onChange={(e) => {
                  const val = e.target.value
                  runViewModeTransition(() => {
                    setProjectStatusFilter(val)
                    setProjectPage(0)
                  })
                }}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ minWidth: 215 }}
              >
                <MenuItem value="all">Tất cả ({classProjects.length})</MenuItem>
                <MenuItem value="Submitted">Chờ GV duyệt ({statusCounts.pending})</MenuItem>
                <MenuItem value="borrow:preparing">Lab đang chuẩn bị ({statusCounts.preparing})</MenuItem>
                <MenuItem value="borrow:ready">Chờ nhận linh kiện ({statusCounts.ready})</MenuItem>
                <MenuItem value="borrow:borrowing">Đang mượn ({statusCounts.borrowing})</MenuItem>
                <MenuItem value="borrow:overdue">Quá hạn ({statusCounts.overdue})</MenuItem>
                <MenuItem value="borrow:returned">Đã trả ({statusCounts.returned})</MenuItem>
                <MenuItem value="borrow:closedWithLoss">Đã đóng ({statusCounts.closedWithLoss})</MenuItem>
                <MenuItem value="Approved">Đã duyệt ({statusCounts.approved})</MenuItem>
                <MenuItem value="Rejected">Bị từ chối ({statusCounts.rejected})</MenuItem>
              </TextField>
              <TextField
                select
                size="small"
                label="Sắp xếp"
                value={lecturerSortValue}
                onChange={(e) => {
                  const val = e.target.value
                  if (val === 'default') {
                    setLecturerSort(null, 'asc')
                  } else {
                    const [field, dir] = val.split(':')
                    setLecturerSort(field, dir)
                  }
                }}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ minWidth: 195 }}
              >
                <MenuItem value="default">Ưu tiên cần xử lý</MenuItem>
                <MenuItem value="submittedAt:desc">Ngày gửi mới nhất</MenuItem>
                <MenuItem value="submittedAt:asc">Ngày gửi cũ nhất</MenuItem>
                <MenuItem value="dueDate:asc">Hạn trả gần nhất</MenuItem>
                <MenuItem value="dueDate:desc">Hạn trả xa nhất</MenuItem>
                <MenuItem value="title:asc">Tên đề tài (A–Z)</MenuItem>
              </TextField>
            </Box>

            {lecturerProjectsError && <Alert severity="error" sx={{ mb: 2 }}>{lecturerProjectsError}</Alert>}

            {loadingLecturerProjects ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
                <CircularProgress size={32} />
              </Box>
            ) : (
              <>
                {/* Mobile card list để tránh bóp nghẹt tên đề tài và đẩy cột thao tác ra ngoài */}
                <Box sx={{ display: { xs: 'flex', md: 'none' }, flexDirection: 'column', gap: 1.5 }}>
                  {filteredLecturerProjects.length === 0 ? (
                    <Paper variant="outlined" sx={{ py: 4, px: 2, textAlign: 'center', borderColor: '#f0f2f5', color: 'text.secondary' }}>
                      {projectSearch
                        ? 'Không tìm thấy đề tài nào phù hợp với từ khóa.'
                        : 'Không có đề tài nào trong danh mục này.'}
                    </Paper>
                  ) : (
                    filteredLecturerProjects.map((project) => {
                      const isSupplementaryPending =
                        Boolean(project.isSupplementary) ||
                        (Boolean(project.hasPendingApproval) && project.status === 'Approved')
                      const isPending =
                        ['Submitted', 'PendingApproval', 'PendingLecturer', 'Pending'].includes(project.status) ||
                        isSupplementaryPending ||
                        Boolean(project.hasPendingApproval)
                      const pendingRequests = Array.isArray(project.pendingRequests) ? project.pendingRequests : []
                      const activeRequest = project.status === 'Approved'
                        ? currentRequestOfProject(classRequests, project.projectId)
                        : null
                      const borrowProgress = activeRequest ? borrowProgressOf(activeRequest) : null
                      const displayDueDate = activeRequest?.dueDate || project.dueDate
                      return (
                        <Paper key={project.projectId} variant="outlined" sx={{ p: 2, borderColor: '#e4e6ef', borderRadius: 2 }}>
                          <Typography
                            variant="body2"
                            onClick={() => setSelectedProject(project)}
                            sx={{
                              fontWeight: 800,
                              color: 'text.primary',
                              mb: 0.5,
                              cursor: 'pointer',
                              '&:hover': { color: '#1F3A5F', textDecoration: 'underline' },
                            }}
                          >
                            {project.title}
                          </Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, display: 'block', mb: 1 }}>
                            {project.teamName || '—'} · {project.classCode || '—'}
                          </Typography>
                          {pendingRequests.length > 1 && (
                            <Typography variant="caption" sx={{ display: 'block', color: '#b45309', fontWeight: 700, mb: 1 }}>
                              Tách {pendingRequests.length} đơn theo lab: {pendingRequests.map((r) => r.roomCode).join(' · ')}
                            </Typography>
                          )}
                          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, fontSize: 12, color: 'text.secondary', mb: 1.25 }}>
                            <span>Gửi: {formatVietnamDate(project.submittedAt)}</span>
                            <span>Hạn trả: {formatVietnamDate(displayDueDate)}</span>
                          </Box>
                          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, alignItems: 'center', mb: 1.5 }}>
                            {isSupplementaryPending ? (
                              <DotStatus color={BORROW_DOT_COLORS.Pending} label="Mượn thêm · Chờ duyệt" />
                            ) : project.status === 'Approved' && borrowProgress ? (
                              <DotStatus
                                color={borrowProgress.dotColor}
                                label={String(borrowProgress.label || '').split(' - ')[0]}
                              />
                            ) : (
                              getProjectStatusChip(project.status)
                            )}
                          </Box>
                          <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                            <Button
                              size="small"
                              variant={isPending ? 'contained' : 'outlined'}
                              onClick={() => setSelectedProject(project)}
                              sx={isPending ? {
                                textTransform: 'none', fontWeight: 700, fontSize: 12, borderRadius: 1.5, bgcolor: '#1F3A5F', boxShadow: 'none',
                                '&:hover': { bgcolor: '#004ca6' },
                              } : {
                                textTransform: 'none', fontWeight: 700, fontSize: 12, borderRadius: 1.5, borderColor: '#cbd5e1', color: 'text.secondary',
                              }}
                            >
                              {isPending ? (isSupplementaryPending ? 'Duyệt mượn thêm' : 'Duyệt') : 'Chi tiết'}
                            </Button>
                          </Box>
                        </Paper>
                      )
                    })
                  )}
                </Box>

                <TableContainer sx={{ display: { xs: 'none', md: 'block' }, border: '1px solid', borderColor: 'divider', borderRadius: 1.5 }}>
                  <Table size="small" sx={{ width: '100%', tableLayout: 'fixed' }}>
                    <colgroup>
                      <col style={{ width: '34%' }} />
                      <col style={{ width: '20%' }} />
                      <col style={{ width: '14%' }} />
                      <col style={{ width: '14%' }} />
                      <col style={{ width: '18%' }} />
                    </colgroup>
                    <TableHead>
                      <TableRow sx={{ bgcolor: 'action.hover' }}>
                        <TableCell sx={{ fontWeight: 700 }}>
                          <TableSortLabel {...getLecturerSortProps('title')}>Đề tài</TableSortLabel>
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                          <TableSortLabel {...getLecturerSortProps('team')}>Nhóm / Lớp</TableSortLabel>
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                          <TableSortLabel {...getLecturerSortProps('submittedAt', 'desc')}>Ngày gửi</TableSortLabel>
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                          <TableSortLabel {...getLecturerSortProps('dueDate', 'asc')}>Hạn trả</TableSortLabel>
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                          <TableSortLabel {...getLecturerSortProps('status')}>Trạng thái</TableSortLabel>
                        </TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {sortedLecturerProjects.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                            {projectSearch
                              ? 'Không tìm thấy đề tài nào phù hợp với từ khóa.'
                              : 'Không có đề tài nào trong danh mục này.'}
                          </TableCell>
                        </TableRow>
                      ) : (
                        (() => {
                          const maxPage = Math.max(0, Math.ceil(sortedLecturerProjects.length / PROJECT_PAGE_SIZE) - 1)
                          const safePage = Math.min(projectPage, maxPage)
                          return sortedLecturerProjects.slice(safePage * PROJECT_PAGE_SIZE, (safePage + 1) * PROJECT_PAGE_SIZE)
                        })().map((project) => {
                          const isSupplementaryPending =
                            Boolean(project.isSupplementary) ||
                            (Boolean(project.hasPendingApproval) && project.status === 'Approved')
                          const isPending =
                            ['Submitted', 'PendingApproval', 'PendingLecturer', 'Pending'].includes(project.status) ||
                            isSupplementaryPending ||
                            Boolean(project.hasPendingApproval)
                          const pendingRequests = Array.isArray(project.pendingRequests) ? project.pendingRequests : []
                          const activeRequest = project.status === 'Approved'
                            ? currentRequestOfProject(classRequests, project.projectId)
                            : null
                          const borrowProgress = activeRequest ? borrowProgressOf(activeRequest) : null
                          const displayDueDate = activeRequest?.dueDate || project.dueDate
                          return (
                            <TableRow
                              key={project.projectId}
                              hover
                              onClick={() => setSelectedProject(project)}
                              sx={{
                                cursor: 'pointer',
                                '&:hover': { bgcolor: 'action.hover' },
                                ...(isPending && {
                                  bgcolor: 'rgba(245, 158, 11, 0.05)',
                                  '& td:first-of-type': {
                                    borderLeft: '3px solid #d97706',
                                  },
                                }),
                              }}
                            >
                              <TableCell title={project.title} sx={{ minWidth: 220, maxWidth: 340 }}>
                                <Typography
                                  variant="body2"
                                  sx={{
                                    fontWeight: 700,
                                    color: 'text.primary',
                                    display: '-webkit-box',
                                    WebkitLineClamp: 2,
                                    WebkitBoxOrient: 'vertical',
                                    overflow: 'hidden',
                                    lineHeight: 1.4,
                                  }}
                                >
                                  {project.title}
                                </Typography>
                                {pendingRequests.length > 1 && (
                                  <Typography variant="caption" sx={{ display: 'block', color: '#b45309', fontWeight: 700, mt: 0.25 }}>
                                    Tách {pendingRequests.length} đơn theo lab: {pendingRequests.map((r) => r.roomCode).join(' · ')}
                                  </Typography>
                                )}
                              </TableCell>
                              <TableCell sx={{ whiteSpace: 'nowrap' }}>
                                <Typography variant="body2" sx={{ fontSize: 13, color: 'text.primary', fontWeight: 600 }}>
                                  {project.teamName || '—'}
                                </Typography>
                                <Typography variant="caption" sx={{ fontSize: 11.5, color: 'text.secondary', display: 'block' }}>
                                  {project.classCode || '—'}
                                </Typography>
                              </TableCell>
                              <TableCell sx={{ fontSize: 13, color: 'text.secondary', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                                {formatVietnamDate(project.submittedAt)}
                              </TableCell>
                              <TableCell sx={{ fontSize: 13, color: borrowProgress?.key === 'overdue' ? 'error.main' : 'text.primary', fontWeight: borrowProgress?.key === 'overdue' ? 700 : 500, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                                {formatVietnamDate(displayDueDate)}
                              </TableCell>
                              <TableCell sx={{ whiteSpace: 'nowrap' }}>
                                {isSupplementaryPending ? (
                                  <DotStatus color={BORROW_DOT_COLORS.Pending} label="Mượn thêm · Chờ duyệt" />
                                ) : project.status === 'Approved' && borrowProgress ? (
                                  <DotStatus
                                    color={borrowProgress.dotColor}
                                    label={String(borrowProgress.label || '').split(' - ')[0]}
                                  />
                                ) : (
                                  getProjectStatusChip(project.status)
                                )}
                              </TableCell>
                            </TableRow>
                          )
                        })
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
                {filteredLecturerProjects.length > PROJECT_PAGE_SIZE && (
                  <TablePagination
                    component="div"
                    count={filteredLecturerProjects.length}
                    page={Math.min(projectPage, Math.max(0, Math.ceil(filteredLecturerProjects.length / PROJECT_PAGE_SIZE) - 1))}
                    onPageChange={(_, next) => setProjectPage(next)}
                    rowsPerPage={PROJECT_PAGE_SIZE}
                    rowsPerPageOptions={[PROJECT_PAGE_SIZE]}
                    labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
                  />
                )}
              </>
            )}
          </Paper>
        )}

        {/* ===================== BẢNG 1: QUẢN LÝ ĐƠN MƯỢN LINH KIỆN CỦA TÔI ===================== */}
        {!isLecturer && (
          <Paper
            elevation={0}
            sx={{
              p: 3,
              mb: 4,
              borderRadius: 2,
              border: '1px solid #e4e6ef',
              bgcolor: 'background.paper',
            }}
          >
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1.5 }}>
              <Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 800, color: 'text.primary', fontSize: 16 }}>
                  Quản lý đơn mượn linh kiện của tôi
                </Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  Theo dõi tiến trình đơn mượn, đơn quá hạn và xem lại lịch sử các đơn trước đây
                </Typography>
              </Box>
              <Chip
                label={`${studentBorrowCounts.all} đơn`}
                size="small"
                sx={{ bgcolor: '#eff6ff', color: '#1F3A5F', fontWeight: 800, fontSize: 11 }}
              />
            </Box>

            {!loadingStudentData && (
              <StudentBorrowSummary
                borrowRequests={borrowRequests}
                isOverdueFn={isRequestOverdue}
                onSelectFilter={setBorrowStatusFilter}
              />
            )}

            {/* Thanh lọc trạng thái (Tất cả / Đang xử lý / Quá hạn / Lịch sử) & Tìm kiếm */}
            <Box
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1.5,
                mb: 2,
              }}
            >
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                <Button
                  size="small"
                  variant={borrowStatusFilter === 'all' ? 'contained' : 'outlined'}
                  onClick={() => setBorrowStatusFilter('all')}
                  sx={{ textTransform: 'none', borderRadius: 1.5, fontSize: 12, fontWeight: 700, py: 0.35 }}
                >
                  Tất cả ({studentBorrowCounts.all})
                </Button>
                <Button
                  size="small"
                  variant={borrowStatusFilter === 'active' ? 'contained' : 'outlined'}
                  onClick={() => setBorrowStatusFilter('active')}
                  sx={{ textTransform: 'none', borderRadius: 1.5, fontSize: 12, fontWeight: 700, py: 0.35 }}
                >
                  Đang xử lý ({studentBorrowCounts.active})
                </Button>
                <Button
                  size="small"
                  color="error"
                  variant={borrowStatusFilter === 'overdue' ? 'contained' : 'outlined'}
                  onClick={() => setBorrowStatusFilter('overdue')}
                  sx={{ textTransform: 'none', borderRadius: 1.5, fontSize: 12, fontWeight: 700, py: 0.35 }}
                >
                  Quá hạn ({studentBorrowCounts.overdue})
                </Button>
                <Button
                  size="small"
                  color="success"
                  variant={borrowStatusFilter === 'history' ? 'contained' : 'outlined'}
                  onClick={() => setBorrowStatusFilter('history')}
                  sx={{ textTransform: 'none', borderRadius: 1.5, fontSize: 12, fontWeight: 700, py: 0.35 }}
                >
                  Lịch sử ({studentBorrowCounts.history})
                </Button>
              </Box>

              <TextField
                placeholder="Tìm mã đơn, đề tài, lớp, phòng lab..."
                size="small"
                value={borrowSearch}
                onChange={(e) => setBorrowSearch(e.target.value)}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon sx={{ color: '#94a3b8', fontSize: 18 }} />
                      </InputAdornment>
                    ),
                  },
                }}
                sx={{
                  width: { xs: '100%', sm: 290 },
                  '& .MuiOutlinedInput-root': {
                    borderRadius: 1.5,
                    fontSize: 12,
                    bgcolor: 'action.hover',
                  },
                }}
              />
            </Box>

            {studentDataError && (
              <Alert
                severity="error"
                sx={{ mb: 2 }}
                action={
                  <Button color="inherit" size="small" onClick={refreshData} sx={{ textTransform: 'none', fontWeight: 700 }}>
                    Thử lại
                  </Button>
                }
              >
                {studentDataError}
              </Alert>
            )}

            {loadingStudentData ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
                <CircularProgress size={30} />
              </Box>
            ) : (
              <>
                {/* Mobile card list cho Đơn mượn của tôi để không bóp nghẹt tên đề tài và cắt cột trên 390px */}
                <Box sx={{ display: { xs: 'flex', md: 'none' }, flexDirection: 'column', gap: 1.25 }}>
                  {filteredBorrowRequests.length === 0 ? (
                    <Paper variant="outlined" sx={{ py: 3.5, px: 2, textAlign: 'center', borderColor: '#f0f2f5', color: 'text.secondary' }}>
                      {borrowSearch.trim()
                        ? 'Không tìm thấy đơn mượn nào phù hợp với từ khóa.'
                        : borrowStatusFilter === 'history'
                          ? 'Bạn chưa có đơn mượn nào trong lịch sử (Đã trả / Đã hủy / Từ chối).'
                          : borrowStatusFilter === 'overdue'
                            ? 'Không có đơn mượn nào đang quá hạn.'
                            : borrowStatusFilter === 'active'
                              ? 'Không có đơn mượn nào đang xử lý.'
                              : 'Chưa có đơn mượn nào.'}
                    </Paper>
                  ) : (
                    filteredBorrowRequests.map((b) => {
                      const overdue = isRequestOverdue(b)
                      const meta = getBorrowRequestStatusMeta(overdue ? 'Overdue' : b.status, b)
                      return (
                        <Paper key={b.borrowRequestId} variant="outlined" sx={{ p: 2, borderColor: '#e4e6ef', borderRadius: 2 }}>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 0.75 }}>
                            <Typography sx={{ fontWeight: 800, fontSize: 13, color: '#1F3A5F' }}>
                              {b.requestCode || '—'}
                            </Typography>
                            <DotStatus color={meta.dotColor} label={meta.label} />
                          </Box>
                          <Typography variant="body2" sx={{ fontWeight: 700, fontSize: 13.5, color: 'text.primary', mb: 0.5 }}>
                            {b.projectTitle || '—'}
                          </Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 0.5 }}>
                            {b.classCode || '—'}{b.teamName ? ` · ${b.teamName}` : ''} · {labCode(b, 'Phòng Lab')}
                            {typeof b.itemCount === 'number' && b.itemCount > 0 ? ` · ${b.itemCount} món` : ''}
                          </Typography>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 1 }}>
                            <Typography variant="caption" sx={{ color: overdue ? '#dc2626' : '#334155', fontWeight: 600 }}>
                              Hạn trả: {b.dueDate ? formatVietnamDate(b.dueDate) : '—'}
                            </Typography>
                            <Button
                              size="small"
                              variant="outlined"
                              onClick={() => navigate(`/borrow/requests/${b.borrowRequestId}`)}
                              sx={{ textTransform: 'none', fontWeight: 700, fontSize: 11, borderRadius: 1 }}
                            >
                              Chi tiết
                            </Button>
                          </Box>
                        </Paper>
                      )
                    })
                  )}
                </Box>

                <TableContainer sx={{ display: { xs: 'none', md: 'block' }, border: '1px solid #f0f2f5', borderRadius: 1.5 }}>
                  <Table size="small">
                    <TableHead sx={{ bgcolor: '#fafbff' }}>
                      <TableRow>
                        <TableCell sx={{ fontWeight: 800, fontSize: 11, color: '#6b7280', py: 1.2 }}>
                          <TableSortLabel {...getStudentSortProps('requestCode')}>MÃ ĐƠN</TableSortLabel>
                        </TableCell>
                        <TableCell sx={{ fontWeight: 800, fontSize: 11, color: '#6b7280' }}>
                          <TableSortLabel {...getStudentSortProps('projectTitle')}>ĐỀ TÀI / DỰ ÁN</TableSortLabel>
                        </TableCell>
                        <TableCell sx={{ fontWeight: 800, fontSize: 11, color: '#6b7280' }}>
                          <TableSortLabel {...getStudentSortProps('classCode')}>LỚP HỌC</TableSortLabel>
                        </TableCell>
                        <TableCell sx={{ fontWeight: 800, fontSize: 11, color: '#6b7280' }}>
                          <TableSortLabel {...getStudentSortProps('dueDate', 'asc')}>HẠN TRẢ</TableSortLabel>
                        </TableCell>
                        <TableCell sx={{ fontWeight: 800, fontSize: 11, color: '#6b7280' }}>
                          <TableSortLabel {...getStudentSortProps('status')}>TRẠNG THÁI</TableSortLabel>
                        </TableCell>
                        <TableCell sx={{ fontWeight: 800, fontSize: 11, color: '#6b7280', textAlign: 'right' }}>THAO TÁC</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {sortedBorrowRequests.map((b) => {
                        const overdue = isRequestOverdue(b)
                        const meta = getBorrowRequestStatusMeta(overdue ? 'Overdue' : b.status, b)
                        return (
                          <TableRow key={b.borrowRequestId} hover>
                            <TableCell sx={{ fontWeight: 800, fontSize: 13, color: '#1F3A5F', whiteSpace: 'nowrap' }}>
                              {b.requestCode || '—'}
                            </TableCell>
                            <TableCell>
                              <Typography variant="body2" sx={{ fontWeight: 700, fontSize: 13, color: 'text.primary' }}>
                                {b.projectTitle || '—'}
                              </Typography>
                              <Typography variant="caption" title={labName(b)} sx={{ color: 'text.secondary', fontSize: 11 }}>
                                {labCode(b, 'Phòng Lab')}
                                {typeof b.itemCount === 'number' && b.itemCount > 0 ? ` · ${b.itemCount} món` : ''}
                              </Typography>
                            </TableCell>
                            <TableCell sx={{ fontSize: 12, color: '#424754' }}>
                              <Typography variant="body2" sx={{ fontSize: 12, fontWeight: 600, color: 'text.secondary' }}>
                                {b.classCode || '—'}
                              </Typography>
                              {b.teamName && (
                                <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: 11 }}>
                                  {b.teamName}
                                </Typography>
                              )}
                            </TableCell>
                            <TableCell sx={{ fontSize: 12, color: overdue ? '#dc2626' : '#131b2e', fontWeight: 600, whiteSpace: 'nowrap' }}>
                              {b.dueDate ? formatVietnamDate(b.dueDate) : '—'}
                            </TableCell>
                            <TableCell>
                              <DotStatus color={meta.dotColor} label={meta.label} />
                            </TableCell>
                            <TableCell sx={{ textAlign: 'right' }}>
                              <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                                <Button
                                  size="small"
                                  variant="outlined"
                                  onClick={() => navigate(`/borrow/requests/${b.borrowRequestId}`)}
                                  sx={{ textTransform: 'none', fontWeight: 700, fontSize: 11, borderRadius: 1 }}
                                >
                                  Chi tiết
                                </Button>
                              </Box>
                            </TableCell>
                          </TableRow>
                        )
                      })}
                      {filteredBorrowRequests.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={6} align="center" sx={{ py: 3.5, color: 'text.secondary' }}>
                            {borrowSearch.trim()
                              ? 'Không tìm thấy đơn mượn nào phù hợp với từ khóa.'
                              : borrowStatusFilter === 'history'
                                ? 'Bạn chưa có đơn mượn nào trong lịch sử (Đã trả / Đã hủy / Từ chối).'
                                : borrowStatusFilter === 'overdue'
                                  ? 'Không có đơn mượn nào đang quá hạn.'
                                  : borrowStatusFilter === 'active'
                                    ? 'Không có đơn mượn nào đang xử lý.'
                                    : 'Chưa có đơn mượn nào.'}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              </>
            )}
          </Paper>
        )}

        {/* ===================== BẢNG 2: PHIẾU MƯỢN BỔ SUNG (MF5.1) ===================== */}
        {!isLecturer && (
          <Paper
            elevation={0}
            sx={{
              p: 3,
              borderRadius: 2,
              border: '1px solid #e4e6ef',
              bgcolor: 'background.paper',
            }}
          >
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 800, color: 'text.primary', fontSize: 16 }}>
                  Đơn mượn bổ sung
                </Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  Danh sách các đơn mượn thêm linh kiện phát sinh cho đề tài đã duyệt
                </Typography>
              </Box>
              <Chip
                label={`${supplementaryRequests.length} phiếu`}
                size="small"
                sx={{ bgcolor: '#eaedff', color: '#1F3A5F', fontWeight: 800, fontSize: 11 }}
              />
            </Box>

            {/* Mobile card list cho Đơn mượn bổ sung */}
            <Box sx={{ display: { xs: 'flex', md: 'none' }, flexDirection: 'column', gap: 1.25 }}>
              {supplementaryRequests.length === 0 ? (
                <Paper variant="outlined" sx={{ py: 3, px: 2, textAlign: 'center', borderColor: '#f0f2f5', color: 'text.secondary' }}>
                  Chưa có đơn mượn bổ sung nào.
                </Paper>
              ) : (
                supplementaryRequests.map((req) => {
                  const meta = getBorrowRequestStatusMeta(isRequestOverdue(req) ? 'Overdue' : req.status, req)
                  return (
                    <Paper key={req.borrowRequestId || req.requestCode} variant="outlined" sx={{ p: 2, borderColor: '#e4e6ef', borderRadius: 2 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 0.75 }}>
                        <Typography sx={{ fontWeight: 800, fontSize: 13, color: '#1F3A5F' }}>
                          {req.requestCode || '—'}
                        </Typography>
                        <DotStatus color={meta.dotColor} label={meta.label} />
                      </Box>
                      <Typography variant="body2" sx={{ fontWeight: 700, fontSize: 13, color: 'text.primary', mb: 0.5 }}>
                        {req.projectTitle || '—'}
                      </Typography>
                      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 0.5 }}>
                        Đơn gốc: {req.originalBorrowCode || '—'} · {req.classCode || '—'}{req.teamName ? ` · ${req.teamName}` : ''} · {labCode(req)}
                        {typeof req.itemCount === 'number' && req.itemCount > 0 ? ` · ${req.itemCount} món` : ''}
                      </Typography>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 1, gap: 1 }}>
                        <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
                          Hạn trả: {req.dueDate ? formatVietnamDate(req.dueDate) : '—'}
                        </Typography>
                        <Box sx={{ display: 'flex', gap: 0.75 }}>
                          {req.status === 'Pending' && req.projectId && (
                            <Button
                              size="small"
                              variant="outlined"
                              color="warning"
                              onClick={() => handleWithdrawSupplementary(req)}
                              sx={{ textTransform: 'none', fontWeight: 700, fontSize: 11, borderRadius: 1 }}
                            >
                              Rút lại
                            </Button>
                          )}
                          <Button
                            size="small"
                            variant="outlined"
                            onClick={() => navigate(`/borrow/requests/${req.borrowRequestId}`)}
                            sx={{ textTransform: 'none', fontWeight: 700, fontSize: 11, borderRadius: 1, borderColor: '#dcdfe6' }}
                          >
                            Chi tiết
                          </Button>
                        </Box>
                      </Box>
                    </Paper>
                  )
                })
              )}
            </Box>

            <TableContainer sx={{ display: { xs: 'none', md: 'block' }, border: '1px solid #f0f2f5', borderRadius: 1.5 }}>
              <Table size="small">
                <TableHead sx={{ bgcolor: '#fafbff' }}>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 800, fontSize: 11, color: '#6b7280', py: 1.2 }}>MÃ PHIẾU</TableCell>
                    <TableCell sx={{ fontWeight: 800, fontSize: 11, color: '#6b7280' }}>ĐƠN GỐC</TableCell>
                    <TableCell sx={{ fontWeight: 800, fontSize: 11, color: '#6b7280' }}>ĐỀ TÀI / LỚP</TableCell>
                    <TableCell sx={{ fontWeight: 800, fontSize: 11, color: '#6b7280' }}>PHÒNG LAB / SỐ MÓN</TableCell>
                    <TableCell sx={{ fontWeight: 800, fontSize: 11, color: '#6b7280' }}>HẠN TRẢ</TableCell>
                    <TableCell sx={{ fontWeight: 800, fontSize: 11, color: '#6b7280' }}>TRẠNG THÁI</TableCell>
                    <TableCell sx={{ fontWeight: 800, fontSize: 11, color: '#6b7280', textAlign: 'right' }}>THAO TÁC</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {supplementaryRequests.map((req) => {
                    const meta = getBorrowRequestStatusMeta(isRequestOverdue(req) ? 'Overdue' : req.status, req)
                    return (
                      <TableRow key={req.borrowRequestId || req.requestCode} hover>
                        <TableCell sx={{ fontWeight: 800, fontSize: 13, color: '#1F3A5F', whiteSpace: 'nowrap' }}>
                          {req.requestCode || '—'}
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700, fontSize: 12, color: '#424754', whiteSpace: 'nowrap' }}>
                          {req.originalBorrowCode || '—'}
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 800, fontSize: 12, color: 'text.primary' }}>
                            {req.projectTitle || '—'}
                          </Typography>
                          <Typography variant="caption" sx={{ color: '#81899a', fontSize: 11 }}>
                            {req.classCode || '—'}{req.teamName ? ` · ${req.teamName}` : ''}
                          </Typography>
                        </TableCell>
                        <TableCell title={labName(req)} sx={{ fontSize: 12, color: '#424754' }}>
                          {labCode(req)}
                          {typeof req.itemCount === 'number' && req.itemCount > 0 ? ` · ${req.itemCount} món` : ''}
                        </TableCell>
                        <TableCell sx={{ fontSize: 12, color: 'text.primary', fontWeight: 600, whiteSpace: 'nowrap' }}>
                          {req.dueDate ? formatVietnamDate(req.dueDate) : '—'}
                        </TableCell>
                        <TableCell>
                          <DotStatus color={meta.dotColor} label={meta.label} />
                        </TableCell>
                        <TableCell sx={{ textAlign: 'right' }}>
                          <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                            {req.status === 'Pending' && req.projectId && (
                              <Button
                                size="small"
                                variant="outlined"
                                color="warning"
                                onClick={() => handleWithdrawSupplementary(req)}
                                sx={{
                                  textTransform: 'none',
                                  fontWeight: 700,
                                  fontSize: 11,
                                  borderRadius: 1,
                                }}
                              >
                                Rút lại
                              </Button>
                            )}
                            <Button
                              size="small"
                              variant="outlined"
                              onClick={() => navigate(`/borrow/requests/${req.borrowRequestId}`)}
                              sx={{
                                textTransform: 'none',
                                fontWeight: 700,
                                fontSize: 11,
                                borderRadius: 1,
                                borderColor: '#dcdfe6',
                              }}
                            >
                              Chi tiết
                            </Button>
                          </Box>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                  {supplementaryRequests.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                        Chưa có đơn mượn bổ sung nào.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        )}

        {/* Snackbar Toast */}
        <Snackbar
          open={toast.open}
          autoHideDuration={4000}
          onClose={() => setToast((prev) => ({ ...prev, open: false }))}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        >
          <Alert
            severity={toast.severity}
            onClose={() => setToast((prev) => ({ ...prev, open: false }))}
            sx={{ borderRadius: 1.5, fontWeight: 600 }}
          >
            {toast.message}
          </Alert>
        </Snackbar>
        <ProjectApprovalDialog
          key={selectedProject?.pendingBorrowRequestId || selectedProject?.projectId || 'closed'}
          project={selectedProject}
          open={Boolean(selectedProject)}
          darkRequestDetailStyles={isLecturer && location.pathname === '/borrow/my-requests'}
          onClose={() => setSelectedProject(null)}
          onReviewed={(message) => {
            setSelectedProject(null)
            setToast({ open: true, message, severity: 'success' })
            refreshData()
          }}
        />
      </Container>
    </PortalLayout>
  )
}
