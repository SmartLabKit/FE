import { useState, useEffect, useCallback, useMemo } from 'react'
import VietnameseDateField from '../../components/common/VietnameseDateField'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import { useScopedRequest } from '../../hooks/useScopedRequest'
import { useTableSort } from '../../hooks/useTableSort'
import DotStatus from '../../components/common/DotStatus'
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  Grid,
  IconButton,
  InputAdornment,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  TextField,
  Typography,
  Tooltip,
} from '@mui/material'
import {
  Add as AddIcon,
  CalendarToday as CalendarIcon,
  Class as ClassIcon,
  Edit as EditIcon,
  DeleteOutlined as DeleteIcon,
  ArrowForward as ArrowForwardIcon,
  GroupAdd as RosterIcon,
  Search as SearchIcon,
} from '@mui/icons-material'
import { academicService } from '../../services/academicService'
import { systemSettingService } from '../../services/systemSettingService'
import { formatVietnamDate, getVietnamDateInputValue } from '../../utils/dateFormatting'
import FieldGuideToggle from '../../components/common/FieldGuideToggle'
import InstructorAssignmentDialog from './InstructorAssignmentDialog'

/**
 * SemesterClassManager Component (Actor: ADMIN / Lab Staff)
 * Quản lý Học kỳ & Lớp học
 * Gắn các API:
 * - POST /api/semesters
 * - GET /api/semesters
 * - GET /api/semesters/{id}
 * - PUT /api/semesters/{id}
 * - DELETE /api/semesters/{id}
 * - POST /api/classes
 * - GET /api/classes (query semesterId)
 * - GET /api/classes/{id}
 * - PUT /api/classes/{id}
 * - DELETE /api/classes/{id}
 */
/** Giống BE: kỳ học dài tối đa 6 tháng. */
const MAX_SEMESTER_DAYS = 184

/** Giống BE: tháng 1–4 Spring, 5–8 Summer, 9–12 Fall; năm theo ngày bắt đầu. */
function getSemesterTerm(startDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate || '')) return null
  const month = Number(startDate.slice(5, 7))
  let term = 'Fall'
  if (month <= 4) term = 'Spring'
  else if (month <= 8) term = 'Summer'
  return { term, year: Number(startDate.slice(0, 4)) }
}

function getFilterFieldSx(theme) {
  const isDark = theme.palette.mode === 'dark'
  const textColor = isDark ? '#FAFAFA' : '#0F172A'
  const mutedColor = isDark ? '#A1A1AA' : '#64748B'
  const outlineColor = isDark ? 'rgba(255,255,255,0.14)' : '#CBD5E1'
  const fieldBackground = isDark ? '#18181B' : '#FFFFFF'
  const focusRing = '0 0 0 2px rgba(11, 79, 150, 0.14)'

  return {
    bgcolor: 'transparent',
    '& .MuiOutlinedInput-root, &.MuiOutlinedInput-root': {
      height: 36,
      borderRadius: '8px',
      bgcolor: fieldBackground,
      color: textColor,
      fontSize: 12.5,
      boxShadow: 'none',
      '& .MuiOutlinedInput-notchedOutline': {
        borderColor: outlineColor,
        borderWidth: '1px',
        borderRadius: '8px',
      },
      '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: outlineColor },
      '&.Mui-focused': { boxShadow: focusRing },
      '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
        borderColor: '#0B4F96',
        borderWidth: '1px',
      },
    },
    '& .MuiOutlinedInput-input': {
      py: 0,
      color: textColor,
      fontSize: 12.5,
      '&::placeholder': { color: mutedColor, opacity: 1 },
    },
    '& .MuiSelect-select': {
      display: 'flex',
      alignItems: 'center',
      minHeight: 'unset',
      py: 0,
      pr: '32px',
      color: textColor,
    },
    '& .MuiSelect-icon': { color: mutedColor },
  }
}

/** Kỳ đã kết thúc: bị khoá (không hoạt động) hoặc đã qua ngày kết thúc. */
function isSemesterEnded(semester, today) {
  return !semester.isActive || String(semester.endDate || '').split('T')[0] < today
}

function parseIsoDayUtc(value) {
  const s = String(value || '').split('T')[0]
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null
  const [y, m, d] = s.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

function daysBetweenIso(fromIso, toIso) {
  const a = parseIsoDayUtc(fromIso)
  const b = parseIsoDayUtc(toIso)
  if (a == null || b == null) return null
  return Math.round((b - a) / 86400000)
}

function buildSemesterTimeline(semesters, todayIso) {
  const valid = semesters
    .map((s) => ({
      semester: s,
      startMs: parseIsoDayUtc(s.startDate),
      endMs: parseIsoDayUtc(s.endDate),
    }))
    .filter((x) => x.startMs != null && x.endMs != null && x.endMs >= x.startMs)

  if (valid.length === 0) return null

  const minRaw = Math.min(...valid.map((x) => x.startMs))
  const maxRaw = Math.max(...valid.map((x) => x.endMs))
  const minD = new Date(minRaw)
  const maxD = new Date(maxRaw)

  const rangeStart = Date.UTC(minD.getUTCFullYear(), minD.getUTCMonth(), 1)
  const rangeEnd = Date.UTC(maxD.getUTCFullYear(), maxD.getUTCMonth() + 1, 1)
  const totalSpan = Math.max(rangeEnd - rangeStart, 86400000)

  const months = []
  let y = minD.getUTCFullYear()
  let m = minD.getUTCMonth()
  const endY = maxD.getUTCFullYear()
  const endM = maxD.getUTCMonth()
  while (y < endY || (y === endY && m <= endM)) {
    const ms = Date.UTC(y, m, 1)
    const pct = ((ms - rangeStart) / totalSpan) * 100
    const showYear = months.length === 0 || m === 0
    months.push({
      key: `${y}-${m}`,
      label: showYear ? `Th${m + 1} ${y}` : `Th${m + 1}`,
      pct,
    })
    m += 1
    if (m > 11) {
      m = 0
      y += 1
    }
  }

  // Giảm mật độ nhãn tháng nếu khoảng thời gian kéo dài nhiều năm
  const step = months.length > 14 ? Math.ceil(months.length / 10) : 1
  const visibleMonths = months.filter((_, idx) => idx % step === 0)

  const todayMs = parseIsoDayUtc(todayIso)
  const todayPct =
    todayMs != null && todayMs >= rangeStart && todayMs <= rangeEnd
      ? ((todayMs - rangeStart) / totalSpan) * 100
      : null

  const todayLabel = todayIso && /^\d{4}-\d{2}-\d{2}$/.test(todayIso)
    ? `Hôm nay, ${todayIso.slice(8, 10)}/${todayIso.slice(5, 7)}`
    : 'Hôm nay'

  const rows = valid.map(({ semester, startMs, endMs }) => {
    const leftPct = Math.max(0, Math.min(100, ((startMs - rangeStart) / totalSpan) * 100))
    const rightPct = Math.max(leftPct, Math.min(100, ((endMs - rangeStart) / totalSpan) * 100))
    return {
      semester,
      leftPct,
      widthPct: Math.max(rightPct - leftPct, 4),
    }
  })

  return { rows, months: visibleMonths, todayPct, todayLabel }
}

/** Lọc theo năm ('all' = mọi năm) và trạng thái; kỳ đang mở xếp sớm trước, kỳ đã kết thúc xếp mới trước. */
function filterSemesters(list, year, status, today) {
  const result = list.filter((semester) => {
    if (year !== 'all' && Number(semester.year) !== year) return false
    if (status === 'open') return !isSemesterEnded(semester, today)
    if (status === 'ended') return isSemesterEnded(semester, today)
    return true
  })
  const byStart = (a, b) => String(a.startDate).localeCompare(String(b.startDate))
  if (status === 'open') return result.sort(byStart)
  return result.sort((a, b) => byStart(b, a))
}

function describeSemesterTerm(startDate) {
  const info = getSemesterTerm(startDate)
  return info ? `${info.term} ${info.year}` : '—'
}

function suggestSemesterCode(startDate) {
  const info = getSemesterTerm(startDate)
  if (!info) return 'FA26'
  const prefix = { Spring: 'SP', Summer: 'SU', Fall: 'FA' }[info.term]
  return `${prefix}${String(info.year % 100).padStart(2, '0')}`
}

const EMPTY_CLASSES = []

export default function SemesterClassManager({ onNext }) {
  // State dữ liệu
  const [semesters, setSemesters] = useState([])
  const [courses, setCourses] = useState([])
  const [classList, setClassList] = useState(null)
  const [selectedYear, setSelectedYear] = useState(() => Number(getVietnamDateInputValue().slice(0, 4)))
  const [statusFilter, setStatusFilter] = useState('open')
  const [selectedSemesterId, setSelectedSemesterId] = useState('')
  const classes = classList?.semesterId === selectedSemesterId ? classList.rows : EMPTY_CLASSES
  const loadingClasses = Boolean(selectedSemesterId) && classList?.semesterId !== selectedSemesterId
  const startClassRequest = useScopedRequest(selectedSemesterId)
  const [classSearch, setClassSearch] = useState('')
  const [courseFilter, setCourseFilter] = useState('all')

  // State Modal Kỳ học (Thêm / Sửa)
  const [semesterModalOpen, setSemesterModalOpen] = useState(false)
  const [showSemesterHints, setShowSemesterHints] = useState(false)
  const [showClassHints, setShowClassHints] = useState(false)
  const [semesterModalMode, setSemesterModalMode] = useState('create') // 'create' | 'edit'
  const [editingSemesterId, setEditingSemesterId] = useState(null)
  const [originalDates, setOriginalDates] = useState({ startDate: '', endDate: '' })
  const [semesterError, setSemesterError] = useState('')
  const [semesterForm, setSemesterForm] = useState({
    semesterCode: '',
    startDate: '',
    endDate: '',
    isActive: true,
  })

  // State Modal Lớp học (Thêm / Sửa)
  const [classModalOpen, setClassModalOpen] = useState(false)
  const [classModalMode, setClassModalMode] = useState('create') // 'create' | 'edit'
  const [editingClassId, setEditingClassId] = useState(null)
  const [classForm, setClassForm] = useState({
    classCode: '',
    courseId: '',
    semesterId: '',
    maxStudents: 30,
    instructorName: '',
  })
  const [classErrors, setClassErrors] = useState({})
  const [assignmentClass, setAssignmentClass] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [classOpenBeforeDays, setClassOpenBeforeDays] = useState(7)

  // State Xóa
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [itemToDelete, setItemToDelete] = useState(null) // { type: 'semester' | 'class', id, name }

  // Toast
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' })
  const showToast = useCallback((message, severity = 'success') => setToast({ open: true, message, severity }), [])

  useEffect(() => {
    let ignore = false
    Promise.all([
      academicService.getSemesters(),
      academicService.getCourses(),
      systemSettingService.getSystemSettings().catch(() => []),
    ])
      .then(([semData, courseData, settingsData]) => {
        if (!ignore) {
          setSemesters(semData || [])
          setCourses(courseData || [])
          const openSetting = (Array.isArray(settingsData) ? settingsData : []).find(
            (s) => s.key === 'CLASS_OPEN_DAYS_BEFORE_SEMESTER_START',
          )
          const parsedDays = Number(openSetting?.value)
          if (openSetting?.value !== null && openSetting?.value !== undefined && openSetting?.value !== '' && Number.isFinite(parsedDays) && parsedDays >= 0) {
            setClassOpenBeforeDays(parsedDays)
          }
          const today = getVietnamDateInputValue()
          const initialSemester = filterSemesters(semData || [], Number(today.slice(0, 4)), 'open', today)[0]
          setSelectedSemesterId(initialSemester?.semesterId || '')
        }
      })
      .catch((err) => {
        if (!ignore) showToast(err.message, 'error')
      })

    return () => {
      ignore = true
    }
  }, [showToast])

  // Tải danh sách lớp khi thay đổi học kỳ được chọn
  // Dữ liệu đổi ở nơi khác (người khác thao tác) thì tự tải lại, không cần F5
  const [liveKey, setLiveKey] = useState(0)
  const bumpLive = useCallback(() => setLiveKey((key) => key + 1), [])
  useEntityChanged(bumpLive)

  useEffect(() => {
    if (!selectedSemesterId) return
    const isCurrent = startClassRequest(selectedSemesterId)
    if (!isCurrent) return

    academicService
      .getClasses(selectedSemesterId)
      .then((data) => {
        if (isCurrent()) setClassList({ semesterId: selectedSemesterId, rows: data || EMPTY_CLASSES })
      })
      .catch((err) => {
        if (!isCurrent()) return
        setClassList((previous) => previous?.semesterId === selectedSemesterId
          ? previous
          : { semesterId: selectedSemesterId, rows: EMPTY_CLASSES })
        showToast(err.message, 'error')
      })
  }, [selectedSemesterId, showToast, liveKey, startClassRequest])

  // ==================== XỬ LÝ HỌC KỲ ====================
  const handleOpenCreateSemester = () => {
    setSemesterModalMode('create')
    setEditingSemesterId(null)
    setOriginalDates({ startDate: '', endDate: '' })
    setSemesterError('')
    setSemesterForm({
      semesterCode: '',
      startDate: getVietnamDateInputValue(),
      endDate: getVietnamDateInputValue(new Date(Date.now() + 120 * 24 * 3600 * 1000)),
      isActive: true,
    })
    setSemesterModalOpen(true)
  }

  const handleOpenEditSemester = async (sem) => {
    setSemesterModalMode('edit')
    setEditingSemesterId(sem.semesterId)
    setSemesterError('')
    let target = sem
    try {
      const detail = await academicService.getSemesterById(sem.semesterId)
      if (detail) target = detail
    } catch {
      // fallback
    }
    setSemesterForm({
      semesterCode: target.semesterCode || sem.semesterCode,
      startDate: target.startDate ? target.startDate.split('T')[0] : (sem.startDate ? sem.startDate.split('T')[0] : ''),
      endDate: target.endDate ? target.endDate.split('T')[0] : (sem.endDate ? sem.endDate.split('T')[0] : ''),
      isActive: target.isActive !== undefined ? target.isActive : (sem.isActive !== undefined ? sem.isActive : true),
    })
    setOriginalDates({
      startDate: (target.startDate || sem.startDate || '').split('T')[0],
      endDate: (target.endDate || sem.endDate || '').split('T')[0],
    })
    setSemesterModalOpen(true)
  }

  const handleSaveSemester = async (e) => {
    e.preventDefault()
    setSemesterError('')
    const trimmedCode = semesterForm.semesterCode.trim()
    if (trimmedCode && (trimmedCode.length > 20 || !/^[A-Za-z0-9_-]+$/.test(trimmedCode))) {
      setSemesterError('Mã học kỳ tối đa 20 ký tự, chỉ gồm chữ, số, gạch ngang và gạch dưới')
      return
    }
    if (!semesterForm.startDate || !semesterForm.endDate) {
      setSemesterError('Vui lòng chọn ngày bắt đầu và ngày kết thúc')
      return
    }
    if (semesterForm.endDate <= semesterForm.startDate) {
      setSemesterError('Ngày kết thúc phải sau ngày bắt đầu')
      return
    }
    const semesterDays = (Date.parse(semesterForm.endDate) - Date.parse(semesterForm.startDate)) / 86400000
    if (semesterDays > MAX_SEMESTER_DAYS) {
      setSemesterError('Học kỳ dài tối đa 6 tháng, hãy kiểm tra lại ngày kết thúc')
      return
    }
    const todayVn = getVietnamDateInputValue()
    const isCreate = semesterModalMode === 'create'
    if ((isCreate || semesterForm.startDate !== originalDates.startDate) && semesterForm.startDate < todayVn) {
      setSemesterError(
        isCreate
          ? 'Không thể tạo học kỳ trong quá khứ: ngày bắt đầu phải từ hôm nay trở đi'
          : 'Ngày bắt đầu mới không được ở quá khứ'
      )
      return
    }
    if (!isCreate && semesterForm.endDate !== originalDates.endDate && semesterForm.endDate < todayVn) {
      setSemesterError('Ngày kết thúc mới không được ở quá khứ')
      return
    }

    setSubmitting(true)
    try {
      if (semesterModalMode === 'create') {
        const created = await academicService.createSemester({
          semesterCode: semesterForm.semesterCode.trim() || null,
          startDate: semesterForm.startDate,
          endDate: semesterForm.endDate,
        })
        showToast(`Đã tạo học kỳ ${created.semesterCode}!`, 'success')
        setSelectedYear(Number(created.year))
        setStatusFilter('open')
        setSelectedSemesterId(created.semesterId)
      } else {
        await academicService.updateSemester(editingSemesterId, {
          startDate: semesterForm.startDate,
          endDate: semesterForm.endDate,
          isActive: semesterForm.isActive,
        })
        showToast(`Đã cập nhật học kỳ ${semesterForm.semesterCode}!`, 'success')
        setSelectedSemesterId(editingSemesterId)
      }
      setSemesterModalOpen(false)
      const updatedSems = await academicService.getSemesters()
      setSemesters(updatedSems || [])
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setSubmitting(false)
    }
  }

  // ==================== XỬ LÝ LỚP HỌC ====================
  const handleOpenCreateClass = () => {
    setClassModalMode('create')
    setEditingClassId(null)
    setClassForm({
      classCode: '',
      courseId: courses.find((c) => c.isActive !== false)?.courseId || '',
      semesterId: selectedSemesterId || semesters[0]?.semesterId || '',
      maxStudents: 30,
      instructorName: '',
    })
    setClassErrors({})
    setClassModalOpen(true)
  }

  const handleOpenEditClass = async (cls) => {
    setClassModalMode('edit')
    setEditingClassId(cls.classId)
    let target = cls
    try {
      const detail = await academicService.getClassById(cls.classId)
      if (detail) target = detail
    } catch {
      // fallback
    }
    setClassForm({
      classCode: target.classCode || cls.classCode,
      courseId: target.courseId || cls.courseId,
      semesterId: target.semesterId || cls.semesterId,
      maxStudents: target.maxStudents || cls.maxStudents || 30,
      instructorName: target.instructorName || cls.instructorName || '',
    })
    setClassErrors({})
    setClassModalOpen(true)
  }

  // Mã lớp tự sinh khi để trống: MÃMÔN_MÃKỲ_01, 02... (BE sinh lại lúc lưu nên không lo trùng)
  const suggestedClassCode = (() => {
    const course = courses.find((c) => c.courseId === classForm.courseId)
    const semester = semesters.find((sem) => sem.semesterId === classForm.semesterId)
    if (!course || !semester) return ''
    const prefix = `${course.courseCode}_${semester.semesterCode}_`.toUpperCase()
    const taken = new Set(
      classes
        .filter((c) => c.semesterId === classForm.semesterId)
        .map((c) => String(c.classCode || '').toUpperCase())
    )
    let number = 1
    while (taken.has(`${prefix}${String(number).padStart(2, '0')}`)) number += 1
    return `${prefix}${String(number).padStart(2, '0')}`
  })()

  const validateClassForm = () => {
    const errors = {}
    const trimmedCode = classForm.classCode.trim()
    if (classModalMode !== 'create' && !trimmedCode) errors.classCode = 'Mã lớp không được để trống'
    else if (trimmedCode.length > 30) errors.classCode = 'Mã lớp tối đa 30 ký tự'
    if (!classForm.courseId) errors.courseId = 'Vui lòng chọn môn học'
    const max = Number(classForm.maxStudents)
    if (!classForm.maxStudents || Number.isNaN(max) || !Number.isInteger(max) || max < 1) {
      errors.maxStudents = 'Sĩ số tối đa phải là số nguyên dương'
    } else if (max > 200) {
      errors.maxStudents = 'Sĩ số tối đa không được vượt quá 200 sinh viên'
    }
    setClassErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSaveClass = async (e) => {
    e.preventDefault()
    if (!validateClassForm()) return

    setSubmitting(true)
    try {
      if (classModalMode === 'create') {
        await academicService.createClass({
          classCode: classForm.classCode.trim().toUpperCase(),
          courseId: classForm.courseId,
          semesterId: classForm.semesterId || selectedSemesterId,
          maxStudents: Number(classForm.maxStudents),
        })
        showToast('Tạo lớp học mới thành công!', 'success')
      } else {
        await academicService.updateClass(editingClassId, {
          classCode: classForm.classCode.trim().toUpperCase(),
          courseId: classForm.courseId,
          maxStudents: Number(classForm.maxStudents),
        })
        showToast('Cập nhật thông tin lớp học thành công!', 'success')
      }
      setClassModalOpen(false)
      bumpLive()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const handleInstructorAssigned = (instructorName) => {
    const { classId, classCode } = assignmentClass
    setClassList((previous) => previous && {
      ...previous,
      rows: previous.rows.map((row) => row.classId === classId ? { ...row, instructorName } : row),
    })
    setAssignmentClass(null)
    bumpLive()
    showToast(`Đã phân công ${instructorName} cho lớp ${classCode}.`, 'success')
  }

  // ==================== XỬ LÝ XÓA ====================
  const handleConfirmDelete = async () => {
    if (!itemToDelete) return
    try {
      if (itemToDelete.type === 'semester') {
        await academicService.deleteSemester(itemToDelete.id)
        showToast(`Đã xóa học kỳ ${itemToDelete.name}`, 'success')
        const updatedSems = await academicService.getSemesters()
        setSemesters(updatedSems || [])
        const replacement = filterSemesters(updatedSems || [], selectedYear, statusFilter, getVietnamDateInputValue())[0]
        setSelectedSemesterId((current) => current === itemToDelete.id ? replacement?.semesterId || '' : current)
      } else {
        await academicService.deleteClass(itemToDelete.id)
        showToast(`Đã xóa lớp học ${itemToDelete.name}`, 'success')
        bumpLive()
      }
      setDeleteConfirmOpen(false)
    } catch (err) {
      showToast(err.message, 'error')
    }
  }

  const [instructorFilter, setInstructorFilter] = useState('all') // 'all' | 'assigned' | 'unassigned'
  const [classPage, setClassPage] = useState(0)
  const [classRowsPerPage, setClassRowsPerPage] = useState(10)

  const totalStudentsInSemester = useMemo(
    () => classes.reduce((sum, c) => sum + Number(c.currentStudents || 0), 0),
    [classes]
  )

  const availableCourseOptions = useMemo(() => {
    const map = new Map()
    for (const c of classes) {
      const key = c.courseCode || c.courseId
      if (!key) continue
      const existing = map.get(key)
      if (existing) {
        existing.count += 1
      } else {
        map.set(key, {
          key,
          courseCode: c.courseCode || '',
          courseName: c.courseName || '',
          count: 1,
        })
      }
    }
    return Array.from(map.values()).sort((a, b) => a.courseCode.localeCompare(b.courseCode))
  }, [classes])

  const effectiveCourseFilter = availableCourseOptions.some((o) => o.key === courseFilter)
    ? courseFilter
    : 'all'

  // Lọc lớp theo môn học + phân công giảng viên + từ khóa tìm kiếm
  const filteredClasses = useMemo(() => {
    const q = classSearch.trim().toLowerCase()
    return classes.filter((c) => {
      if (instructorFilter === 'unassigned' && c.instructorName) return false
      if (instructorFilter === 'assigned' && !c.instructorName) return false
      if (effectiveCourseFilter !== 'all' && (c.courseCode || c.courseId) !== effectiveCourseFilter) {
        return false
      }
      if (!q) return true
      return (
        c.classCode?.toLowerCase().includes(q) ||
        c.courseCode?.toLowerCase().includes(q) ||
        c.courseName?.toLowerCase().includes(q) ||
        c.instructorName?.toLowerCase().includes(q)
      )
    })
  }, [classes, classSearch, instructorFilter, effectiveCourseFilter])

  const classSortAccessors = useMemo(() => ({
    classCode: (c) => c.classCode || '',
    course: (c) => `${c.courseName || ''} ${c.courseCode || ''}`.trim(),
    instructorName: (c) => c.instructorName || '',
    students: { get: (c) => c.currentStudents ?? 0, type: 'number' },
  }), [])
  const { sortBy: classSortBy, sortedRows: sortedClasses, getSortProps: getClassSortProps } = useTableSort(
    filteredClasses,
    classSortAccessors,
    { defaultBy: 'course', defaultDir: 'asc', onSortChange: () => setClassPage(0) }
  )

  const safeClassPage = Math.min(classPage, Math.max(0, Math.ceil(sortedClasses.length / classRowsPerPage) - 1))
  const pagedClasses = useMemo(
    () => sortedClasses.slice(safeClassPage * classRowsPerPage, safeClassPage * classRowsPerPage + classRowsPerPage),
    [sortedClasses, safeClassPage, classRowsPerPage]
  )

  const currentSemester = semesters.find((s) => s.semesterId === selectedSemesterId)
  const todayVn = getVietnamDateInputValue()
  const availableYears = [...new Set([
    Number(todayVn.slice(0, 4)),
    ...semesters.map((semester) => Number(semester.year)).filter(Number.isFinite),
  ])].sort((a, b) => b - a)
  const visibleSemesters = filterSemesters(semesters, selectedYear, statusFilter, todayVn)
  const timeline = useMemo(() => buildSemesterTimeline(visibleSemesters, todayVn), [visibleSemesters, todayVn])
  const currentSemesterEnded = currentSemester ? isSemesterEnded(currentSemester, todayVn) : false
  const daysRemaining = currentSemester ? daysBetweenIso(todayVn, currentSemester.endDate) : null

  const selectFirstSemester = (list) => {
    const next = list[0]
    setSelectedSemesterId(next?.semesterId || '')
  }

  const handleYearChange = (event) => {
    const year = event.target.value === 'all' ? 'all' : Number(event.target.value)
    setSelectedYear(year)
    selectFirstSemester(filterSemesters(semesters, year, statusFilter, todayVn))
  }

  const handleStatusChange = (event) => {
    const status = event.target.value
    setStatusFilter(status)
    selectFirstSemester(filterSemesters(semesters, selectedYear, status, todayVn))
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {/* KHỐI TRÊN: TIMELINE CHỌN KỲ HỌC */}
      <Paper
        elevation={0}
        sx={{
          p: { xs: 2, sm: 2.5 },
          borderRadius: 2.5,
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}
      >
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
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, color: 'text.primary', fontSize: 15 }}>
              Chọn học kỳ
            </Typography>
            <FormControl size="small" sx={{ minWidth: 118, bgcolor: 'transparent' }}>
              <Select
                value={statusFilter}
                onChange={handleStatusChange}
                sx={(theme) => getFilterFieldSx(theme)}
              >
                <MenuItem value="open">Đang mở</MenuItem>
                <MenuItem value="ended">Đã kết thúc</MenuItem>
                <MenuItem value="all">Tất cả kỳ</MenuItem>
              </Select>
            </FormControl>
            <FormControl size="small" sx={{ minWidth: 100, bgcolor: 'transparent' }}>
              <Select
                value={selectedYear}
                onChange={handleYearChange}
                sx={(theme) => getFilterFieldSx(theme)}
              >
                <MenuItem value="all">Mọi năm</MenuItem>
                {availableYears.map((year) => (
                  <MenuItem key={year} value={year}>{year}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          <Button
            variant="text"
            size="small"
            startIcon={<AddIcon fontSize="small" />}
            onClick={handleOpenCreateSemester}
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              fontSize: 13,
              color: (theme) => theme.palette.mode === 'dark' ? '#60A5FA' : '#0B4F96',
              borderRadius: '8px',
              height: 36,
              px: 1.25,
              boxShadow: 'none',
              bgcolor: 'transparent',
              '&:hover': {
                bgcolor: (theme) => theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.08)' : '#EFF6FF',
                boxShadow: 'none',
              },
            }}
          >
            Thêm kỳ
          </Button>
        </Box>

        {visibleSemesters.length === 0 ? (
          <Alert severity="info" sx={{ py: 0.5 }}>
            {statusFilter === 'ended'
              ? 'Không có học kỳ đã kết thúc phù hợp.'
              : 'Không có học kỳ đang mở phù hợp. Hãy bấm "Thêm kỳ" hoặc đổi bộ lọc.'}
          </Alert>
        ) : (
          <>
            {/* Mobile: Danh sách kỳ học gọn */}
            <Box sx={{ display: { xs: 'flex', md: 'none' }, flexDirection: 'column', gap: 1 }}>
              {visibleSemesters.map((sem) => {
                const isSelected = sem.semesterId === selectedSemesterId
                const ended = isSemesterEnded(sem, todayVn)
                return (
                  <Box
                    key={sem.semesterId}
                    onClick={() => {
                      setSelectedSemesterId(sem.semesterId)
                      setClassPage(0)
                    }}
                    sx={{
                      p: 1.5,
                      borderRadius: 2,
                      cursor: 'pointer',
                      border: '1.5px solid',
                      borderColor: isSelected ? '#1e293b' : 'divider',
                      bgcolor: isSelected ? 'action.selected' : 'transparent',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1,
                    }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 800, fontSize: 13.5, color: 'text.primary' }}>
                        {sem.semesterCode}{' '}
                        <Box component="span" sx={{ fontWeight: 500, fontSize: 12, color: 'text.secondary' }}>
                          {sem.term} {sem.year}
                        </Box>
                      </Typography>
                      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                        {formatVietnamDate(sem.startDate)} – {formatVietnamDate(sem.endDate)}
                      </Typography>
                    </Box>
                    <DotStatus color={ended ? 'default' : 'success'} label={ended ? 'Kết thúc' : 'Đang mở'} />
                  </Box>
                )
              })}
            </Box>

            {/* Desktop: Gantt Timeline theo tháng */}
            {timeline && (
              <Box sx={{ display: { xs: 'none', md: 'block' } }}>
                {/* Trục nhãn tháng */}
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                  <Box sx={{ width: 156, flexShrink: 0 }} />
                  <Box sx={{ flex: 1, position: 'relative', height: 20 }}>
                    {timeline.months.map((m) => (
                      <Typography
                        key={m.key}
                        variant="caption"
                        sx={{
                          position: 'absolute',
                          left: `${m.pct}%`,
                          fontSize: 11,
                          fontWeight: 600,
                          color: 'text.secondary',
                          whiteSpace: 'nowrap',
                          transform: m.pct > 92 ? 'translateX(-100%)' : 'none',
                        }}
                      >
                        {m.label}
                      </Typography>
                    ))}
                  </Box>
                </Box>

                {/* Các dòng kỳ học + vạch Hôm nay */}
                <Box sx={{ position: 'relative', maxHeight: 250, overflowY: 'auto', pb: timeline.todayPct != null ? 3 : 0.5 }}>
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, position: 'relative' }}>
                    {timeline.rows.map(({ semester: sem, leftPct, widthPct }) => {
                      const isSelected = sem.semesterId === selectedSemesterId
                      return (
                        <Box
                          key={sem.semesterId}
                          onClick={() => {
                            setSelectedSemesterId(sem.semesterId)
                            setClassPage(0)
                          }}
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            minHeight: 38,
                            px: 1,
                            borderRadius: 1.75,
                            cursor: 'pointer',
                            bgcolor: isSelected
                              ? (t) => (t.palette.mode === 'dark' ? 'rgba(59, 130, 246, 0.12)' : 'rgba(11, 79, 150, 0.07)')
                              : 'transparent',
                            transition: 'background-color 140ms ease',
                            '&:hover': {
                              bgcolor: (t) => (t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.05)' : 'rgba(15, 23, 42, 0.035)'),
                            },
                          }}
                        >
                          <Box sx={{ width: 148, flexShrink: 0, pr: 1.5, display: 'flex', alignItems: 'baseline', gap: 0.75, overflow: 'hidden' }}>
                            <Typography
                              noWrap
                              sx={{
                                fontWeight: isSelected ? 800 : 700,
                                fontSize: 13,
                                color: isSelected ? 'text.primary' : 'text.secondary',
                              }}
                            >
                              {sem.semesterCode}
                            </Typography>
                            <Typography noWrap variant="caption" sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                              {sem.term} {sem.year}
                            </Typography>
                          </Box>

                          <Box sx={{ flex: 1, position: 'relative', height: 26 }}>
                            <Tooltip title={`${sem.semesterCode}: ${formatVietnamDate(sem.startDate)} – ${formatVietnamDate(sem.endDate)}`} arrow>
                              <Box
                                sx={{
                                  position: 'absolute',
                                  left: `${leftPct}%`,
                                  width: `${widthPct}%`,
                                  height: 26,
                                  borderRadius: 1.5,
                                  px: 1.25,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: leftPct > 40 ? 'flex-end' : 'flex-start',
                                  overflow: 'hidden',
                                  bgcolor: isSelected
                                    ? (t) => (t.palette.mode === 'dark' ? '#2563EB' : '#0B4F96')
                                    : (t) => (t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.10)' : '#E2E8F0'),
                                  color: isSelected
                                    ? '#FFFFFF'
                                    : (t) => (t.palette.mode === 'dark' ? '#FAFAFA' : '#334155'),
                                  transition: 'all 140ms ease',
                                }}
                              >
                                <Typography
                                  noWrap
                                  sx={{
                                    fontSize: 11,
                                    fontWeight: isSelected ? 600 : 500,
                                    color: 'inherit',
                                    letterSpacing: 0.1,
                                  }}
                                >
                                  {formatVietnamDate(sem.startDate)} – {formatVietnamDate(sem.endDate)}
                                </Typography>
                              </Box>
                            </Tooltip>
                          </Box>
                        </Box>
                      )
                    })}
                  </Box>

                  {/* Đường kẻ dọc đánh dấu Hôm nay */}
                  {timeline.todayPct != null && (
                    <Box
                      sx={{
                        pointerEvents: 'none',
                        position: 'absolute',
                        top: 0,
                        bottom: 20,
                        left: `calc(156px + (100% - 164px) * ${timeline.todayPct / 100})`,
                        width: '1.5px',
                        bgcolor: (t) => (t.palette.mode === 'dark' ? '#A1A1AA' : '#334155'),
                        zIndex: 2,
                      }}
                    >
                      <Typography
                        variant="caption"
                        sx={{
                          position: 'absolute',
                          bottom: -20,
                          left: '50%',
                          transform: 'translateX(-50%)',
                          whiteSpace: 'nowrap',
                          fontSize: 11,
                          fontWeight: 700,
                          color: 'text.primary',
                        }}
                      >
                        {timeline.todayLabel}
                      </Typography>
                    </Box>
                  )}
                </Box>
              </Box>
            )}
          </>
        )}
      </Paper>

      {/* KHỐI DƯỚI: TIÊU ĐỀ KỲ ĐANG CHỌN + THANH LỌC + BẢNG LỚP FULL WIDTH */}
      <Box>
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 2,
            mb: 2,
          }}
        >
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
              <Typography variant="h5" sx={{ fontWeight: 800, fontSize: 22, color: 'text.primary', lineHeight: 1.2 }}>
                {currentSemester ? currentSemester.semesterCode : 'Chưa chọn học kỳ'}
              </Typography>
              {currentSemester && (
                <>
                  <Tooltip title="Chỉnh sửa học kỳ">
                    <IconButton
                      size="small"
                      onClick={() => handleOpenEditSemester(currentSemester)}
                      sx={{ color: 'text.secondary', '&:hover': { color: 'text.primary', bgcolor: 'action.hover' } }}
                    >
                      <EditIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Xóa học kỳ">
                    <IconButton
                      size="small"
                      onClick={() => {
                        setItemToDelete({ type: 'semester', id: currentSemester.semesterId, name: currentSemester.semesterCode })
                        setDeleteConfirmOpen(true)
                      }}
                      sx={{ color: 'text.secondary', '&:hover': { color: '#dc2626', bgcolor: 'rgba(220,38,38,0.08)' } }}
                    >
                      <DeleteIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </Tooltip>
                </>
              )}
            </Box>
            {currentSemester && (
              <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: 12.5, display: 'block', mt: 0.35 }}>
                {currentSemesterEnded
                  ? 'Đã kết thúc'
                  : daysRemaining != null && daysRemaining >= 0
                    ? `Đang mở · còn ${daysRemaining} ngày`
                    : 'Đang mở'}
                {` · ${classes.length} lớp · ${totalStudentsInSemester} sinh viên`}
              </Typography>
            )}
          </Box>

          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.25, width: { xs: '100%', md: 'auto' } }}>
            <TextField
              size="small"
              placeholder="Tìm lớp, giảng viên..."
              value={classSearch}
              onChange={(e) => {
                setClassSearch(e.target.value)
                setClassPage(0)
              }}
              sx={(theme) => ({
                ...getFilterFieldSx(theme),
                flex: { xs: '1 1 180px', sm: '0 0 205px' },
                minWidth: 0,
              })}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon sx={{ color: (theme) => theme.palette.mode === 'dark' ? '#A1A1AA' : '#64748B', fontSize: 17 }} />
                    </InputAdornment>
                  ),
                },
              }}
            />

            {availableCourseOptions.length > 0 && (
              <FormControl size="small" sx={{ minWidth: 165, maxWidth: 230, bgcolor: 'transparent' }}>
                <Select
                  value={effectiveCourseFilter}
                  displayEmpty
                  onChange={(e) => {
                    setCourseFilter(e.target.value)
                    setClassPage(0)
                  }}
                  renderValue={(val) => {
                    if (val === 'all') return 'Tất cả môn'
                    const opt = availableCourseOptions.find((o) => o.key === val)
                    return opt ? (opt.courseName || opt.courseCode) : val
                  }}
                  MenuProps={{
                    disableScrollLock: true,
                    anchorOrigin: { vertical: 'bottom', horizontal: 'left' },
                    transformOrigin: { vertical: 'top', horizontal: 'left' },
                    PaperProps: {
                      sx: {
                        mt: 0.5,
                        maxHeight: 280,
                        maxWidth: 300,
                      },
                    },
                  }}
                  sx={(theme) => ({
                    ...getFilterFieldSx(theme),
                    fontWeight: effectiveCourseFilter === 'all' ? 500 : 600,
                    '& .MuiSelect-select': {
                      ...getFilterFieldSx(theme)['& .MuiSelect-select'],
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    },
                  })}
                >
                  <MenuItem value="all" sx={{ fontSize: 13, fontWeight: 600 }}>
                    Tất cả môn
                  </MenuItem>
                  {availableCourseOptions.map((opt) => (
                    <MenuItem key={opt.key} value={opt.key} sx={{ fontSize: 13 }}>
                      <Typography variant="body2" noWrap sx={{ fontSize: 13, maxWidth: 260 }}>
                        {opt.courseName || opt.courseCode}
                      </Typography>
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}

            <FormControl size="small" sx={{ minWidth: 160, bgcolor: 'transparent' }}>
              <Select
                value={instructorFilter}
                displayEmpty
                onChange={(e) => {
                  setInstructorFilter(e.target.value)
                  setClassPage(0)
                }}
                MenuProps={{
                  disableScrollLock: true,
                  anchorOrigin: { vertical: 'bottom', horizontal: 'left' },
                  transformOrigin: { vertical: 'top', horizontal: 'left' },
                  PaperProps: { sx: { mt: 0.5, maxHeight: 280 } },
                }}
                sx={(theme) => ({
                  ...getFilterFieldSx(theme),
                  fontWeight: instructorFilter === 'all' ? 500 : 600,
                })}
              >
                <MenuItem value="all" sx={{ fontSize: 13, fontWeight: 600 }}>Tất cả phân công</MenuItem>
                <MenuItem value="assigned" sx={{ fontSize: 13 }}>Đã có giảng viên</MenuItem>
                <MenuItem value="unassigned" sx={{ fontSize: 13 }}>Chưa phân công</MenuItem>
              </Select>
            </FormControl>

            {(() => {
              const activeSem = semesters.find((s) => s.semesterId === selectedSemesterId)
              let disabledReason = ''
              if (!activeSem) {
                disabledReason = 'Vui lòng chọn học kỳ'
              } else if (isSemesterEnded(activeSem, todayVn)) {
                disabledReason = `Học kỳ ${activeSem.semesterCode} đã kết thúc hoặc bị khóa, không thể mở lớp mới`
              } else {
                const daysUntilStart = daysBetweenIso(todayVn, activeSem.startDate)
                if (daysUntilStart != null && daysUntilStart > classOpenBeforeDays) {
                  const startMs = parseIsoDayUtc(activeSem.startDate)
                  const openDate = startMs != null ? new Date(startMs - classOpenBeforeDays * 86400000).toISOString().slice(0, 10) : ''
                  disabledReason = classOpenBeforeDays === 0
                    ? `Học kỳ ${activeSem.semesterCode} chưa bắt đầu, chỉ được mở lớp từ ngày ${formatVietnamDate(openDate)}`
                    : `Chỉ được mở lớp trong vòng ${classOpenBeforeDays} ngày trước khi học kỳ ${activeSem.semesterCode} bắt đầu (từ ${formatVietnamDate(openDate)})`
                }
              }
              return (
                <Tooltip title={disabledReason} arrow>
                  <span>
                    <Button
                      variant="contained"
                      size="small"
                      startIcon={<AddIcon fontSize="small" />}
                      onClick={handleOpenCreateClass}
                      disabled={Boolean(disabledReason)}
                      sx={{
                        bgcolor: (theme) => theme.palette.mode === 'dark' ? '#2563EB' : '#0B4F96',
                        color: '#FFFFFF',
                        textTransform: 'none',
                        fontWeight: 600,
                        borderRadius: '8px',
                        fontSize: 12.5,
                        height: 36,
                        px: 2,
                        boxShadow: 'none',
                        whiteSpace: 'nowrap',
                        '&:hover': {
                          bgcolor: (theme) => theme.palette.mode === 'dark' ? '#1D4ED8' : '#093D75',
                          boxShadow: 'none',
                        },
                      }}
                    >
                      Thêm lớp
                    </Button>
                  </span>
                </Tooltip>
              )
            })()}
          </Box>
        </Box>

        {/* Bảng danh sách lớp */}
        <Paper
          elevation={0}
          sx={{
            borderRadius: 2.5,
            border: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.paper',
            overflow: 'hidden',
          }}
        >
          <TableContainer>
            <Table size="small" sx={{ '& th, & td': { py: 1.4, px: 2 } }}>
              <TableHead sx={{ bgcolor: 'action.hover' }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700, fontSize: 12, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getClassSortProps('course')}>Môn học</TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 12, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getClassSortProps('classCode')}>Lớp</TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 12, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getClassSortProps('instructorName')}>Giảng viên</TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 12, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                    <TableSortLabel {...getClassSortProps('students', 'desc')}>Sĩ số</TableSortLabel>
                  </TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700, fontSize: 12, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                    Thao tác
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pagedClasses.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} align="center" sx={{ py: 6 }}>
                      <ClassIcon sx={{ fontSize: 36, color: 'text.disabled', mb: 1 }} />
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'text.primary' }}>
                        {loadingClasses ? 'Đang tải danh sách lớp...' : instructorFilter === 'unassigned'
                          ? 'Tất cả lớp trong kỳ đều đã có giảng viên'
                          : 'Không có lớp học nào khớp bộ lọc'}
                      </Typography>
                      <Typography variant="caption" sx={{ color: 'text.secondary', visibility: loadingClasses ? 'hidden' : 'visible' }}>
                        {instructorFilter !== 'all' || effectiveCourseFilter !== 'all' || classSearch.trim()
                          ? 'Thử đổi bộ lọc để xem các lớp học khác'
                          : 'Bấm nút "Thêm lớp" để tạo lớp học mới'}
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedClasses.map((cls) => {
                    const current = Number(cls.currentStudents || 0)
                    const max = Math.max(1, Number(cls.maxStudents || 30))
                    const ratio = Math.min(100, Math.round((current / max) * 100))

                    return (
                      <TableRow key={cls.classId || cls.classCode} hover>
                        <TableCell sx={{ minWidth: 200 }}>
                          <Box>
                            <Typography sx={{ fontWeight: 700, fontSize: 13, color: 'text.primary', lineHeight: 1.3 }}>
                              {cls.courseName || '—'}
                            </Typography>
                            <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: 11.5 }}>
                              {cls.courseCode}
                            </Typography>
                          </Box>
                        </TableCell>

                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <Typography
                            sx={{
                              fontWeight: 700,
                              fontSize: 13,
                              color: 'primary.main',
                            }}
                          >
                            {cls.classCode}
                          </Typography>
                        </TableCell>

                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          {cls.instructorName ? (
                            <Typography sx={{ fontSize: 13, color: 'text.primary', fontWeight: 500 }}>
                              {cls.instructorName}
                            </Typography>
                          ) : (
                            <Button
                              size="small"
                              onClick={() => setAssignmentClass(cls)}
                              sx={{
                                textTransform: 'none',
                                fontWeight: 700,
                                fontSize: 11.5,
                                px: 1.5,
                                py: 0.3,
                                minWidth: 0,
                                borderRadius: 1.5,
                                bgcolor: '#fef3c7',
                                color: '#92400e',
                                '&:hover': { bgcolor: '#fde68a' },
                              }}
                            >
                              Phân công
                            </Button>
                          )}
                        </TableCell>

                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.25 }}>
                            <Box
                              sx={{
                                width: 64,
                                height: 5,
                                borderRadius: 999,
                                bgcolor: (t) => (t.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.10)' : '#e2e8f0'),
                                overflow: 'hidden',
                              }}
                            >
                              <Box
                                sx={{
                                  width: `${ratio}%`,
                                  height: '100%',
                                  borderRadius: 999,
                                  bgcolor: ratio >= 100 ? '#059669' : ((t) => (t.palette.mode === 'dark' ? '#3B82F6' : '#0B4F96')),
                                }}
                              />
                            </Box>
                            <Typography sx={{ fontSize: 12.5, fontVariantNumeric: 'tabular-nums', color: 'text.secondary' }}>
                              <Box component="span" sx={{ fontWeight: 700, color: 'text.primary' }}>{current}</Box>/{max}
                            </Typography>
                          </Box>
                        </TableCell>

                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25 }}>
                            {onNext && (
                              <Tooltip title="Quản lý danh sách sinh viên lớp này">
                                <IconButton
                                  size="small"
                                  onClick={() => onNext({ semesterCode: currentSemester?.semesterCode, classId: cls.classId })}
                                  sx={{ color: 'text.secondary', '&:hover': { color: 'text.primary', bgcolor: 'action.hover' } }}
                                >
                                  <RosterIcon sx={{ fontSize: 18 }} />
                                </IconButton>
                              </Tooltip>
                            )}
                            <Tooltip title="Chỉnh sửa lớp">
                              <IconButton
                                size="small"
                                onClick={() => handleOpenEditClass(cls)}
                                sx={{ color: 'text.secondary', '&:hover': { color: 'text.primary', bgcolor: 'action.hover' } }}
                              >
                                <EditIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Xóa lớp">
                              <IconButton
                                size="small"
                                onClick={() => {
                                  setItemToDelete({ type: 'class', id: cls.classId, name: cls.classCode })
                                  setDeleteConfirmOpen(true)
                                }}
                                sx={{ color: 'text.secondary', '&:hover': { color: '#dc2626', bgcolor: 'rgba(220,38,38,0.08)' } }}
                              >
                                <DeleteIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>

          <TablePagination
            component="div"
            count={sortedClasses.length}
            page={safeClassPage}
            onPageChange={(_, nextPage) => setClassPage(nextPage)}
            rowsPerPage={classRowsPerPage}
            onRowsPerPageChange={(e) => {
              setClassRowsPerPage(parseInt(e.target.value, 10))
              setClassPage(0)
            }}
            rowsPerPageOptions={[10, 20, 50]}
            labelRowsPerPage="Số dòng / trang:"
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
          />
        </Paper>

        {onNext && (
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}>
            <Button
              variant="outlined"
              endIcon={<ArrowForwardIcon />}
              onClick={() => onNext({ semesterCode: currentSemester?.semesterCode })}
              sx={{
                textTransform: 'none',
                fontWeight: 700,
                fontSize: 13,
                borderColor: 'divider',
                color: 'text.primary',
                borderRadius: 2,
                px: 2.25,
                '&:hover': { borderColor: '#1e293b', bgcolor: 'action.hover' },
              }}
            >
              Sang quản lý danh sách lớp{currentSemester ? ` (${currentSemester.semesterCode})` : ''}
            </Button>
          </Box>
        )}
      </Box>

      {/* Modal 1: Tạo / Sửa Học kỳ */}
      <Dialog open={semesterModalOpen} onClose={() => !submitting && setSemesterModalOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800, fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <span>{semesterModalMode === 'create' ? 'Tạo Học Kỳ Mới' : 'Cập Nhật Học Kỳ'}</span>
          <FieldGuideToggle show={showSemesterHints} onToggle={() => setShowSemesterHints((v) => !v)} />
        </DialogTitle>
        <Box component="form" onSubmit={handleSaveSemester} noValidate>
          <DialogContent dividers>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {semesterError && <Alert severity="error">{semesterError}</Alert>}
              <TextField
                label="Mã học kỳ"
                placeholder={semesterModalMode === 'create' ? `Để trống để tự sinh (VD: ${suggestSemesterCode(semesterForm.startDate)})` : ''}
                size="small"
                fullWidth
                value={semesterForm.semesterCode}
                disabled={semesterModalMode === 'edit'}
                helperText={showSemesterHints ? (semesterModalMode === 'edit' ? 'Mã học kỳ không đổi được' : 'Có thể để trống') : undefined}
                onChange={(e) => setSemesterForm({ ...semesterForm, semesterCode: e.target.value.toUpperCase() })}
              />
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
                <VietnameseDateField
                  label="Ngày bắt đầu *"
                  size="small"
                  value={semesterForm.startDate}
                  onChange={(e) => setSemesterForm({ ...semesterForm, startDate: e.target.value })}
                  slotProps={{
                    htmlInput: semesterModalMode === 'create' ? { min: getVietnamDateInputValue() } : {},
                  }}
                  helperText={showSemesterHints && semesterModalMode === 'create' ? 'Từ hôm nay trở đi' : undefined}
                />
                <VietnameseDateField
                  label="Ngày kết thúc *"
                  size="small"
                  value={semesterForm.endDate}
                  onChange={(e) => setSemesterForm({ ...semesterForm, endDate: e.target.value })}
                  slotProps={{
                    htmlInput: semesterModalMode === 'create' ? { min: semesterForm.startDate || getVietnamDateInputValue() } : {},
                  }}
                  helperText={showSemesterHints ? 'Sau ngày bắt đầu, tối đa 6 tháng' : undefined}
                />
              </Box>
              <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
                Kỳ: <strong>{describeSemesterTerm(semesterForm.startDate)}</strong> (tự theo ngày bắt đầu)
              </Typography>
              {semesterModalMode === 'edit' && (
                <FormControl size="small">
                  <InputLabel>Trạng thái</InputLabel>
                  <Select
                    value={semesterForm.isActive ? 'true' : 'false'}
                    label="Trạng thái"
                    onChange={(e) => setSemesterForm({ ...semesterForm, isActive: e.target.value === 'true' })}
                  >
                    <MenuItem value="true">Đang hoạt động</MenuItem>
                    <MenuItem value="false">Đã kết thúc / Lưu trữ</MenuItem>
                  </Select>
                </FormControl>
              )}
            </Box>
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button onClick={() => setSemesterModalOpen(false)} disabled={submitting} sx={{ textTransform: 'none' }}>
              Hủy
            </Button>
            <Button type="submit" variant="contained" disabled={submitting} sx={{ bgcolor: '#1F3A5F', textTransform: 'none', fontWeight: 700 }}>
              {submitting ? 'Đang lưu...' : 'Lưu học kỳ'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Modal 2: Tạo / Sửa Lớp học */}
      <Dialog open={classModalOpen} onClose={() => !submitting && setClassModalOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 800, fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <span>{classModalMode === 'create' ? 'Tạo lớp học mới' : 'Cập nhật lớp học'}</span>
          <FieldGuideToggle show={showClassHints} onToggle={() => setShowClassHints((v) => !v)} />
        </DialogTitle>
        <Box component="form" onSubmit={handleSaveClass} noValidate>
          <DialogContent dividers>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <TextField
                label={classModalMode === 'create' ? 'Mã lớp học' : 'Mã lớp học *'}
                placeholder={classModalMode === 'create' ? suggestedClassCode || 'Chọn môn để tự sinh mã' : 'VD: IOT201_FA26_01'}
                size="small"
                fullWidth
                value={classForm.classCode}
                onChange={(e) => setClassForm({ ...classForm, classCode: e.target.value })}
                slotProps={{ htmlInput: { maxLength: 30 } }}
                error={Boolean(classErrors.classCode)}
                helperText={
                  classErrors.classCode ||
                  (showClassHints
                    ? classModalMode === 'create'
                      ? `Để trống để tự sinh${suggestedClassCode ? `: ${suggestedClassCode}` : ' theo môn và kỳ'}`
                      : 'Mã lớp không được trùng trong cùng học kỳ'
                    : undefined)
                }
              />

              <FormControl fullWidth size="small" error={Boolean(classErrors.courseId)}>
                <InputLabel>Môn học liên kết *</InputLabel>
                <Select
                  value={classForm.courseId}
                  label="Môn học liên kết *"
                  onChange={(e) => setClassForm({ ...classForm, courseId: e.target.value })}
                >
                  {courses
                    .filter((course) => course.isActive !== false || (classModalMode === 'edit' && course.courseId === classForm.courseId))
                    .map((course) => (
                      <MenuItem key={course.courseId} value={course.courseId}>
                        {course.courseCode} - {course.courseName} ({course.credits} TC)
                        {course.isActive === false ? ' · Tạm khóa' : ''}
                      </MenuItem>
                    ))}
                </Select>
                {classErrors.courseId && (
                  <Typography variant="caption" color="error" sx={{ mt: 0.5, ml: 1.75 }}>
                    {classErrors.courseId}
                  </Typography>
                )}
              </FormControl>

              <TextField
                label="Sĩ Số Tối Đa *"
                type="number"
                size="small"
                fullWidth
                value={classForm.maxStudents}
                onChange={(e) => setClassForm({ ...classForm, maxStudents: e.target.value })}
                slotProps={{ htmlInput: { min: 1, max: 200, step: 1 } }}
                error={Boolean(classErrors.maxStudents)}
                helperText={classErrors.maxStudents || (showClassHints ? 'Mặc định theo cấu hình hệ thống (tối đa 200 sinh viên)' : undefined)}
              />
            </Box>
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button onClick={() => setClassModalOpen(false)} disabled={submitting} sx={{ textTransform: 'none' }}>
              Hủy
            </Button>
            <Button type="submit" variant="contained" disabled={submitting} sx={{ bgcolor: '#1F3A5F', textTransform: 'none', fontWeight: 700 }}>
              {submitting ? 'Đang lưu...' : classModalMode === 'create' ? 'Tạo lớp học' : 'Lưu thay đổi'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {assignmentClass && (
        <InstructorAssignmentDialog
          key={assignmentClass.classId}
          classId={assignmentClass.classId}
          classCode={assignmentClass.classCode}
          onClose={() => setAssignmentClass(null)}
          onAssigned={handleInstructorAssigned}
        />
      )}

      {/* Dialog Xác nhận Xóa */}
      <Dialog open={deleteConfirmOpen} onClose={() => setDeleteConfirmOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800, fontSize: 16, color: '#ef4444' }}>
          Xác nhận xóa {itemToDelete?.type === 'semester' ? 'học kỳ' : 'lớp học'}?
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ color: '#424754', fontSize: 13 }}>
            Bạn có chắc chắn muốn xóa <strong>{itemToDelete?.name}</strong>?
          </Typography>
          <Typography variant="caption" sx={{ color: '#6b7280', display: 'block', mt: 1 }}>
            Lưu ý: Không thể xóa khi dữ liệu đã có liên kết sinh viên hoặc lớp học (lỗi 409).
          </Typography>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setDeleteConfirmOpen(false)} sx={{ textTransform: 'none' }}>
            Hủy
          </Button>
          <Button onClick={handleConfirmDelete} variant="contained" color="error" sx={{ textTransform: 'none', fontWeight: 700 }}>
            Xóa vĩnh viễn
          </Button>
        </DialogActions>
      </Dialog>

      {/* Toast thông báo */}
      <Snackbar
        open={toast.open}
        autoHideDuration={4000}
        onClose={() => setToast({ ...toast, open: false })}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert severity={toast.severity} onClose={() => setToast({ ...toast, open: false })}>
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  )
}
