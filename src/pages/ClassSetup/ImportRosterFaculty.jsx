import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import * as XLSX from 'xlsx'
import {
  Alert,
  Autocomplete,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  InputAdornment,
  ListSubheader,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import {
  CloudUpload as CloudUploadIcon,
  CheckCircle as CheckCircleIcon,
  Close as CloseIcon,
  Person as PersonIcon,
  PersonAdd as PersonAddIcon,
  AssignmentInd as AssignmentIndIcon,
  Search as SearchIcon,
  ExpandMore as ExpandMoreIcon,
  Download as DownloadIcon,
  ForwardToInbox as MailIcon,
  PersonOff as DropIcon,
  Undo as UndoIcon,
} from '@mui/icons-material'
import { academicService } from '../../services/academicService'
import { userService } from '../../services/userService'
import AccountStatusChip from '../../components/common/AccountStatusChip'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import { useAuth } from '../../context/AuthContext'
import { useBreadcrumbLabel } from '../../context/BreadcrumbContext'

/**
 * ImportRosterFaculty Component (Actor: ADMIN / LAB STAFF)
 * Kết nối API MF2:
 * 1. GET /api/classes - Lấy danh sách lớp học
 * 2. POST /api/classes/{id}/roster - Import danh sách sinh viên bằng file Excel
 * 3. POST /api/classes/assign-instructor - Phân công giảng viên cho lớp
 */

/** Dòng của sinh viên đã học trong lớp: chỉ đếm, không liệt kê từng dòng. */
const isAlreadyInClass = (row) => row.outcome === 'Failed' && (row.message || '').startsWith('Sinh viên đã có trong lớp')

/** Chia kết quả import: dòng cần xem (lỗi thật trước, rồi bạn vừa thêm), số bạn đã có sẵn và số dòng lỗi thật. */
function readImportResult(result) {
  const rows = Array.isArray(result?.rows) ? result.rows : []
  const already = rows.filter(isAlreadyInClass)
  const failed = rows.filter((row) => row.outcome === 'Failed' && !isAlreadyInClass(row))
  const added = rows.filter((row) => row.outcome !== 'Failed')
  return { rows: [...failed, ...added], alreadyCount: already.length, failedCount: failed.length }
}

/** Câu tóm tắt: "Đã thêm 1 sinh viên. 16 bạn đã có trong lớp nên bỏ qua. 2 dòng lỗi." */
function importSummary(result) {
  const { alreadyCount, failedCount } = readImportResult(result)
  const parts = [`Đã thêm ${result?.enrolledStudents ?? 0} sinh viên`]
  if (result?.createdUsers > 0) parts.push(`gửi email tài khoản cho ${result.createdUsers} tài khoản mới`)
  const sentences = [parts.join(', ')]
  if (alreadyCount > 0) sentences.push(`${alreadyCount} bạn đã có trong lớp nên bỏ qua`)
  if (failedCount > 0) sentences.push(`${failedCount} dòng lỗi`)
  return `${sentences.join('. ')}.`
}

function importSeverity(result) {
  if (readImportResult(result).failedCount === 0) return 'success'
  return (result?.enrolledStudents ?? 0) > 0 ? 'warning' : 'error'
}

/**
 * Tính trọng số học kỳ để sắp xếp niên khóa từ mới nhất đến cũ nhất.
 * Năm càng lớn trọng số càng cao; trong cùng năm: Fall (FA) > Summer (SU) > Spring (SP).
 */
function getSemesterWeight(semCode = '') {
  const str = String(semCode || '').trim().toUpperCase()
  const matchYear = str.match(/(?:20)?(\d{2})$/)
  const year = matchYear ? parseInt(matchYear[1], 10) + 2000 : 2000

  let termScore = 0
  if (str.includes('FA') || str.includes('FALL')) termScore = 3
  else if (str.includes('SU') || str.includes('SUMMER')) termScore = 2
  else if (str.includes('SP') || str.includes('SPRING')) termScore = 1

  return year * 10 + termScore
}

function resolveAssignedInstructor(assignment, instructors) {
  const instructor = assignment?.instructor || assignment?.instructorProfile
  const instructorCode = String(assignment?.instructorCode || instructor?.instructorCode || '').trim().toLowerCase()
  const fullName = assignment?.fullName || assignment?.instructorName || instructor?.fullName || ''
  const normalizedName = fullName.trim().toLowerCase()
  const matchingInstructor = instructors.find((item) =>
    (instructorCode && item.code?.trim().toLowerCase() === instructorCode) ||
    (normalizedName && item.name?.trim().toLowerCase() === normalizedName)
  )

  return {
    fullName: fullName || matchingInstructor?.name || '',
    email: assignment?.email || assignment?.instructorEmail || instructor?.email || matchingInstructor?.email || '',
    academicTitle: assignment?.academicTitle || instructor?.academicTitle || matchingInstructor?.title || 'Giảng viên phụ trách',
  }
}

/** File mẫu đúng thứ tự cột BE đọc: Mã SV, Họ tên, Email, Ngành, Khóa (dòng 1 là tiêu đề). */
function downloadRosterTemplate() {
  const wb = XLSX.utils.book_new()
  const data = XLSX.utils.aoa_to_sheet([['Mã SV', 'Họ tên', 'Email', 'Ngành (không bắt buộc)', 'Khóa (không bắt buộc)']])
  data['!cols'] = [{ wch: 14 }, { wch: 28 }, { wch: 32 }, { wch: 24 }, { wch: 20 }]
  const guide = XLSX.utils.aoa_to_sheet([
    ['Hướng dẫn'],
    ['Điền sinh viên vào sheet đầu tiên, từ dòng 2. Giữ nguyên thứ tự cột.'],
    ['Bắt buộc: Mã SV và Email. Dòng trùng MSSV hoặc email trong tệp sẽ bị bỏ qua.'],
    ['Sinh viên chưa có tài khoản sẽ được tạo tài khoản và nhận email tên đăng nhập, mật khẩu; đăng nhập lần đầu là kích hoạt.'],
  ])
  guide['!cols'] = [{ wch: 90 }]
  XLSX.utils.book_append_sheet(wb, data, 'DanhSachSinhVien')
  XLSX.utils.book_append_sheet(wb, guide, 'HuongDan')
  XLSX.writeFile(wb, 'Mau_DanhSach_SinhVien.xlsx')
}

export default function ImportRosterFaculty() {
  const [searchParams] = useSearchParams()
  const requestedSemester = searchParams.get('semester') || ''
  const requestedClassId = searchParams.get('classId') || ''

  // State danh sách lớp học
  const [classes, setClasses] = useState([])
  const [selectedClassId, setSelectedClassId] = useState('')
  const [loadingClasses, setLoadingClasses] = useState(true)
  const [selectedSemester, setSelectedSemester] = useState(requestedSemester || 'ALL')

  // Đồng bộ mã lớp đang chọn lên Dynamic Breadcrumb ở Topbar
  const selectedClassCode = useMemo(
    () => classes.find((c) => c.classId === selectedClassId)?.classCode || '',
    [classes, selectedClassId],
  )
  useBreadcrumbLabel(selectedClassCode)

  // State danh sách sinh viên thực tế trong lớp
  const [students, setStudents] = useState([])
  const [loadingStudents, setLoadingStudents] = useState(false)
  const [studentSearch, setStudentSearch] = useState('')
  const [showStudents, setShowStudents] = useState(false)

  // State upload file Excel
  const [selectedFile, setSelectedFile] = useState(null)
  const [isDragging, setIsDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [importResult, setImportResult] = useState(null)

  // Chỉ dùng giảng viên có hồ sơ thật từ API.
  const [instructors, setInstructors] = useState([])
  const [loadingInstructors, setLoadingInstructors] = useState(true)
  const [instructorsError, setInstructorsError] = useState('')
  const [instructorReload, setInstructorReload] = useState(0)

  // State phân công giảng viên
  const [instructorForm, setInstructorForm] = useState({
    instructorCode: '',
    fullName: '',
    email: '',
    academicTitle: '',
  })
  const [assigning, setAssigning] = useState(false)
  const [assignedResult, setAssignedResult] = useState(null)
  const [openAssignDialog, setOpenAssignDialog] = useState(false)

  // State form modal Tạo & Thêm Sinh Viên Mới vào lớp
  const [openAddStudentDialog, setOpenAddStudentDialog] = useState(false)
  const [newStudentForm, setNewStudentForm] = useState({
    studentCode: '',
    fullName: '',
    email: '',
  })
  const [newStudentErrors, setNewStudentErrors] = useState({})
  const [addingStudent, setAddingStudent] = useState(false)
  const [matchedStudentByCode, setMatchedStudentByCode] = useState(null)
  const [matchedStudentByEmail, setMatchedStudentByEmail] = useState(null)
  const [checkingStudentCode, setCheckingStudentCode] = useState(false)
  const [checkingStudentEmail, setCheckingStudentEmail] = useState(false)
  const modalCodeAbortRef = useRef(null)
  const modalEmailAbortRef = useRef(null)
  const studentDraftRef = useRef({ fullName: '', email: '' })
  const matchedStudentByCodeRef = useRef(null)

  // State thanh tìm kiếm thông minh thêm sinh viên (Inline Search Combobox)
  const [studentComboQuery, setStudentComboQuery] = useState('')
  const [studentSearchResults, setStudentSearchResults] = useState([])
  const [searchingStudents, setSearchingStudents] = useState(false)
  const [studentComboOpen, setStudentComboOpen] = useState(false)
  const [studentComboError, setStudentComboError] = useState('')
  const [highlightedStudentIndex, setHighlightedStudentIndex] = useState(-1)
  const [addingStudentFromCombo, setAddingStudentFromCombo] = useState(false)
  const studentComboRef = useRef(null)
  const studentSearchAbortRef = useRef(null)
  const newStudentNameInputRef = useRef(null)

  // State form modal Thêm Giảng Viên Mới
  const [newInstructorForm, setNewInstructorForm] = useState({
    instructorCode: '',
    fullName: '',
    email: '',
    academicTitle: 'Tiến sĩ',
  })
  const [newInstructorErrors, setNewInstructorErrors] = useState({})
  const [creatingInstructor, setCreatingInstructor] = useState(false)
  const [resendingId, setResendingId] = useState('')
  const [importError, setImportError] = useState('')

  // Toast alert
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' })
  // Lớp đã có giảng viên khác: BE trả 409, hỏi Admin trước khi thay
  const [replaceConfirm, setReplaceConfirm] = useState(null)

  // Danh sách các học kỳ phân loại từ classes, sắp xếp từ mới nhất đến cũ nhất
  const semestersList = useMemo(() => {
    const semMap = new Map()
    classes.forEach((cls) => {
      const code = cls.semesterCode || 'Chưa phân kỳ'
      if (!semMap.has(code)) {
        semMap.set(code, {
          code,
          weight: getSemesterWeight(code),
          count: 1,
        })
      } else {
        semMap.get(code).count += 1
      }
    })
    return Array.from(semMap.values()).sort((a, b) => b.weight - a.weight)
  }, [classes])

  // Phân nhóm lớp theo từng học kỳ và sắp xếp
  const groupedClassesBySemester = useMemo(() => {
    const groups = {}
    classes.forEach((cls) => {
      const sem = cls.semesterCode || 'Khác'
      if (!groups[sem]) groups[sem] = []
      groups[sem].push(cls)
    })

    // Sắp xếp các lớp trong mỗi kỳ theo mã lớp
    Object.keys(groups).forEach((sem) => {
      groups[sem].sort((a, b) => (a.classCode || '').localeCompare(b.classCode || ''))
    })

    // Sắp xếp các kỳ từ mới nhất đến cũ nhất
    const sortedSemesters = Object.keys(groups).sort(
      (a, b) => getSemesterWeight(b) - getSemesterWeight(a)
    )

    return sortedSemesters.map((sem) => ({
      semesterCode: sem,
      classes: groups[sem],
    }))
  }, [classes])

  // Lọc danh sách lớp theo học kỳ được chọn
  const filteredClasses = useMemo(() => {
    if (selectedSemester === 'ALL') {
      return groupedClassesBySemester.flatMap((g) => g.classes)
    }
    const found = groupedClassesBySemester.find((g) => g.semesterCode === selectedSemester)
    return found ? found.classes : []
  }, [selectedSemester, groupedClassesBySemester])

  // Tải danh sách sinh viên thực tế của lớp
  const fetchClassStudents = useCallback(async (classId) => {
    if (!classId) {
      setStudents([])
      return
    }
    setLoadingStudents(true)
    try {
      const data = await academicService.getClassStudents(classId)
      setStudents(Array.isArray(data) ? data : [])
    } catch (err) {
      console.warn('Không thể tải danh sách sinh viên của lớp:', err)
      setStudents([])
    } finally {
      setLoadingStudents(false)
    }
  }, [])

  // Sinh viên vừa kích hoạt tài khoản thì trạng thái tự đổi, không cần tải lại trang
  const reloadStudents = useCallback(() => {
    if (!selectedClassId) return
    academicService
      .getClassStudents(selectedClassId)
      .then((data) => setStudents(Array.isArray(data) ? data : []))
      .catch(() => {})
  }, [selectedClassId])
  useEntityChanged(reloadStudents)

  const { hasPermission } = useAuth()
  const canManageRoster = hasPermission('ACADEMIC_MANAGE')
  const [dropTarget, setDropTarget] = useState(null)
  const [rosterBusy, setRosterBusy] = useState('')

  // Thôi học = bỏ khỏi lớp. Sinh viên đã từng có nhóm thì không xóa được (giữ lịch sử), khi đó chuyển sang Dropped.
  const dropStudent = async (student) => {
    setRosterBusy(student.studentProfileId)
    try {
      try {
        await academicService.removeClassStudent(selectedClassId, student.studentProfileId)
      } catch (err) {
        if (err.cause?.response?.status !== 409) throw err
        await academicService.updateClassStudentStatus(selectedClassId, student.studentProfileId, 'Dropped')
      }
      setToast({ open: true, message: `${student.fullName} đã thôi học.`, severity: 'success' })
      setDropTarget(null)
      reloadStudents()
    } catch (err) {
      setToast({ open: true, message: err.message, severity: 'error' })
    } finally {
      setRosterBusy('')
    }
  }

  const undoDrop = async (student) => {
    setRosterBusy(student.studentProfileId)
    try {
      await academicService.updateClassStudentStatus(selectedClassId, student.studentProfileId, 'Studying')
      setToast({ open: true, message: `${student.fullName} đã được cho học lại.`, severity: 'success' })
      reloadStudents()
    } catch (err) {
      setToast({ open: true, message: err.message, severity: 'error' })
    } finally {
      setRosterBusy('')
    }
  }

  const handleResend = async (userId) => {
    setResendingId(userId)
    try {
      await userService.resendActivation(userId)
      setToast({ open: true, message: 'Đã gửi lại email tài khoản.', severity: 'success' })
    } catch (err) {
      setToast({ open: true, message: err.message, severity: 'error' })
    } finally {
      setResendingId('')
    }
  }

  // Admin kích hoạt cùng lúc các sinh viên đang chờ của lớp, chung một mật khẩu tạm
  const [activateOpen, setActivateOpen] = useState(false)
  const [activatePassword, setActivatePassword] = useState('')
  const [activating, setActivating] = useState(false)
  const pendingCount = students.filter((s) => s.activationPending).length
  const activatePasswordError =
    activatePassword && !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,72}$/.test(activatePassword)
      ? 'Tối thiểu 8 ký tự, có chữ hoa, chữ thường và chữ số'
      : ''

  const handleActivateClass = async () => {
    setActivating(true)
    try {
      const result = await userService.activateClass(selectedClassId, activatePassword)
      setToast({
        open: true,
        message: `Đã kích hoạt ${result.activated} tài khoản. Lần đầu đăng nhập sinh viên phải đổi mật khẩu.`,
        severity: 'success',
      })
      setActivateOpen(false)
      setActivatePassword('')
      reloadStudents()
    } catch (err) {
      setToast({ open: true, message: err.message, severity: 'error' })
    } finally {
      setActivating(false)
    }
  }

  const handleSemesterChange = (e) => {
    const sem = e.target.value
    setSelectedSemester(sem)
    if (sem === 'ALL') {
      if (classes.length > 0 && !classes.some((c) => c.classId === selectedClassId)) {
        const nextId = classes[0].classId
        setSelectedClassId(nextId)
        fetchClassStudents(nextId)
      }
    } else {
      const inSem = classes.filter((c) => c.semesterCode === sem)
      if (inSem.length > 0 && !inSem.some((c) => c.classId === selectedClassId)) {
        const nextId = inSem[0].classId
        setSelectedClassId(nextId)
        fetchClassStudents(nextId)
      }
    }
  }

  // Tải danh sách lớp
  const fetchClasses = useCallback(async () => {
    setLoadingClasses(true)
    try {
      const data = await academicService.getClasses()
      const classList = Array.isArray(data) ? data : data?.items || []
      classList.sort((a, b) => {
        const weightDiff = getSemesterWeight(b.semesterCode) - getSemesterWeight(a.semesterCode)
        if (weightDiff !== 0) return weightDiff
        return (a.classCode || '').localeCompare(b.classCode || '')
      })
      setClasses(classList)
      const targetId = selectedClassId || (classList.length > 0 ? classList[0].classId : '')
      if (targetId) {
        if (!selectedClassId) setSelectedClassId(targetId)
        if (targetId !== selectedClassId) setAssignedResult(null)
        fetchClassStudents(targetId)
      }
    } catch (err) {
      setToast({
        open: true,
        message: err.message || 'Không thể tải danh sách lớp học',
        severity: 'error',
      })
    } finally {
      setLoadingClasses(false)
    }
  }, [selectedClassId, fetchClassStudents])

  useEffect(() => {
    let ignore = false
    academicService
      .getClasses()
      .then((data) => {
        if (!ignore) {
          const classList = Array.isArray(data) ? data : data?.items || []
          classList.sort((a, b) => {
            const weightDiff = getSemesterWeight(b.semesterCode) - getSemesterWeight(a.semesterCode)
            if (weightDiff !== 0) return weightDiff
            return (a.classCode || '').localeCompare(b.classCode || '')
          })
          setClasses(classList)
          const requestedClass = classList.find((c) => c.classId === requestedClassId)
          const firstInSemester = classList.find((c) => c.semesterCode === requestedSemester)
          const initialClass = requestedClass || firstInSemester || classList[0]
          if (requestedSemester && !firstInSemester && !requestedClass) setSelectedSemester('ALL')
          if (initialClass) {
            setSelectedClassId(initialClass.classId)
            fetchClassStudents(initialClass.classId)
          }
        }
      })
      .catch((err) => {
        if (!ignore) {
          setToast({
            open: true,
            message: err.message || 'Không thể tải danh sách lớp học',
            severity: 'error',
          })
        }
      })
      .finally(() => {
        if (!ignore) setLoadingClasses(false)
      })

    return () => {
      ignore = true
    }
  }, [fetchClassStudents, requestedClassId, requestedSemester])

  // Tải danh sách giảng viên từ hệ thống
  useEffect(() => {
    let ignore = false
    userService
      .getInstructors()
      .then((data) => {
        if (!ignore) setInstructors(data)
      })
      .catch((err) => {
        if (!ignore) setInstructorsError(err.message || 'Không thể tải danh sách giảng viên')
      })
      .finally(() => {
        if (!ignore) setLoadingInstructors(false)
      })

    return () => {
      ignore = true
    }
  }, [instructorReload])

  // Lớp đang chọn hiện tại
  const currentClass = classes.find((c) => c.classId === selectedClassId) || null
  const assignedInstructor = useMemo(() => {
    const assignment = { ...(currentClass || {}), ...(assignedResult || {}) }
    if (!assignment.fullName && !assignment.instructorName) return null
    return resolveAssignedInstructor(assignment, instructors)
  }, [assignedResult, currentClass, instructors])

  // Tập hợp định danh sinh viên đang học trong lớp để đánh dấu trên dropdown tìm kiếm
  const enrolledStudentLookup = useMemo(() => {
    const codes = new Set()
    const emails = new Set()
    const userIds = new Set()
    students.forEach((s) => {
      if (s.status === 'Dropped') return
      const code = String(s.studentCode || s.StudentCode || s.code || '').trim().toLowerCase()
      const email = String(s.email || s.Email || s.userEmail || '').trim().toLowerCase()
      if (code) codes.add(code)
      if (email) emails.add(email)
      if (s.userId) userIds.add(String(s.userId))
    })
    return { codes, emails, userIds }
  }, [students])

  const isStudentEnrolled = useCallback(
    (student) => {
      if (!student) return false
      const code = String(
        student.studentCode || student.StudentCode || student.studentProfile?.studentCode || ''
      ).trim().toLowerCase()
      const email = String(student.email || student.Email || '').trim().toLowerCase()
      if (student.userId && enrolledStudentLookup.userIds.has(String(student.userId))) return true
      if (code && enrolledStudentLookup.codes.has(code)) return true
      if (email && enrolledStudentLookup.emails.has(email)) return true
      return false
    },
    [enrolledStudentLookup]
  )

  // Sắp xếp sinh viên chưa có trong lớp lên trên, đẩy sinh viên đã trong lớp xuống dưới
  const sortedStudentSearchResults = useMemo(() => {
    if (studentSearchResults.length <= 1) return studentSearchResults
    return [...studentSearchResults].sort((a, b) => {
      const aEnrolled = isStudentEnrolled(a) ? 1 : 0
      const bEnrolled = isStudentEnrolled(b) ? 1 : 0
      return aEnrolled - bEnrolled
    })
  }, [studentSearchResults, isStudentEnrolled])

  // Kiểm tra xem kết quả tìm kiếm có bản ghi khớp chính xác MSSV hoặc Email với từ khóa đang nhập không
  const hasExactStudentMatch = useMemo(() => {
    const normalizedQuery = studentComboQuery.trim().toLowerCase()
    if (!normalizedQuery) return false
    return studentSearchResults.some((student) => {
      const code = String(
        student.studentCode ||
          student.StudentCode ||
          student.studentProfile?.studentCode ||
          student.username ||
          ''
      )
        .trim()
        .toLowerCase()
      const email = String(student.email || student.Email || '').trim().toLowerCase()
      return code === normalizedQuery || email === normalizedQuery
    })
  }, [studentComboQuery, studentSearchResults])

  const handleClearStudentCombo = useCallback(() => {
    if (studentSearchAbortRef.current) {
      studentSearchAbortRef.current.abort()
      studentSearchAbortRef.current = null
    }
    setStudentComboQuery('')
    setStudentSearchResults([])
    setStudentComboError('')
    setStudentComboOpen(false)
    setHighlightedStudentIndex(-1)
  }, [])

  // Đóng dropdown tìm kiếm sinh viên khi click ra ngoài
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (studentComboRef.current && !studentComboRef.current.contains(event.target)) {
        setStudentComboOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Tìm kiếm sinh viên theo từ khóa (debounce 350ms + AbortController) khi nhập từ 2 ký tự trở lên
  useEffect(() => {
    const trimmed = studentComboQuery.trim()
    if (trimmed.length < 2 || !selectedClassId) {
      if (studentSearchAbortRef.current) {
        studentSearchAbortRef.current.abort()
        studentSearchAbortRef.current = null
      }
      setStudentSearchResults([])
      setSearchingStudents(false)
      setStudentComboError('')
      setStudentComboOpen(false)
      setHighlightedStudentIndex(-1)
      return
    }

    const timer = window.setTimeout(async () => {
      if (studentSearchAbortRef.current) {
        studentSearchAbortRef.current.abort()
      }
      const controller = new AbortController()
      studentSearchAbortRef.current = controller
      setSearchingStudents(true)
      setStudentComboError('')
      setStudentComboOpen(true)

      try {
        const data = await userService.getUsers({
          search: trimmed,
          role: 'Student',
          page: 1,
          size: 15,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        const items = Array.isArray(data) ? data : data?.items || []
        setStudentSearchResults(items)
        setHighlightedStudentIndex(items.length > 0 ? 0 : -1)
      } catch (err) {
        if (
          controller.signal.aborted ||
          err?.code === 'ERR_CANCELED' ||
          err?.name === 'CanceledError' ||
          err?.name === 'AbortError'
        ) {
          return
        }
        setStudentSearchResults([])
        setHighlightedStudentIndex(-1)
        setStudentComboError(err.message || 'Không thể tìm kiếm sinh viên')
      } finally {
        if (!controller.signal.aborted) {
          setSearchingStudents(false)
        }
      }
    }, 350)

    return () => {
      window.clearTimeout(timer)
      if (studentSearchAbortRef.current) {
        studentSearchAbortRef.current.abort()
        studentSearchAbortRef.current = null
      }
    }
  }, [studentComboQuery, selectedClassId])

  // Khi thay đổi lớp chọn
  const handleClassChange = (e) => {
    const newClassId = e.target.value
    setSelectedClassId(newClassId)
    setImportResult(null)
    setImportError('')
    setStudentSearch('')
    handleClearStudentCombo()
    setAssignedResult(null)
    fetchClassStudents(newClassId)
  }

  // Danh sách sinh viên sau khi lọc theo từ khóa tìm kiếm
  const filteredStudents = useMemo(() => {
    if (!studentSearch.trim()) return students
    const query = studentSearch.trim().toLowerCase()
    return students.filter((s) => {
      const code = String(s.studentCode || s.StudentCode || s.code || s.studentId || '').toLowerCase()
      const name = String(s.fullName || s.FullName || s.name || s.studentName || '').toLowerCase()
      const email = String(s.email || s.Email || s.userEmail || '').toLowerCase()
      return code.includes(query) || name.includes(query) || email.includes(query)
    })
  }, [students, studentSearch])

  // Chọn file Excel
  const processSelectedFile = (file) => {
    if (!file) return
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      setImportError('Chỉ hỗ trợ tệp .xlsx, .xls hoặc .csv')
      setSelectedFile(null)
      return
    }
    if (file.size === 0) {
      setImportError('Tệp danh sách rỗng')
      setSelectedFile(null)
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setImportError('Tệp danh sách tối đa 5 MB')
      setSelectedFile(null)
      return
    }
    setSelectedFile(file)
    setImportResult(null)
    setImportError('')
  }

  const handleFileChange = (e) => {
    processSelectedFile(e.target.files?.[0])
  }

  // Thực hiện import roster qua API POST /api/classes/{id}/roster
  const handleUploadRoster = async () => {
    if (!selectedClassId) {
      setToast({ open: true, message: 'Vui lòng chọn một lớp học trước khi import', severity: 'warning' })
      return
    }
    if (!selectedFile) {
      setToast({ open: true, message: 'Vui lòng chọn tệp danh sách sinh viên (.xlsx, .xls, .csv)', severity: 'warning' })
      return
    }

    setUploading(true)
    try {
      setImportError('')
      let fileToUpload = selectedFile
      if (selectedFile.name.toLowerCase().endsWith('.xls')) {
        const buffer = await selectedFile.arrayBuffer()
        const wb = XLSX.read(buffer, { type: 'array' })
        const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
        const newName = selectedFile.name.replace(/\.xls$/i, '.xlsx')
        fileToUpload = new File([out], newName, {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        })
      }
      const res = await academicService.importRoster(selectedClassId, fileToUpload)
      setImportResult(res)
      setShowStudents(true)
      setToast({ open: true, message: importSummary(res), severity: importSeverity(res) })
      // Cập nhật lại số sinh viên trong danh sách lớp và tải lại danh sách sinh viên thực tế
      await Promise.all([
        fetchClasses(),
        fetchClassStudents(selectedClassId),
      ])
    } catch (err) {
      setImportResult(null)
      setImportError(err.message || 'Lỗi khi import danh sách sinh viên')
    } finally {
      setUploading(false)
    }
  }

  // Mở modal Tạo & Thêm sinh viên mới (điền sẵn MSSV từ thanh tìm kiếm nếu có)
  const handleOpenAddStudentDialog = (prefillCode = '') => {
    const initialCode = typeof prefillCode === 'string' ? prefillCode.trim().toUpperCase() : ''
    setStudentComboOpen(false)
    studentDraftRef.current = { fullName: '', email: '' }
    matchedStudentByCodeRef.current = null
    setMatchedStudentByCode(null)
    setMatchedStudentByEmail(null)
    setCheckingStudentCode(false)
    setCheckingStudentEmail(false)
    setNewStudentForm({
      studentCode: initialCode,
      fullName: '',
      email: '',
    })
    setNewStudentErrors({})
    setOpenAddStudentDialog(true)
  }

  // Đóng modal và dọn sạch các trạng thái nhận diện tài khoản
  const handleCloseAddStudentDialog = () => {
    if (addingStudent) return
    if (modalCodeAbortRef.current) {
      modalCodeAbortRef.current.abort()
      modalCodeAbortRef.current = null
    }
    if (modalEmailAbortRef.current) {
      modalEmailAbortRef.current.abort()
      modalEmailAbortRef.current = null
    }
    matchedStudentByCodeRef.current = null
    setMatchedStudentByCode(null)
    setMatchedStudentByEmail(null)
    setCheckingStudentCode(false)
    setCheckingStudentEmail(false)
    setOpenAddStudentDialog(false)
  }

  // Trường hợp 2: Kiểm tra bất đồng bộ MSSV trong modal (debounce 350ms + AbortController)
  useEffect(() => {
    if (!openAddStudentDialog) return
    const trimmedCode = newStudentForm.studentCode.trim()
    if (trimmedCode.length < 2) {
      if (modalCodeAbortRef.current) {
        modalCodeAbortRef.current.abort()
        modalCodeAbortRef.current = null
      }
      setCheckingStudentCode(false)
      return
    }

    // Nếu đã nhận diện đúng MSSV này rồi (ví dụ vừa bấm "Sử dụng tài khoản này"), bỏ qua gọi lại API
    const currentMatchedCode = String(
      matchedStudentByCodeRef.current?.studentCode ||
        matchedStudentByCodeRef.current?.StudentCode ||
        matchedStudentByCodeRef.current?.studentProfile?.studentCode ||
        ''
    )
      .trim()
      .toUpperCase()
    if (matchedStudentByCodeRef.current && currentMatchedCode === trimmedCode.toUpperCase()) {
      return
    }

    const timer = window.setTimeout(async () => {
      if (modalCodeAbortRef.current) {
        modalCodeAbortRef.current.abort()
      }
      const controller = new AbortController()
      modalCodeAbortRef.current = controller
      setCheckingStudentCode(true)

      try {
        const matched = await userService.findStudentByCode(trimmedCode, { signal: controller.signal })
        if (controller.signal.aborted) return

        if (matched) {
          const matchedCode = String(
            matched.studentCode || matched.StudentCode || matched.studentProfile?.studentCode || trimmedCode
          )
            .trim()
            .toUpperCase()
          const matchedName = String(matched.fullName || matched.FullName || matched.username || '').trim()
          const matchedEmail = String(matched.email || matched.Email || '').trim().toLowerCase()

          setNewStudentForm((prev) => {
            if (!matchedStudentByCodeRef.current) {
              studentDraftRef.current = { fullName: prev.fullName, email: prev.email }
            }
            return {
              studentCode: matchedCode,
              fullName: matchedName,
              email: matchedEmail,
            }
          })
          matchedStudentByCodeRef.current = matched
          setMatchedStudentByCode(matched)
          setMatchedStudentByEmail(null)
          setNewStudentErrors((prev) => ({ ...prev, fullName: '', email: '', submit: '' }))
        } else {
          matchedStudentByCodeRef.current = null
          setMatchedStudentByCode(null)
        }
      } catch (err) {
        if (
          controller.signal.aborted ||
          err?.code === 'ERR_CANCELED' ||
          err?.name === 'CanceledError' ||
          err?.name === 'AbortError'
        ) {
          return
        }
      } finally {
        if (!controller.signal.aborted) {
          setCheckingStudentCode(false)
        }
      }
    }, 350)

    return () => {
      window.clearTimeout(timer)
      if (modalCodeAbortRef.current) {
        modalCodeAbortRef.current.abort()
        modalCodeAbortRef.current = null
      }
    }
  }, [openAddStudentDialog, newStudentForm.studentCode])

  // Trường hợp 3: Kiểm tra bất đồng bộ Email trong modal khi MSSV chưa khớp tài khoản nào
  useEffect(() => {
    if (!openAddStudentDialog || matchedStudentByCode) {
      if (modalEmailAbortRef.current) {
        modalEmailAbortRef.current.abort()
        modalEmailAbortRef.current = null
      }
      setCheckingStudentEmail(false)
      setMatchedStudentByEmail(null)
      return
    }

    const trimmedEmail = newStudentForm.email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      if (modalEmailAbortRef.current) {
        modalEmailAbortRef.current.abort()
        modalEmailAbortRef.current = null
      }
      setCheckingStudentEmail(false)
      setMatchedStudentByEmail(null)
      return
    }

    const timer = window.setTimeout(async () => {
      if (modalEmailAbortRef.current) {
        modalEmailAbortRef.current.abort()
      }
      const controller = new AbortController()
      modalEmailAbortRef.current = controller
      setCheckingStudentEmail(true)

      try {
        const matched = await userService.findStudentByEmail(trimmedEmail, { signal: controller.signal })
        if (controller.signal.aborted) return
        setMatchedStudentByEmail(matched || null)
      } catch (err) {
        if (
          controller.signal.aborted ||
          err?.code === 'ERR_CANCELED' ||
          err?.name === 'CanceledError' ||
          err?.name === 'AbortError'
        ) {
          return
        }
        setMatchedStudentByEmail(null)
      } finally {
        if (!controller.signal.aborted) {
          setCheckingStudentEmail(false)
        }
      }
    }, 350)

    return () => {
      window.clearTimeout(timer)
      if (modalEmailAbortRef.current) {
        modalEmailAbortRef.current.abort()
        modalEmailAbortRef.current = null
      }
    }
  }, [openAddStudentDialog, newStudentForm.email, matchedStudentByCode])

  // Chấp nhận gợi ý tài khoản trùng Email để điền toàn bộ dữ liệu gốc (chuyển sang chế độ chỉ đọc)
  const handleUseMatchedEmailAccount = () => {
    if (!matchedStudentByEmail) return
    const matchedCode = String(
      matchedStudentByEmail.studentCode ||
        matchedStudentByEmail.StudentCode ||
        matchedStudentByEmail.studentProfile?.studentCode ||
        matchedStudentByEmail.username ||
        ''
    )
      .trim()
      .toUpperCase()
    const matchedName = String(
      matchedStudentByEmail.fullName || matchedStudentByEmail.FullName || matchedStudentByEmail.username || ''
    ).trim()
    const matchedEmail = String(matchedStudentByEmail.email || matchedStudentByEmail.Email || '')
      .trim()
      .toLowerCase()

    studentDraftRef.current = { fullName: '', email: '' }
    matchedStudentByCodeRef.current = matchedStudentByEmail
    setMatchedStudentByCode(matchedStudentByEmail)
    setMatchedStudentByEmail(null)
    setNewStudentForm({
      studentCode: matchedCode,
      fullName: matchedName,
      email: matchedEmail,
    })
    setNewStudentErrors({})
  }

  // Thêm sinh viên đã có tài khoản từ dropdown tìm kiếm vào lớp
  const handleSelectStudentFromCombo = async (student) => {
    if (!selectedClassId || addingStudentFromCombo || !student) return
    if (isStudentEnrolled(student)) {
      setToast({
        open: true,
        message: `${student.fullName || student.username} đã có trong danh sách lớp.`,
        severity: 'info',
      })
      return
    }

    const studentCode = String(
      student.studentCode || student.StudentCode || student.studentProfile?.studentCode || student.username || ''
    ).trim()
    const fullName = String(student.fullName || student.FullName || student.username || '').trim()
    const email = String(student.email || student.Email || '').trim().toLowerCase()

    if (!studentCode || !email) {
      setToast({
        open: true,
        message: 'Tài khoản sinh viên thiếu MSSV hoặc Email hợp lệ.',
        severity: 'error',
      })
      return
    }

    setAddingStudentFromCombo(true)
    try {
      const created = await academicService.addClassStudent(selectedClassId, {
        studentCode,
        fullName: fullName || studentCode,
        email,
      })
      const addedName = created?.fullName || created?.FullName || fullName
      const addedCode = created?.studentCode || created?.StudentCode || studentCode
      handleClearStudentCombo()
      setShowStudents(true)
      setToast({
        open: true,
        message: `Đã thêm ${addedName} (${addedCode}) vào lớp thành công!`,
        severity: 'success',
      })
      await Promise.all([fetchClasses(), fetchClassStudents(selectedClassId)])
    } catch (err) {
      setToast({
        open: true,
        message: err.message || 'Không thể thêm sinh viên vào lớp.',
        severity: 'error',
      })
    } finally {
      setAddingStudentFromCombo(false)
    }
  }

  // Điều hướng bàn phím (ArrowUp, ArrowDown, Enter, Escape) trên thanh tìm kiếm sinh viên
  const handleStudentComboKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      setStudentComboOpen(false)
      return
    }
    if (!studentComboOpen) {
      if (e.key === 'ArrowDown' && studentComboQuery.trim().length >= 2) {
        e.preventDefault()
        setStudentComboOpen(true)
      }
      return
    }

    // Tổng số lựa chọn gồm danh sách kết quả (đã sắp xếp) + nút tạo mới (nếu chưa khớp chính xác)
    const showCreateOption = !hasExactStudentMatch
    const totalOptions = sortedStudentSearchResults.length + (showCreateOption ? 1 : 0)
    if (totalOptions === 0) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightedStudentIndex((prev) => (prev + 1) % totalOptions)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightedStudentIndex((prev) => (prev <= 0 ? totalOptions - 1 : prev - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (highlightedStudentIndex >= 0 && highlightedStudentIndex < sortedStudentSearchResults.length) {
        handleSelectStudentFromCombo(sortedStudentSearchResults[highlightedStudentIndex])
      } else if (
        showCreateOption &&
        (highlightedStudentIndex === sortedStudentSearchResults.length || sortedStudentSearchResults.length === 0)
      ) {
        handleOpenAddStudentDialog(studentComboQuery)
      } else if (sortedStudentSearchResults.length > 0) {
        handleSelectStudentFromCombo(sortedStudentSearchResults[0])
      }
    }
  }

  // Tạo mới hoặc thêm sinh viên có sẵn vào lớp qua POST /api/classes/{classId}/students
  const handleAddSingleStudent = async (e) => {
    if (e && e.preventDefault) e.preventDefault()
    if (matchedStudentByEmail && !matchedStudentByCode) return

    const errors = {}
    if (!selectedClassId) errors.submit = 'Vui lòng chọn một lớp học'
    const studentCode = newStudentForm.studentCode.trim().toUpperCase()
    const fullName = newStudentForm.fullName.trim()
    const email = newStudentForm.email.trim().toLowerCase()

    if (!studentCode) errors.studentCode = 'Mã sinh viên không được để trống'

    if (!fullName) errors.fullName = 'Họ và tên không được để trống'
    else if (fullName.length > 100) errors.fullName = 'Họ và tên tối đa 100 ký tự'
    if (!email) errors.email = 'Email không được để trống'
    else if (email.length > 255) errors.email = 'Email tối đa 255 ký tự'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Email không đúng định dạng'

    if (Object.keys(errors).length > 0) {
      setNewStudentErrors(errors)
      return
    }

    setAddingStudent(true)
    setNewStudentErrors({})
    try {
      const created = await academicService.addClassStudent(selectedClassId, {
        studentCode,
        fullName,
        email,
      })
      const actualName =
        created?.fullName ||
        created?.FullName ||
        matchedStudentByCode?.fullName ||
        matchedStudentByCode?.FullName ||
        fullName
      const actualCode =
        created?.studentCode ||
        created?.StudentCode ||
        matchedStudentByCode?.studentCode ||
        matchedStudentByCode?.StudentCode ||
        studentCode
      matchedStudentByCodeRef.current = null
      setMatchedStudentByCode(null)
      setMatchedStudentByEmail(null)
      setOpenAddStudentDialog(false)
      handleClearStudentCombo()
      setShowStudents(true)
      setToast({
        open: true,
        message: `Đã thêm ${actualName} (${actualCode}) vào lớp thành công!`,
        severity: 'success',
      })
      await Promise.all([fetchClasses(), fetchClassStudents(selectedClassId)])
    } catch (err) {
      setNewStudentErrors({ submit: err.message || 'Không thể thêm sinh viên vào lớp.' })
    } finally {
      setAddingStudent(false)
    }
  }

  // Thực hiện phân công giảng viên qua API POST /api/classes/assign-instructor
  const handleAssignInstructor = async (e) => {
    e.preventDefault()
    if (!selectedClassId) {
      setToast({ open: true, message: 'Vui lòng chọn một lớp học', severity: 'warning' })
      return
    }
    if (!instructorForm.instructorCode || !instructorForm.fullName || !instructorForm.email) {
      setToast({ open: true, message: 'Vui lòng điền đủ thông tin giảng viên', severity: 'warning' })
      return
    }

    setAssigning(true)
    const payload = {
      classId: selectedClassId,
      instructorCode: instructorForm.instructorCode,
      fullName: instructorForm.fullName,
      email: instructorForm.email,
      academicTitle: instructorForm.academicTitle || 'Giảng viên',
    }
    try {
      await submitAssignment(payload)
    } catch (err) {
      if (err.cause?.response?.status === 409) {
        setReplaceConfirm({ message: err.message, payload })
      } else {
        setToast({
          open: true,
          message: err.message || 'Phân công giảng viên thất bại',
          severity: 'error',
        })
      }
    } finally {
      setAssigning(false)
    }
  }

  // Gửi phân công và báo rõ đã đổi gì (giảng viên cũ -> mới, lớp nào)
  const submitAssignment = async (payload) => {
    const res = await academicService.assignInstructor(payload)
    const newName = res?.fullName || payload.fullName
    const classLabel = res?.classCode ? ` lớp ${res.classCode}` : ' lớp'
    setAssignedResult({
      ...(res || {}),
      fullName: newName,
      email: res?.email || payload.email,
      academicTitle: res?.academicTitle || payload.academicTitle || 'Giảng viên',
    })
    setOpenAssignDialog(false)
    setToast({
      open: true,
      message: res?.previousInstructorName
        ? `Đã thay giảng viên ${res.previousInstructorName} bằng ${newName} cho${classLabel}.`
        : `Đã phân công giảng viên ${newName} cho${classLabel}.`,
      severity: 'success',
    })
    fetchClasses()
    return res
  }

  const handleConfirmReplace = async () => {
    if (!replaceConfirm) return
    setAssigning(true)
    try {
      await submitAssignment({ ...replaceConfirm.payload, replaceExisting: true })
      setReplaceConfirm(null)
    } catch (err) {
      setToast({ open: true, message: err.message || 'Phân công giảng viên thất bại', severity: 'error' })
    } finally {
      setAssigning(false)
    }
  }

  // Chọn một giảng viên từ danh sách
  const handleSelectInstructor = (instructor) => {
    setInstructorForm({
      instructorCode: instructor?.code || '',
      fullName: instructor?.name || '',
      email: instructor?.email || '',
      academicTitle: instructor?.title || '',
    })
  }

  // Mở modal Thêm giảng viên mới
  const handleOpenAddInstructorDialog = () => {
    const nextIndex = instructors.length + 1
    const suggestedCode = `LEC-${String(nextIndex).padStart(3, '0')}`
    setNewInstructorForm({
      instructorCode: suggestedCode,
      fullName: '',
      email: '',
      academicTitle: 'Tiến sĩ',
    })
    setNewInstructorErrors({})
    setOpenAssignDialog(true)
  }

  // Thêm giảng viên mới vào hệ thống và chọn để phân công
  const handleCreateNewInstructor = async (e) => {
    if (e && e.preventDefault) e.preventDefault()

    const errors = {}
    if (!selectedClassId) errors.submit = 'Vui lòng chọn một lớp học'
    const instCode = newInstructorForm.instructorCode.trim()
    const instName = newInstructorForm.fullName.trim()
    const instEmail = newInstructorForm.email.trim()
    const instTitle = newInstructorForm.academicTitle?.trim() || ''

    if (!instCode) errors.instructorCode = 'Mã giảng viên không được để trống'
    else if (instCode.length > 20) errors.instructorCode = 'Mã giảng viên tối đa 20 ký tự'
    if (!instName) errors.fullName = 'Họ và tên giảng viên không được để trống'
    else if (instName.length > 100) errors.fullName = 'Họ và tên tối đa 100 ký tự'
    if (!instEmail) errors.email = 'Email không được để trống'
    else if (instEmail.length > 255) errors.email = 'Email tối đa 255 ký tự'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(instEmail)) errors.email = 'Email không đúng định dạng'
    if (instTitle.length > 50) errors.academicTitle = 'Học hàm / chức danh tối đa 50 ký tự'

    if (Object.keys(errors).length > 0) {
      setNewInstructorErrors(errors)
      return
    }

    setCreatingInstructor(true)
    setNewInstructorErrors({})

    const newInst = {
      code: newInstructorForm.instructorCode.trim().toUpperCase(),
      name: newInstructorForm.fullName.trim(),
      email: newInstructorForm.email.trim().toLowerCase(),
      title: newInstructorForm.academicTitle?.trim() || 'Giảng viên',
    }

    // BE tạo tài khoản (nếu chưa có), gửi email kích hoạt và phân công luôn vào lớp đang chọn
    const payload = {
      classId: selectedClassId,
      instructorCode: newInst.code,
      fullName: newInst.name,
      email: newInst.email,
      academicTitle: newInst.title,
    }
    let assigned
    try {
      assigned = await submitAssignment(payload)
    } catch (err) {
      if (err.cause?.response?.status === 409) {
        setOpenAssignDialog(false)
        setReplaceConfirm({ message: err.message, payload })
      } else {
        setNewInstructorErrors({ submit: err.message || 'Không thể phân công giảng viên.' })
      }
      setCreatingInstructor(false)
      return
    }

    setCreatingInstructor(false)

    // Cập nhật danh sách giảng viên cục bộ (đặt lên đầu danh sách để dễ thấy)
    setInstructors((prev) => {
      const exists = prev.some(
        (item) => item.code.toUpperCase() === newInst.code || item.email.toLowerCase() === newInst.email
      )
      if (exists) {
        return prev.map((item) =>
          item.code.toUpperCase() === newInst.code || item.email.toLowerCase() === newInst.email ? newInst : item
        )
      }
      return [newInst, ...prev]
    })

    // Tự động chọn ngay giảng viên mới tạo
    setInstructorForm({
      instructorCode: newInst.code,
      fullName: newInst.name,
      email: newInst.email,
      academicTitle: newInst.title,
    })

    if (assigned?.accountCreated) {
      setToast({
        open: true,
        message: `Đã phân công ${newInst.name}. Email tài khoản đã gửi tới ${newInst.email}.`,
        severity: 'success',
      })
    }
  }

  return (
    <Box>
      {/* Class Selector Bar */}
      <Paper
        elevation={0}
        sx={{
          p: 2,
          mb: 2.5,
          borderRadius: 2,
          border: '1px solid #e4e6ef',
          bgcolor: 'background.paper',
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          flexWrap: 'wrap',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flex: 1, minWidth: 320, flexWrap: 'wrap' }}>
          {/* Phân loại theo kỳ học */}
          <Box sx={{ minWidth: 190 }}>
            <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 700, display: 'block', fontSize: 11, mb: 0.5 }}>
              Học kỳ
            </Typography>
            <Select
              fullWidth
              size="small"
              value={selectedSemester}
              onChange={handleSemesterChange}
              sx={{ borderRadius: 1.5, height: 40, fontSize: 13, bgcolor: '#fafbff' }}
            >
              <MenuItem value="ALL" sx={{ fontSize: 13, fontWeight: 700 }}>
                Tất cả các kỳ ({classes.length} lớp)
              </MenuItem>
              {semestersList.map((sem) => (
                <MenuItem key={sem.code} value={sem.code} sx={{ fontSize: 13 }}>
                  Kỳ {sem.code} ({sem.count} lớp)
                </MenuItem>
              ))}
            </Select>
          </Box>

          {/* Chọn lớp môn học */}
          <Box sx={{ flex: 1, minWidth: 260 }}>
            <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 700, display: 'block', fontSize: 11, mb: 0.5 }}>
              Lớp
            </Typography>
            {loadingClasses ? (
              <CircularProgress size={20} />
            ) : (
              <Select
                fullWidth
                size="small"
                value={selectedClassId}
                onChange={handleClassChange}
                sx={{ borderRadius: 1.5, height: 40, fontSize: 13, bgcolor: '#fafbff' }}
                displayEmpty
              >
                {filteredClasses.length === 0 && (
                  <MenuItem value="" disabled>
                    Không có lớp nào trong kỳ này
                  </MenuItem>
                )}
                {selectedSemester === 'ALL'
                  ? groupedClassesBySemester.map((group) => [
                      <ListSubheader
                        key={`header-${group.semesterCode}`}
                        sx={{
                          bgcolor: '#f1f5f9',
                          color: '#0058be',
                          fontWeight: 800,
                          fontSize: 11,
                          lineHeight: '32px',
                          borderBottom: '1px solid #e2e8f0',
                        }}
                      >
                        📅 HỌC KỲ {group.semesterCode} ({group.classes.length} LỚP)
                      </ListSubheader>,
                      ...group.classes.map((cls) => (
                        <MenuItem key={cls.classId} value={cls.classId} sx={{ fontSize: 13, pl: 3 }}>
                          <strong>{cls.classCode}</strong> - {cls.courseName || cls.courseCode} | Sĩ số: {cls.currentStudents || 0}/{cls.maxStudents || 30}
                        </MenuItem>
                      )),
                    ])
                  : filteredClasses.map((cls) => (
                      <MenuItem key={cls.classId} value={cls.classId} sx={{ fontSize: 13 }}>
                        <strong>{cls.classCode}</strong> - {cls.courseName || cls.courseCode} ({cls.semesterCode || 'Học kỳ'}) | Sĩ số: {cls.currentStudents || 0}/{cls.maxStudents || 30}
                      </MenuItem>
                    ))}
              </Select>
            )}
          </Box>
        </Box>

      </Paper>

      {/* Main Form Split */}
      <Grid container spacing={3}>
        {/* Left Column: Tải file danh sách sinh viên */}
        <Grid size={{ xs: 12, md: 7 }}>
          <Paper
            elevation={0}
            sx={{
              p: 3,
              borderRadius: 2,
              border: '1px solid #e4e6ef',
              bgcolor: 'background.paper',
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
              <Typography variant="h6" sx={{ fontWeight: 700, fontSize: 16, color: 'text.primary' }}>
                Sinh viên
              </Typography>
              <Button
                size="small"
                startIcon={<DownloadIcon sx={{ fontSize: 16 }} />}
                onClick={downloadRosterTemplate}
                sx={{ textTransform: 'none', fontWeight: 700, fontSize: 12 }}
              >
                Tải tệp mẫu
              </Button>
            </Box>

            {/* Drag and Drop Zone */}
            <Box
              component="label"
              onDragEnter={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setIsDragging(true)
              }}
              onDragOver={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setIsDragging(true)
              }}
              onDragLeave={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setIsDragging(false)
              }}
              onDrop={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setIsDragging(false)
                processSelectedFile(e.dataTransfer.files?.[0])
              }}
              sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                p: 2,
                border: '1.5px dashed',
                borderColor: isDragging ? '#0B4F96' : '#CBD5E1',
                borderRadius: '12px',
                bgcolor: isDragging ? '#EFF6FF' : '#fafbff',
                cursor: 'pointer',
                transition: 'all 0.2s',
                textAlign: 'center',
                '&:hover': { borderColor: '#0B4F96', bgcolor: '#EFF6FF' },
              }}
            >
              <input type="file" accept=".xlsx, .xls, .csv" hidden onChange={handleFileChange} />
              <CloudUploadIcon sx={{ fontSize: 26, color: '#0058be', mb: 0.5 }} />
              <Typography variant="body2" sx={{ fontWeight: 700, color: '#0058be', mb: 0.5 }}>
                {selectedFile ? selectedFile.name : 'Bấm để chọn tệp hoặc kéo thả tệp Excel vào đây'}
              </Typography>
              <Typography variant="caption" sx={{ color: '#81899a', fontSize: 11 }}>
                Hỗ trợ định dạng .xlsx, .xls, .csv (tối đa 5MB)
              </Typography>
            </Box>

            <Box sx={{ mt: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              {selectedFile ? (
                <Chip
                  label={`Đã chọn: ${selectedFile.name} (${(selectedFile.size / 1024).toFixed(1)} KB)`}
                  size="small"
                  sx={{ bgcolor: '#eaedff', color: '#0058be', fontWeight: 700, fontSize: 11 }}
                />
              ) : (
                <Typography variant="caption" sx={{ color: '#81899a', fontSize: 11 }}>
                  Chưa có file nào được nạp
                </Typography>
              )}

              <Button
                variant="contained"
                onClick={handleUploadRoster}
                disabled={!selectedFile || !selectedClassId || uploading}
                startIcon={uploading ? <CircularProgress size={16} color="inherit" /> : <CloudUploadIcon />}
                sx={{
                  bgcolor: '#0058be',
                  textTransform: 'none',
                  fontWeight: 700,
                  fontSize: 13,
                  boxShadow: 'none',
                  '&:hover': { bgcolor: '#0049a3' },
                }}
              >
                {uploading ? 'Đang nạp tệp...' : 'Tải lên & Ghi danh'}
              </Button>
            </Box>

            {importError && (
              <Alert severity="error" sx={{ mt: 3 }} onClose={() => setImportError('')}>
                {importError}
              </Alert>
            )}

            {/* Import Result Notification */}
            {importResult && (() => {
              const failedRows = readImportResult(importResult).rows.filter((row) => row.outcome === 'Failed')

              return (
                <Box sx={{ mt: 3 }}>
                  <Alert
                    severity={importSeverity(importResult)}
                    sx={{ borderRadius: 1.5, fontSize: 13, fontWeight: 600 }}
                  >
                    {importSummary(importResult)}
                  </Alert>

                  {failedRows.length > 0 && (
                    <TableContainer sx={{ mt: 1.5, border: '1px solid #e5e7eb', borderRadius: 1.5, maxHeight: 360 }}>
                      <Table size="small" stickyHeader>
                        <TableHead>
                          <TableRow>
                            {['Dòng', 'MSSV', 'Họ tên', 'Email', 'Lỗi'].map((h) => (
                              <TableCell key={h} sx={{ fontWeight: 700, fontSize: 12, bgcolor: 'action.hover' }}>
                                {h}
                              </TableCell>
                            ))}
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {failedRows.map((row) => (
                            <TableRow key={row.rowNumber}>
                              <TableCell sx={{ fontSize: 12 }}>{row.rowNumber}</TableCell>
                              <TableCell sx={{ fontSize: 12, fontWeight: 600 }}>{row.studentCode || '—'}</TableCell>
                              <TableCell sx={{ fontSize: 12 }}>{row.fullName || '—'}</TableCell>
                              <TableCell sx={{ fontSize: 12 }}>{row.email || '—'}</TableCell>
                              <TableCell sx={{ fontSize: 12, color: '#ef4444' }}>{row.message}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  )}

                </Box>
              )
            })()}

            {canManageRoster && (
              <Box ref={studentComboRef} sx={{ position: 'relative', mt: 2.5 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Thêm sinh viên vào lớp"
                  placeholder="Nhập MSSV, họ tên hoặc email để tìm hoặc thêm mới..."
                  disabled={!selectedClassId || addingStudentFromCombo}
                  value={studentComboQuery}
                  onChange={(e) => setStudentComboQuery(e.target.value)}
                  onFocus={() => {
                    if (studentComboQuery.trim().length >= 2) {
                      setStudentComboOpen(true)
                    }
                  }}
                  onKeyDown={handleStudentComboKeyDown}
                  slotProps={{
                    inputLabel: { shrink: true },
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchIcon sx={{ fontSize: 18, color: '#9ca3af' }} />
                        </InputAdornment>
                      ),
                      endAdornment: (
                        <InputAdornment position="end">
                          {(searchingStudents || addingStudentFromCombo) && (
                            <CircularProgress size={16} sx={{ color: '#0058be', mr: studentComboQuery ? 0.5 : 0 }} />
                          )}
                          {studentComboQuery && !addingStudentFromCombo && (
                            <IconButton
                              size="small"
                              aria-label="Xóa từ khóa"
                              onClick={handleClearStudentCombo}
                              edge="end"
                              sx={{ p: 0.25, color: '#6b7280' }}
                            >
                              <CloseIcon sx={{ fontSize: 16 }} />
                            </IconButton>
                          )}
                        </InputAdornment>
                      ),
                    },
                  }}
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      borderRadius: 1.5,
                      bgcolor: '#fafbff',
                      fontSize: 13,
                    },
                  }}
                />

                {studentComboOpen && studentComboQuery.trim().length >= 2 && (
                  <Paper
                    elevation={4}
                    sx={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      top: '100%',
                      mt: 0.5,
                      zIndex: 1300,
                      borderRadius: 1.5,
                      border: '1px solid #e4e6ef',
                      bgcolor: '#ffffff',
                      overflow: 'hidden',
                      boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.12), 0 8px 10px -6px rgba(15, 23, 42, 0.08)',
                    }}
                  >
                    <Box sx={{ maxHeight: 260, overflowY: 'auto' }}>
                      {searchingStudents && studentSearchResults.length === 0 ? (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 2, color: '#64748b' }}>
                          <CircularProgress size={16} sx={{ color: '#0058be' }} />
                          <Typography sx={{ fontSize: 12.5 }}>Đang tìm kiếm sinh viên...</Typography>
                        </Box>
                      ) : studentComboError ? (
                        <Box sx={{ px: 2, py: 1.5 }}>
                          <Typography sx={{ fontSize: 12.5, color: '#ef4444' }}>{studentComboError}</Typography>
                        </Box>
                      ) : sortedStudentSearchResults.length === 0 ? (
                        <Box sx={{ px: 2, py: 1.75 }}>
                          <Typography sx={{ fontSize: 12.5, color: '#64748b' }}>
                            Không tìm thấy sinh viên phù hợp với &quot;{studentComboQuery.trim()}&quot;
                          </Typography>
                        </Box>
                      ) : (
                        sortedStudentSearchResults.map((student, idx) => {
                          const fullName = student.fullName || student.FullName || student.username || 'Chưa cập nhật tên'
                          const code =
                            student.studentCode ||
                            student.StudentCode ||
                            student.studentProfile?.studentCode ||
                            student.username ||
                            '—'
                          const email = student.email || student.Email || '—'
                          const avatarLetter = String(fullName || code).trim().charAt(0).toUpperCase()
                          const enrolled = isStudentEnrolled(student)
                          const isHighlighted = idx === highlightedStudentIndex

                          return (
                            <Box
                              key={student.userId || `${code}-${idx}`}
                              onMouseEnter={() => setHighlightedStudentIndex(idx)}
                              onClick={() => handleSelectStudentFromCombo(student)}
                              sx={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 1.5,
                                px: 1.75,
                                py: 1.1,
                                cursor: enrolled ? 'default' : 'pointer',
                                opacity: enrolled ? 0.65 : 1,
                                bgcolor: isHighlighted ? '#f0f4ff' : 'transparent',
                                borderBottom: '1px solid #f1f5f9',
                                transition: 'background-color 0.15s',
                                '&:hover': { bgcolor: enrolled ? '#f8fafc' : '#f0f4ff' },
                              }}
                            >
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0, flex: 1 }}>
                                <Avatar
                                  sx={{
                                    width: 32,
                                    height: 32,
                                    bgcolor: '#eaedff',
                                    color: '#0058be',
                                    fontSize: 13,
                                    fontWeight: 700,
                                    flexShrink: 0,
                                  }}
                                >
                                  {avatarLetter}
                                </Avatar>
                                <Box sx={{ minWidth: 0, flex: 1 }}>
                                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                                    <Typography
                                      sx={{
                                        fontWeight: 700,
                                        fontSize: 13,
                                        color: '#131b2e',
                                        lineHeight: 1.3,
                                      }}
                                    >
                                      {fullName}
                                    </Typography>
                                    <Chip
                                      label={code}
                                      size="small"
                                      sx={{
                                        height: 20,
                                        fontSize: 11,
                                        fontWeight: 700,
                                        bgcolor: '#eff6ff',
                                        color: '#1d4ed8',
                                        borderRadius: 1,
                                      }}
                                    />
                                  </Box>
                                  <Typography
                                    sx={{
                                      fontSize: 11.5,
                                      color: '#64748b',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {email}
                                  </Typography>
                                </Box>
                              </Box>

                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
                                {student.isActive ? (
                                  <Chip
                                    size="small"
                                    label="✓ Đã kích hoạt"
                                    sx={{
                                      height: 22,
                                      fontSize: 11,
                                      fontWeight: 700,
                                      bgcolor: '#ecfdf5',
                                      color: '#059669',
                                    }}
                                  />
                                ) : student.activationPending ? (
                                  <Chip
                                    size="small"
                                    label="Chờ kích hoạt"
                                    sx={{
                                      height: 22,
                                      fontSize: 11,
                                      fontWeight: 700,
                                      bgcolor: '#fffbeb',
                                      color: '#b45309',
                                    }}
                                  />
                                ) : (
                                  <Chip
                                    size="small"
                                    label="Đã khóa"
                                    sx={{
                                      height: 22,
                                      fontSize: 11,
                                      fontWeight: 700,
                                      bgcolor: '#fef2f2',
                                      color: '#ef4444',
                                    }}
                                  />
                                )}
                                {enrolled && (
                                  <Chip
                                    size="small"
                                    label="Đã trong lớp"
                                    sx={{
                                      height: 22,
                                      fontSize: 11,
                                      fontWeight: 700,
                                      bgcolor: '#f1f5f9',
                                      color: '#64748b',
                                    }}
                                  />
                                )}
                              </Box>
                            </Box>
                          )
                        })
                      )}
                    </Box>

                    {/* Nút tạo tài khoản mới ở cuối dropdown: chỉ hiển thị khi chưa có sinh viên khớp chính xác MSSV/Email */}
                    {!hasExactStudentMatch && (
                      <Box
                        onMouseEnter={() => setHighlightedStudentIndex(sortedStudentSearchResults.length)}
                        onClick={() => handleOpenAddStudentDialog(studentComboQuery)}
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 1,
                          px: 1.75,
                          py: 1.25,
                          borderTop: '1px solid #e4e6ef',
                          bgcolor: highlightedStudentIndex === sortedStudentSearchResults.length ? '#eaf1ff' : '#fafbff',
                          color: '#0058be',
                          cursor: 'pointer',
                          transition: 'background-color 0.15s',
                          '&:hover': { bgcolor: '#eaf1ff' },
                        }}
                      >
                        <PersonAddIcon sx={{ fontSize: 17, color: '#0058be', flexShrink: 0 }} />
                        <Typography sx={{ fontSize: 13, fontWeight: 700, color: '#0058be' }}>
                          + Tạo tài khoản mới với mã &quot;{studentComboQuery.trim()}&quot;
                        </Typography>
                      </Box>
                    )}
                  </Paper>
                )}
              </Box>
            )}

            {/* Danh sách sinh viên thực tế trong lớp */}
            <Box sx={{ mt: 3, pt: 2.5, borderTop: '1px solid #f0f2f5' }}>
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 1.5,
                  mb: 1.5,
                }}
              >
                <Box
                  sx={{ display: 'flex', alignItems: 'center', gap: 1, cursor: 'pointer' }}
                  onClick={() => setShowStudents((current) => !current)}
                >
                  <ExpandMoreIcon
                    sx={{ fontSize: 20, color: '#0058be', transform: showStudents ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
                  />
                  <Typography variant="subtitle1" sx={{ fontWeight: 800, color: 'text.primary', fontSize: 14 }}>
                    {showStudents ? 'Ẩn danh sách sinh viên' : 'Xem danh sách sinh viên'}
                  </Typography>
                  <Chip
                    label={`${students.length} sinh viên`}
                    size="small"
                    sx={{
                      bgcolor: students.length > 0 ? '#ecfdf5' : '#f1f5f9',
                      color: students.length > 0 ? '#047857' : '#64748b',
                      fontWeight: 700,
                      fontSize: 11,
                      height: 22,
                    }}
                  />
                </Box>

                {showStudents && students.length > 0 && (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  {pendingCount > 0 && (
                    <Button
                      size="small"
                      variant="contained"
                      onClick={() => setActivateOpen(true)}
                      sx={{ textTransform: 'none', fontWeight: 700, fontSize: 12, whiteSpace: 'nowrap', bgcolor: '#0058be' }}
                    >
                      Kích hoạt {pendingCount} tài khoản chờ
                    </Button>
                  )}
                  <TextField
                    size="small"
                    placeholder="Tìm theo Mã SV, Tên, Email..."
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchIcon sx={{ fontSize: 18, color: '#9ca3af' }} />
                        </InputAdornment>
                      ),
                    }}
                    sx={{
                      width: { xs: '100%', sm: 220 },
                      '& .MuiOutlinedInput-root': {
                        height: 34,
                        fontSize: 12,
                        borderRadius: 1.5,
                        bgcolor: '#fafbff',
                      },
                    }}
                  />
                </Box>
                )}
              </Box>

              <Dialog open={activateOpen} onClose={() => !activating && setActivateOpen(false)} maxWidth="xs" fullWidth>
                <DialogTitle sx={{ fontWeight: 800, fontSize: 16 }}>Kích hoạt {pendingCount} tài khoản chờ</DialogTitle>
                <DialogContent dividers>
                  <Typography sx={{ fontSize: 13, color: '#424754', mb: 2 }}>
                    Các sinh viên đang chờ kích hoạt của lớp sẽ dùng chung mật khẩu tạm này. Lần đầu đăng nhập phải đổi mật
                    khẩu. Tài khoản bị khóa giữ nguyên.
                  </Typography>
                  <TextField
                    label="Mật khẩu tạm *"
                    size="small"
                    fullWidth
                    autoFocus
                    value={activatePassword}
                    onChange={(e) => setActivatePassword(e.target.value)}
                    error={Boolean(activatePasswordError)}
                    helperText={activatePasswordError || 'Tối thiểu 8 ký tự, có chữ hoa, chữ thường và chữ số'}
                  />
                </DialogContent>
                <DialogActions sx={{ p: 2 }}>
                  <Button onClick={() => setActivateOpen(false)} disabled={activating} sx={{ textTransform: 'none', color: '#6b7280' }}>
                    Hủy
                  </Button>
                  <Button
                    variant="contained"
                    onClick={handleActivateClass}
                    disabled={activating || !activatePassword || Boolean(activatePasswordError)}
                    sx={{ textTransform: 'none', fontWeight: 700, bgcolor: '#0058be' }}
                  >
                    {activating ? 'Đang kích hoạt...' : 'Kích hoạt'}
                  </Button>
                </DialogActions>
              </Dialog>

              <Collapse in={showStudents} unmountOnExit>
              {loadingStudents ? (
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', py: 4, gap: 1.5 }}>
                  <CircularProgress size={22} />
                  <Typography variant="body2" sx={{ color: '#6b7280', fontSize: 13 }}>
                    Đang tải danh sách sinh viên của lớp...
                  </Typography>
                </Box>
              ) : students.length === 0 ? (
                <Alert severity="info" sx={{ borderRadius: 1.5, fontSize: 12 }}>
                  Lớp hiện chưa có sinh viên nào được ghi danh. Vui lòng chọn file Excel và bấm <strong>Tải lên &amp; Ghi danh</strong> ở trên.
                </Alert>
              ) : (
                <>
                  <TableContainer
                    sx={{
                      border: '1px solid #e4e6ef',
                      borderRadius: 1.5,
                      maxHeight: 380,
                      overflowY: 'auto',
                    }}
                  >
                    <Table size="small" stickyHeader sx={{ '& .MuiTableCell-root': { px: 1 } }}>
                      <TableHead>
                        <TableRow sx={{ '& th': { bgcolor: 'action.hover', fontWeight: 800, fontSize: 11, color: 'text.secondary', whiteSpace: 'nowrap' } }}>
                          <TableCell align="center" sx={{ width: 40 }}>STT</TableCell>
                          <TableCell>MÃ SV</TableCell>
                          <TableCell>HỌ VÀ TÊN</TableCell>
                          <TableCell>EMAIL</TableCell>
                          <TableCell sx={{ width: 140 }}>TÀI KHOẢN</TableCell>
                          {canManageRoster && <TableCell sx={{ width: 120 }} />}
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {filteredStudents.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={canManageRoster ? 6 : 5} align="center" sx={{ py: 3, color: '#9ca3af', fontSize: 12 }}>
                              Không tìm thấy sinh viên nào khớp với từ khóa &quot;{studentSearch}&quot;
                            </TableCell>
                          </TableRow>
                        ) : (
                          filteredStudents.map((s, index) => {
                            const code = s.studentCode || s.StudentCode || s.code || s.studentId || '—'
                            const name = s.fullName || s.FullName || s.name || s.studentName || '—'
                            const email = s.email || s.Email || s.userEmail || '—'

                            return (
                              <TableRow key={s.studentProfileId || s.id || `${code}-${index}`} hover>
                                <TableCell align="center" sx={{ fontSize: 12, color: 'text.secondary' }}>
                                  {index + 1}
                                </TableCell>
                                <TableCell sx={{ fontWeight: 700, fontSize: 12, color: '#0058be' }}>
                                  <Chip
                                    label={code}
                                    size="small"
                                    sx={{
                                      height: 22,
                                      fontSize: 11,
                                      fontWeight: 700,
                                      bgcolor: '#eff6ff',
                                      color: '#1d4ed8',
                                      borderRadius: 1,
                                    }}
                                  />
                                </TableCell>
                                <TableCell sx={{ fontWeight: 600, fontSize: 12, color: 'text.primary' }}>
                                  {name}
                                </TableCell>
                                <TableCell sx={{ fontSize: 12, color: 'text.secondary', wordBreak: 'break-all' }}>
                                  {email}
                                </TableCell>
                                <TableCell>
                                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, whiteSpace: 'nowrap' }}>
                                    <AccountStatusChip account={s} />
                                    {s.activationPending && (
                                      <Tooltip title="Gửi lại mail">
                                        <span>
                                          <IconButton
                                            size="small"
                                            color="primary"
                                            aria-label="Gửi lại mail"
                                            disabled={resendingId === s.userId}
                                            onClick={() => handleResend(s.userId)}
                                            sx={{ p: 0.25 }}
                                          >
                                            <MailIcon sx={{ fontSize: 18 }} />
                                          </IconButton>
                                        </span>
                                      </Tooltip>
                                    )}
                                  </Box>
                                </TableCell>
                                {canManageRoster && (
                                  <TableCell>
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, whiteSpace: 'nowrap' }}>
                                      {s.status === 'Dropped' ? (
                                        <>
                                          <Chip size="small" label="Đã thôi học" sx={{ height: 22, fontSize: 11, fontWeight: 700, bgcolor: '#f1f5f9', color: '#64748b' }} />
                                          <Tooltip title="Cho học lại">
                                            <span>
                                              <IconButton
                                                size="small"
                                                aria-label="Cho học lại"
                                                disabled={rosterBusy === s.studentProfileId}
                                                onClick={() => undoDrop(s)}
                                                sx={{ p: 0.25 }}
                                              >
                                                <UndoIcon sx={{ fontSize: 18 }} />
                                              </IconButton>
                                            </span>
                                          </Tooltip>
                                        </>
                                      ) : (
                                        <>
                                          <Tooltip title="Thôi học">
                                            <span>
                                              <IconButton
                                                size="small"
                                                color="error"
                                                aria-label="Thôi học"
                                                disabled={rosterBusy === s.studentProfileId}
                                                onClick={() => setDropTarget(s)}
                                                sx={{ p: 0.25 }}
                                              >
                                                <DropIcon sx={{ fontSize: 18 }} />
                                              </IconButton>
                                            </span>
                                          </Tooltip>
                                        </>
                                      )}
                                    </Box>
                                  </TableCell>
                                )}
                              </TableRow>
                            )
                          })
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>

                  {studentSearch && filteredStudents.length > 0 && (
                    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.5, fontSize: 11 }}>
                      Hiển thị {filteredStudents.length} / {students.length} sinh viên khớp kết quả tìm kiếm
                    </Typography>
                  )}
                </>
              )}
              </Collapse>
            </Box>

          </Paper>
        </Grid>

        {/* Right Column: Phân công giảng viên */}
        <Grid size={{ xs: 12, md: 5 }} sx={{ alignSelf: 'start' }}>
          <Paper
            elevation={0}
            sx={{
              p: 3,
              borderRadius: 2,
              border: '1px solid #e4e6ef',
              bgcolor: 'background.paper',
            }}
          >
            <Box>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1.5 }}>
                <Typography variant="h6" sx={{ fontWeight: 700, fontSize: 16, color: 'text.primary' }}>
                  Giảng viên phụ trách
                </Typography>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<PersonAddIcon sx={{ fontSize: 16 }} />}
                  onClick={handleOpenAddInstructorDialog}
                  sx={{
                    textTransform: 'none',
                    fontWeight: 700,
                    fontSize: 12,
                    borderRadius: 1.5,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  Thêm mới
                </Button>
              </Box>

              {/* Giảng viên hiện tại của lớp */}
              {assignedInstructor ? (
                <Paper
                  elevation={0}
                  sx={{
                    p: 2,
                    borderRadius: 2,
                    bgcolor: 'action.hover',
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 2,
                    mb: 2.5,
                  }}
                >
                  <Avatar
                    sx={{
                      width: 44,
                      height: 44,
                      bgcolor: '#0058be',
                      fontWeight: 800,
                      fontSize: 14,
                    }}
                  >
                    <PersonIcon />
                  </Avatar>
                  <Box sx={{ flex: 1 }}>
                    <Typography variant="body1" sx={{ fontWeight: 800, color: 'text.primary', fontSize: 13 }}>
                      {assignedInstructor.fullName}
                    </Typography>
                    <Typography variant="caption" sx={{ color: '#6b7280', fontSize: 11, display: 'block', mb: 0.5 }}>
                      {assignedInstructor.email || 'Chưa có email trong hồ sơ'}
                    </Typography>
                    <Chip
                      label={assignedInstructor.academicTitle}
                      size="small"
                      sx={{
                        height: 20,
                        fontSize: 11,
                        fontWeight: 700,
                        bgcolor: '#eaedff',
                        color: '#0058be',
                        borderRadius: 1,
                      }}
                    />
                  </Box>
                </Paper>
              ) : (
                <Alert severity="info" sx={{ mb: 2.5, fontSize: 12, borderRadius: 1.5 }}>
                  Lớp chưa có giảng viên phụ trách.
                </Alert>
              )}

              {instructorsError && (
                <Alert
                  severity="error"
                  sx={{ mb: 1.5 }}
                  action={<Button color="inherit" size="small" onClick={() => {
                    setInstructorsError('')
                    setLoadingInstructors(true)
                    setInstructorReload((value) => value + 1)
                  }}>Thử lại</Button>}
                >
                  {instructorsError}
                </Alert>
              )}
              <Autocomplete
                fullWidth
                size="small"
                options={instructors}
                loading={loadingInstructors}
                loadingText="Đang tải giảng viên..."
                value={instructors.find((inst) => inst.code === instructorForm.instructorCode) || null}
                onChange={(_, selected) => {
                  handleSelectInstructor(selected)
                }}
                getOptionLabel={(inst) => inst.name}
                isOptionEqualToValue={(option, value) => option.code === value.code}
                filterOptions={(options, { inputValue }) => {
                  const q = inputValue.trim().toLowerCase()
                  if (!q) return options
                  return options.filter((inst) =>
                    [inst.name, inst.code, inst.email].some((v) => v && v.toLowerCase().includes(q))
                  )
                }}
                renderOption={(props, inst) => (
                  <li {...props} key={inst.code}>
                    <Typography sx={{ fontSize: 13 }}>
                      <b>{inst.name}</b>
                      <Box component="span" sx={{ color: '#6b7280', ml: 1 }}>{inst.code} · {inst.email}</Box>
                    </Typography>
                  </li>
                )}
                noOptionsText="Không tìm thấy giảng viên"
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label={assignedInstructor ? 'Đổi giảng viên' : 'Chọn giảng viên'}
                    placeholder="Gõ tên, mã hoặc email"
                    slotProps={{
                      ...params.slotProps,
                      inputLabel: { ...params.slotProps?.inputLabel, shrink: true },
                    }}
                  />
                )}
              />
            </Box>

            {/* Bottom Form Actions */}
            <Box sx={{ mt: 2, pt: 1.5, borderTop: '1px solid #f0f2f5' }}>
              <Button
                fullWidth
                variant="contained"
                onClick={handleAssignInstructor}
                disabled={assigning || !selectedClassId || !instructorForm.instructorCode}
                startIcon={assigning ? <CircularProgress size={16} color="inherit" /> : <AssignmentIndIcon />}
                sx={{
                  bgcolor: '#0058be',
                  py: 1.2,
                  borderRadius: 1.5,
                  textTransform: 'none',
                  fontWeight: 700,
                  fontSize: 13,
                  lineHeight: 1.4,
                  whiteSpace: 'normal',
                  boxShadow: 'none',
                  '&:hover': { bgcolor: '#0049a3' },
                }}
              >
                {assigning ? 'Đang phân công...' : instructorForm.fullName ? `Xác nhận phân công cho ${instructorForm.fullName}` : 'Chọn giảng viên để phân công'}
              </Button>
            </Box>
          </Paper>
        </Grid>
      </Grid>

      {/* Modal Tạo & Thêm Sinh Viên Mới Vào Lớp */}
      <Dialog
        open={openAddStudentDialog}
        onClose={handleCloseAddStudentDialog}
        maxWidth="xs"
        fullWidth
        slotProps={{
          paper: { sx: { borderRadius: 2 } },
          transition: { onEntered: () => newStudentNameInputRef.current?.focus() },
        }}
      >
        <DialogTitle sx={{ fontWeight: 800, fontSize: 16 }}>
          Tạo &amp; Thêm sinh viên mới
        </DialogTitle>
        <Box component="form" onSubmit={handleAddSingleStudent} noValidate>
          <DialogContent dividers>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 0.5 }}>
              {newStudentErrors.submit && (
                <Alert severity="error">
                  {newStudentErrors.submit}
                </Alert>
              )}

              <Box>
                <Typography variant="caption" sx={{ fontWeight: 700, color: '#6b7280', display: 'block', mb: 0.5 }}>
                  MÃ SINH VIÊN (MSSV) *
                </Typography>
                <TextField
                  fullWidth
                  size="small"
                  value={newStudentForm.studentCode}
                  onChange={(e) => {
                    const nextCode = e.target.value.toUpperCase()
                    const currentMatchedCode = String(
                      matchedStudentByCode?.studentCode ||
                        matchedStudentByCode?.StudentCode ||
                        matchedStudentByCode?.studentProfile?.studentCode ||
                        ''
                    )
                      .trim()
                      .toUpperCase()

                    if (matchedStudentByCode && nextCode.trim() !== currentMatchedCode) {
                      matchedStudentByCodeRef.current = null
                      setMatchedStudentByCode(null)
                      setNewStudentForm({
                        studentCode: nextCode,
                        fullName: studentDraftRef.current.fullName,
                        email: studentDraftRef.current.email,
                      })
                    } else {
                      setNewStudentForm((prev) => ({ ...prev, studentCode: nextCode }))
                    }
                    setNewStudentErrors((prev) => ({ ...prev, studentCode: '', submit: '' }))
                  }}
                  error={Boolean(newStudentErrors.studentCode)}
                  helperText={newStudentErrors.studentCode}
                  placeholder="Ví dụ: SE180123"
                  slotProps={{
                    input: {
                      endAdornment: checkingStudentCode ? (
                        <InputAdornment position="end">
                          <CircularProgress size={16} sx={{ color: '#0058be' }} />
                        </InputAdornment>
                      ) : null,
                    },
                  }}
                />
                {matchedStudentByCode && (
                  <Box
                    sx={{
                      mt: 0.75,
                      px: 1.25,
                      py: 0.75,
                      bgcolor: '#ecfdf5',
                      borderRadius: 1.5,
                      border: '1px solid #a7f3d0',
                    }}
                  >
                    <Typography variant="caption" sx={{ color: '#047857', fontWeight: 700, display: 'block' }}>
                      ✓ Đã tìm thấy tài khoản trên hệ thống
                    </Typography>
                  </Box>
                )}
              </Box>

              <Box>
                <Typography variant="caption" sx={{ fontWeight: 700, color: '#6b7280', display: 'block', mb: 0.5 }}>
                  HỌ VÀ TÊN SINH VIÊN *
                </Typography>
                <TextField
                  fullWidth
                  size="small"
                  autoFocus
                  inputRef={newStudentNameInputRef}
                  value={newStudentForm.fullName}
                  onChange={(e) => {
                    if (matchedStudentByCode) return
                    setNewStudentForm((prev) => ({ ...prev, fullName: e.target.value }))
                    setNewStudentErrors((prev) => ({ ...prev, fullName: '', submit: '' }))
                  }}
                  error={Boolean(newStudentErrors.fullName)}
                  helperText={newStudentErrors.fullName}
                  placeholder="Ví dụ: Nguyễn Văn An"
                  slotProps={{
                    input: {
                      readOnly: Boolean(matchedStudentByCode),
                    },
                  }}
                  sx={
                    matchedStudentByCode
                      ? { '& .MuiOutlinedInput-root': { bgcolor: '#f8fafc', color: '#475569' } }
                      : undefined
                  }
                />
              </Box>

              <Box>
                <Typography variant="caption" sx={{ fontWeight: 700, color: '#6b7280', display: 'block', mb: 0.5 }}>
                  EMAIL *
                </Typography>
                <TextField
                  fullWidth
                  size="small"
                  type="email"
                  value={newStudentForm.email}
                  onChange={(e) => {
                    if (matchedStudentByCode) return
                    setMatchedStudentByEmail(null)
                    setNewStudentForm((prev) => ({ ...prev, email: e.target.value }))
                    setNewStudentErrors((prev) => ({ ...prev, email: '', submit: '' }))
                  }}
                  error={Boolean(newStudentErrors.email)}
                  helperText={newStudentErrors.email}
                  placeholder="annv@fpt.edu.vn"
                  slotProps={{
                    input: {
                      readOnly: Boolean(matchedStudentByCode),
                      endAdornment: checkingStudentEmail ? (
                        <InputAdornment position="end">
                          <CircularProgress size={16} sx={{ color: '#0058be' }} />
                        </InputAdornment>
                      ) : null,
                    },
                  }}
                  sx={
                    matchedStudentByCode
                      ? { '& .MuiOutlinedInput-root': { bgcolor: '#f8fafc', color: '#475569' } }
                      : undefined
                  }
                />
                {matchedStudentByEmail && !matchedStudentByCode && (
                  <Box
                    sx={{
                      mt: 0.75,
                      px: 1.25,
                      py: 1,
                      bgcolor: '#eff6ff',
                      borderRadius: 1.5,
                      border: '1px solid #bfdbfe',
                    }}
                  >
                    <Typography variant="caption" sx={{ color: '#1e40af', display: 'block', lineHeight: 1.5 }}>
                      Email này thuộc về tài khoản{' '}
                      <strong>
                        {matchedStudentByEmail.fullName || matchedStudentByEmail.FullName || matchedStudentByEmail.username} (
                        {matchedStudentByEmail.studentCode ||
                          matchedStudentByEmail.StudentCode ||
                          matchedStudentByEmail.studentProfile?.studentCode ||
                          '—'}
                        )
                      </strong>
                      .{' '}
                      <Box
                        component="button"
                        type="button"
                        onClick={handleUseMatchedEmailAccount}
                        sx={{
                          border: 'none',
                          background: 'none',
                          p: 0,
                          color: '#0058be',
                          fontWeight: 700,
                          fontSize: 'inherit',
                          fontFamily: 'inherit',
                          textDecoration: 'underline',
                          cursor: 'pointer',
                          '&:hover': { color: '#004494' },
                        }}
                      >
                        Sử dụng tài khoản này
                      </Box>
                    </Typography>
                  </Box>
                )}
              </Box>
            </Box>
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button
              onClick={handleCloseAddStudentDialog}
              disabled={addingStudent}
              sx={{ textTransform: 'none', fontWeight: 700, color: '#6b7280' }}
            >
              Đóng
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={addingStudent || Boolean(matchedStudentByEmail && !matchedStudentByCode)}
              startIcon={addingStudent ? <CircularProgress size={16} color="inherit" /> : <CheckCircleIcon />}
              sx={{ bgcolor: '#0058be', textTransform: 'none', fontWeight: 700, '&:hover': { bgcolor: '#0049a3' } }}
            >
              {addingStudent
                ? matchedStudentByCode
                  ? 'Đang thêm...'
                  : 'Đang tạo & thêm...'
                : matchedStudentByCode
                  ? 'Thêm vào lớp'
                  : 'Tạo & Thêm vào lớp'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Modal Thêm Giảng Viên Mới */}
      <Dialog open={Boolean(replaceConfirm)} onClose={() => setReplaceConfirm(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800, fontSize: 16 }}>Xác nhận thay đổi giảng viên phụ trách</DialogTitle>
        <DialogContent dividers>
          <Typography sx={{ fontSize: 14, mb: 1.5 }}>{replaceConfirm?.message?.split(' Xác nhận')[0]}</Typography>
          <Typography sx={{ fontSize: 14 }}>
            Thay bằng <strong>{replaceConfirm?.payload?.fullName}</strong> ({replaceConfirm?.payload?.instructorCode})?
            Giảng viên cũ sẽ không còn phụ trách lớp này.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setReplaceConfirm(null)} sx={{ textTransform: 'none' }}>
            Hủy
          </Button>
          <Button
            variant="contained"
            color="warning"
            disabled={assigning}
            onClick={handleConfirmReplace}
            sx={{ textTransform: 'none', fontWeight: 700 }}
          >
            Thay đổi
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={openAssignDialog}
        onClose={() => setOpenAssignDialog(false)}
        maxWidth="xs"
        fullWidth
        slotProps={{ paper: { sx: { borderRadius: 2 } } }}
      >
        <DialogTitle sx={{ fontWeight: 800, fontSize: 16 }}>
          Phân công giảng viên mới
        </DialogTitle>
        <DialogContent dividers>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            {newInstructorErrors.submit && (
              <Alert severity="error" sx={{ mb: 1 }}>
                {newInstructorErrors.submit}
              </Alert>
            )}

            <Box sx={{ p: 1.5, bgcolor: '#f0f9ff', borderRadius: 1.5, border: '1px solid #bae6fd' }}>
              <Typography variant="caption" sx={{ color: '#0369a1', display: 'block', lineHeight: 1.5 }}>
                Giảng viên chưa có tài khoản sẽ nhận email gồm tên đăng nhập và mật khẩu. Đăng nhập lần đầu là tài khoản được kích hoạt.
              </Typography>
            </Box>

            <Box>
              <Typography variant="caption" sx={{ fontWeight: 700, color: '#6b7280', display: 'block', mb: 0.5 }}>
                MÃ GIẢNG VIÊN *
              </Typography>
              <TextField
                fullWidth
                size="small"
                value={newInstructorForm.instructorCode}
                onChange={(e) => setNewInstructorForm({ ...newInstructorForm, instructorCode: e.target.value })}
                error={Boolean(newInstructorErrors.instructorCode)}
                helperText={newInstructorErrors.instructorCode}
                placeholder="Ví dụ: LEC-004"
              />
            </Box>

            <Box>
              <Typography variant="caption" sx={{ fontWeight: 700, color: '#6b7280', display: 'block', mb: 0.5 }}>
                HỌ VÀ TÊN GIẢNG VIÊN *
              </Typography>
              <TextField
                fullWidth
                size="small"
                value={newInstructorForm.fullName}
                onChange={(e) => setNewInstructorForm({ ...newInstructorForm, fullName: e.target.value })}
                error={Boolean(newInstructorErrors.fullName)}
                helperText={newInstructorErrors.fullName}
                placeholder="Ví dụ: TS. Đặng Quang Huy"
              />
            </Box>

            <Box>
              <Typography variant="caption" sx={{ fontWeight: 700, color: '#6b7280', display: 'block', mb: 0.5 }}>
                EMAIL *
              </Typography>
              <TextField
                fullWidth
                size="small"
                type="email"
                value={newInstructorForm.email}
                onChange={(e) => setNewInstructorForm({ ...newInstructorForm, email: e.target.value })}
                error={Boolean(newInstructorErrors.email)}
                helperText={newInstructorErrors.email}
                placeholder="huydq@smartlab.edu.vn"
              />
            </Box>

            <Box>
              <Typography variant="caption" sx={{ fontWeight: 700, color: '#6b7280', display: 'block', mb: 0.5 }}>
                HỌC HÀM / HỌC VỊ
              </Typography>
              <TextField
                fullWidth
                size="small"
                value={newInstructorForm.academicTitle}
                onChange={(e) => setNewInstructorForm({ ...newInstructorForm, academicTitle: e.target.value })}
                placeholder="Ví dụ: Tiến sĩ, Thạc sĩ, Giảng viên chính"
              />
            </Box>
          </Box>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button
            onClick={() => setOpenAssignDialog(false)}
            sx={{ textTransform: 'none', fontWeight: 700, color: '#6b7280' }}
          >
            Đóng
          </Button>
          <Button
            variant="contained"
            onClick={handleCreateNewInstructor}
            disabled={creatingInstructor}
            startIcon={creatingInstructor ? <CircularProgress size={16} color="inherit" /> : <CheckCircleIcon />}
            sx={{ bgcolor: '#0058be', textTransform: 'none', fontWeight: 700, '&:hover': { bgcolor: '#0049a3' } }}
          >
            {creatingInstructor ? 'Đang lưu...' : 'Lưu lựa chọn'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Snackbar Notification */}
      <Dialog open={Boolean(dropTarget)} onClose={() => setDropTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800, fontSize: 16 }}>Cho {dropTarget?.fullName} thôi học?</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: 14, color: '#3d4556' }}>Sinh viên sẽ bị loại khỏi lớp.</Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 1.5 }}>
          <Button onClick={() => setDropTarget(null)} sx={{ textTransform: 'none' }}>Hủy</Button>
          <Button
            variant="contained"
            color="error"
            disabled={Boolean(rosterBusy)}
            onClick={() => dropStudent(dropTarget)}
            sx={{ textTransform: 'none', fontWeight: 700 }}
          >
            Thôi học
          </Button>
        </DialogActions>
      </Dialog>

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
