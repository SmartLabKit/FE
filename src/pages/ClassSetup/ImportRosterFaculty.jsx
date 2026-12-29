import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import * as XLSX from 'xlsx'
import {
  Alert,
  Autocomplete,
  Avatar,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  LinearProgress,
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
  TextField,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material'
import {
  CloudUpload as CloudUploadIcon,
  CheckCircle as CheckCircleIcon,
  Close as CloseIcon,
  Person as PersonIcon,
  PersonAdd as PersonAddIcon,
  AssignmentInd as AssignmentIndIcon,
  Search as SearchIcon,
  Download as DownloadIcon,
  ForwardToInbox as MailIcon,
  PersonOff as DropIcon,
  Undo as UndoIcon,
  UploadFile as UploadFileIcon,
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

function getInitials(name = '') {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'GV'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[parts.length - 2][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase()
}

function exportClassStudentsExcel(currentClass, studentList) {
  const rows = [
    ['STT', 'Mã SV', 'Họ và tên', 'Email', 'Trạng thái tài khoản', 'Tình trạng học'],
    ...studentList.map((s, idx) => [
      idx + 1,
      s.studentCode || s.StudentCode || s.code || '',
      s.fullName || s.FullName || s.name || '',
      s.email || s.Email || s.userEmail || '',
      s.isActive ? 'Đã kích hoạt' : s.activationPending ? 'Chưa kích hoạt' : 'Đã khóa',
      s.status === 'Dropped' ? 'Đã thôi học' : 'Đang học',
    ]),
  ]
  const wb = XLSX.utils.book_new()
  const ws = XLSX.utils.aoa_to_sheet(rows)
  ws['!cols'] = [{ wch: 6 }, { wch: 14 }, { wch: 28 }, { wch: 32 }, { wch: 20 }, { wch: 16 }]
  XLSX.utils.book_append_sheet(wb, ws, 'DanhSachSinhVien')
  const safeCode = (currentClass?.classCode || 'LopHoc').replace(/[^A-Za-z0-9_-]/g, '_')
  XLSX.writeFile(wb, `DanhSach_${safeCode}.xlsx`)
}

async function previewRosterFile(file, enrolledLookup) {
  try {
    const buffer = await file.arrayBuffer()
    const wb = XLSX.read(buffer, { type: 'array' })
    const sheet = wb.Sheets[wb.SheetNames[0]]
    if (!sheet) return null
    const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })
    if (aoa.length <= 1) return { validCount: 0, skippedRows: [] }

    const seenCodes = new Set()
    const seenEmails = new Set()
    let validCount = 0
    const skippedRows = []

    for (let i = 1; i < aoa.length; i += 1) {
      const row = aoa[i] || []
      const code = String(row[0] ?? '').trim()
      const name = String(row[1] ?? '').trim()
      const email = String(row[2] ?? '').trim().toLowerCase()
      if (!code && !name && !email) continue

      const rowNumber = i + 1
      let reason = ''
      if (!code) reason = 'Thiếu mã SV'
      else if (!email) reason = 'Thiếu email'
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) reason = 'Email không hợp lệ'
      else if (enrolledLookup?.codes?.has(code.toLowerCase()) || enrolledLookup?.emails?.has(email)) reason = 'Đã có trong lớp'
      else if (seenCodes.has(code.toLowerCase()) || seenEmails.has(email)) reason = 'Trùng trong tệp'

      if (reason) {
        skippedRows.push({ rowNumber, code, name, email, reason })
      } else {
        seenCodes.add(code.toLowerCase())
        seenEmails.add(email)
        validCount += 1
      }
    }
    return { validCount, skippedRows }
  } catch {
    return null
  }
}

export default function ImportRosterFaculty() {
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'
  const [searchParams] = useSearchParams()
  const requestedSemester = searchParams.get('semester') || ''
  const requestedClassId = searchParams.get('classId') || ''

  // State danh sách lớp học
  const [classes, setClasses] = useState([])
  const [selectedClassId, setSelectedClassId] = useState('')
  const [loadingClasses, setLoadingClasses] = useState(true)
  const [selectedSemester, setSelectedSemester] = useState(requestedSemester || 'ALL')
  const [selectedCourse, setSelectedCourse] = useState('ALL')
  const [classSearch, setClassSearch] = useState('')
  const [onlyMissingLecturer, setOnlyMissingLecturer] = useState(false)
  const [classListPage, setClassListPage] = useState(0)
  const CLASS_LIST_PAGE_SIZE = 6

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
  const [studentFilter, setStudentFilter] = useState('all')
  const [studentPage, setStudentPage] = useState(0)
  const [studentRowsPerPage, setStudentRowsPerPage] = useState(10)
  const [selectedStudentIds, setSelectedStudentIds] = useState([])
  const [, setShowStudents] = useState(true)
  const [importPanelOpen, setImportPanelOpen] = useState(false)
  const [openChangeLecturerDialog, setOpenChangeLecturerDialog] = useState(false)

  // State upload file Excel
  const [selectedFile, setSelectedFile] = useState(null)
  const [filePreview, setFilePreview] = useState(null)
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
  const semesterClasses = useMemo(() => {
    if (selectedSemester === 'ALL') {
      return groupedClassesBySemester.flatMap((g) => g.classes)
    }
    const found = groupedClassesBySemester.find((g) => g.semesterCode === selectedSemester)
    return found ? found.classes : []
  }, [selectedSemester, groupedClassesBySemester])

  const coursesList = useMemo(() => {
    const map = new Map()
    semesterClasses.forEach((cls) => {
      const code = cls.courseCode || cls.courseName || ''
      if (!code) return
      if (!map.has(code)) {
        map.set(code, {
          code,
          name: cls.courseName || code,
          count: 1,
        })
      } else {
        map.get(code).count += 1
      }
    })
    return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code))
  }, [semesterClasses])

  const courseFilteredClasses = useMemo(() => {
    if (selectedCourse === 'ALL') return semesterClasses
    return semesterClasses.filter((cls) => (cls.courseCode || cls.courseName || '') === selectedCourse)
  }, [semesterClasses, selectedCourse])

  const missingLecturerCount = useMemo(
    () => courseFilteredClasses.filter((cls) => !cls.instructorName && !cls.fullName).length,
    [courseFilteredClasses]
  )

  const filteredClasses = useMemo(() => {
    let list = courseFilteredClasses
    if (onlyMissingLecturer) {
      list = list.filter((cls) => !cls.instructorName && !cls.fullName)
    }
    const q = classSearch.trim().toLowerCase()
    if (q) {
      list = list.filter((cls) =>
        `${cls.classCode || ''} ${cls.courseName || ''} ${cls.courseCode || ''} ${cls.instructorName || ''}`
          .toLowerCase()
          .includes(q)
      )
    }
    return list
  }, [courseFilteredClasses, onlyMissingLecturer, classSearch])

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
  const selectClass = (newClassId) => {
    if (!newClassId || newClassId === selectedClassId) return
    setSelectedClassId(newClassId)
    setSelectedFile(null)
    setFilePreview(null)
    setImportResult(null)
    setImportError('')
    setStudentSearch('')
    setStudentFilter('all')
    setStudentPage(0)
    setSelectedStudentIds([])
    handleClearStudentCombo()
    setAssignedResult(null)
    fetchClassStudents(newClassId)
  }

  // Danh sách sinh viên sau khi lọc theo tab trạng thái và từ khóa tìm kiếm
  const filteredStudents = useMemo(() => {
    let list = students
    if (studentFilter === 'pending') {
      list = list.filter((s) => Boolean(s.activationPending))
    }
    if (!studentSearch.trim()) return list
    const query = studentSearch.trim().toLowerCase()
    return list.filter((s) => {
      const code = String(s.studentCode || s.StudentCode || s.code || s.studentId || '').toLowerCase()
      const name = String(s.fullName || s.FullName || s.name || s.studentName || '').toLowerCase()
      const email = String(s.email || s.Email || s.userEmail || '').toLowerCase()
      return code.includes(query) || name.includes(query) || email.includes(query)
    })
  }, [students, studentSearch, studentFilter])

  const safeStudentPage = Math.min(studentPage, Math.max(0, Math.ceil(filteredStudents.length / studentRowsPerPage) - 1))
  const pagedStudents = useMemo(
    () => filteredStudents.slice(safeStudentPage * studentRowsPerPage, safeStudentPage * studentRowsPerPage + studentRowsPerPage),
    [filteredStudents, safeStudentPage, studentRowsPerPage]
  )

  // Chọn file Excel
  const processSelectedFile = async (file) => {
    if (!file) return
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      setImportError('Chỉ hỗ trợ tệp .xlsx, .xls hoặc .csv')
      setSelectedFile(null)
      setFilePreview(null)
      return
    }
    if (file.size === 0) {
      setImportError('Tệp danh sách rỗng')
      setSelectedFile(null)
      setFilePreview(null)
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setImportError('Tệp danh sách tối đa 5 MB')
      setSelectedFile(null)
      setFilePreview(null)
      return
    }
    setSelectedFile(file)
    setImportResult(null)
    setImportError('')
    setImportPanelOpen(true)
    const preview = await previewRosterFile(file, enrolledStudentLookup)
    setFilePreview(preview)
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
      setSelectedFile(null)
      setFilePreview(null)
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
    setOpenChangeLecturerDialog(false)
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
    setOpenChangeLecturerDialog(false)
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

  const safeClassListPage = Math.min(
    classListPage,
    Math.max(0, Math.ceil(filteredClasses.length / CLASS_LIST_PAGE_SIZE) - 1)
  )
  const totalClassListPages = Math.max(1, Math.ceil(filteredClasses.length / CLASS_LIST_PAGE_SIZE))
  const pagedLeftClasses = useMemo(
    () =>
      filteredClasses.slice(
        safeClassListPage * CLASS_LIST_PAGE_SIZE,
        safeClassListPage * CLASS_LIST_PAGE_SIZE + CLASS_LIST_PAGE_SIZE
      ),
    [filteredClasses, safeClassListPage]
  )

  const activeStudentCount = students.filter((s) => s.status !== 'Dropped').length
  const maxStudents = Math.max(1, Number(currentClass?.maxStudents || 30))
  const remainingSeats = Math.max(0, maxStudents - activeStudentCount)
  const capacityPct = Math.min(100, Math.round((activeStudentCount / maxStudents) * 100))

  const allPagedSelected =
    pagedStudents.length > 0 &&
    pagedStudents.every((s) => selectedStudentIds.includes(s.studentProfileId || s.id || s.studentCode))

  const toggleSelectAllPaged = () => {
    const pageIds = pagedStudents.map((s) => s.studentProfileId || s.id || s.studentCode)
    if (allPagedSelected) {
      setSelectedStudentIds((prev) => prev.filter((id) => !pageIds.includes(id)))
    } else {
      setSelectedStudentIds((prev) => [...new Set([...prev, ...pageIds])])
    }
  }

  const toggleSelectStudent = (id) => {
    setSelectedStudentIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', lg: '296px minmax(0, 1fr)' },
        gap: 2.5,
        alignItems: 'start',
      }}
    >
      {/* Left Rail: Danh sách lớp học */}
      <Box sx={{ minWidth: 0 }}>
        {/* Hàng lọc kỳ + tìm mã lớp */}
        <Box sx={{ display: 'flex', gap: 1, mb: 1.25 }}>
          <Select
            size="small"
            value={selectedSemester}
            onChange={(e) => {
              setSelectedCourse('ALL')
              setClassListPage(0)
              handleSemesterChange(e)
            }}
            sx={{
              minWidth: 104,
              borderRadius: '10px',
              fontSize: 13,
              fontWeight: 600,
              bgcolor: 'background.paper',
              '& .MuiOutlinedInput-notchedOutline': { borderColor: 'divider' },
            }}
          >
            <MenuItem value="ALL" sx={{ fontSize: 13, fontWeight: 600 }}>
              Mọi kỳ
            </MenuItem>
            {semestersList.map((sem) => (
              <MenuItem key={sem.code} value={sem.code} sx={{ fontSize: 13 }}>
                {sem.code}
              </MenuItem>
            ))}
          </Select>

          <TextField
            size="small"
            fullWidth
            placeholder="Tìm mã lớp, tên môn"
            value={classSearch}
            onChange={(e) => {
              setClassSearch(e.target.value)
              setClassListPage(0)
            }}
            sx={{
              '& .MuiOutlinedInput-root': {
                borderRadius: '10px',
                fontSize: 13,
                bgcolor: 'background.paper',
              },
            }}
          />
        </Box>

        {/* Lọc theo Môn học + toggle Thiếu giảng viên */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
          <Select
            size="small"
            value={selectedCourse}
            onChange={(e) => {
              setSelectedCourse(e.target.value)
              setClassListPage(0)
            }}
            MenuProps={{
              anchorOrigin: { vertical: 'bottom', horizontal: 'left' },
              transformOrigin: { vertical: 'top', horizontal: 'left' },
              PaperProps: { sx: { mt: 0.5, maxWidth: 296 } },
            }}
            sx={{
              flex: 1,
              minWidth: 0,
              borderRadius: '10px',
              fontSize: 12.5,
              fontWeight: 600,
              bgcolor: 'background.paper',
              '& .MuiSelect-select': { py: 0.65 },
              '& .MuiOutlinedInput-notchedOutline': { borderColor: 'divider' },
            }}
          >
            <MenuItem value="ALL" sx={{ fontSize: 13, fontWeight: 600 }}>
              Tất cả môn
            </MenuItem>
            {coursesList.map((course) => (
              <MenuItem
                key={course.code}
                value={course.code}
                title={course.name}
                sx={{ fontSize: 13, whiteSpace: 'normal', lineHeight: 1.35 }}
              >
                {course.name}
              </MenuItem>
            ))}
          </Select>

          <Box
            component="button"
            type="button"
            onClick={() => {
              setOnlyMissingLecturer((prev) => !prev)
              setClassListPage(0)
            }}
            sx={{
              border: '1px solid',
              borderColor: isDark
                ? 'rgba(255,255,255,0.14)'
                : onlyMissingLecturer
                  ? '#F59E0B'
                  : 'divider',
              outline: 'none',
              cursor: 'pointer',
              height: 36,
              px: 1.5,
              borderRadius: '10px',
              fontFamily: 'inherit',
              fontSize: 12.5,
              fontWeight: 700,
              whiteSpace: 'nowrap',
              flexShrink: 0,
              display: 'inline-flex',
              alignItems: 'center',
              bgcolor: onlyMissingLecturer
                ? isDark
                  ? 'rgba(245, 158, 11, 0.16)'
                  : '#FEF3C7'
                : 'background.paper',
              color: onlyMissingLecturer
                ? isDark
                  ? '#FCD34D'
                  : '#B45309'
                : 'text.secondary',
              transition: 'all 140ms ease',
              '&:hover': {
                color: onlyMissingLecturer ? undefined : 'text.primary',
                ...(isDark
                  ? { bgcolor: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.14)' }
                  : { borderColor: onlyMissingLecturer ? '#D97706' : 'text.secondary' }),
              },
              '&:focus-visible': {
                boxShadow: '0 0 0 2px rgba(245, 158, 11, 0.35)',
              },
            }}
          >
            Thiếu GV ({missingLecturerCount})
          </Box>
        </Box>

        {/* Tiêu đề cột danh sách lớp */}
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            px: 1.75,
            pb: 0.75,
            mb: 0.5,
            borderBottom: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Typography sx={{ fontSize: 11, fontWeight: 700, color: 'text.secondary', letterSpacing: 0.4, textTransform: 'uppercase' }}>
            Danh sách lớp
          </Typography>
          <Typography sx={{ fontSize: 11, fontWeight: 700, color: 'text.secondary', letterSpacing: 0.4, textTransform: 'uppercase' }}>
            Sĩ số
          </Typography>
        </Box>

        {/* Danh sách các lớp */}
        {loadingClasses ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
            <CircularProgress size={24} />
          </Box>
        ) : filteredClasses.length === 0 ? (
          <Paper
            variant="outlined"
            sx={{ p: 3, textAlign: 'center', borderRadius: 2.5, bgcolor: 'background.paper' }}
          >
            <Typography variant="body2" color="text.secondary">
              Không tìm thấy lớp học phù hợp.
            </Typography>
          </Paper>
        ) : (
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              gap: 0.25,
              pb: 1.5,
            }}
          >
            {pagedLeftClasses.map((cls) => {
              const isSelected = cls.classId === selectedClassId
              const missingGv = !cls.instructorName && !cls.fullName
              const cur = Number(cls.currentStudents || 0)
              const max = Number(cls.maxStudents || 30)

              return (
                <Box
                  key={cls.classId}
                  onClick={() => selectClass(cls.classId)}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1.25,
                    px: 1.75,
                    py: 1.15,
                    minHeight: 48,
                    borderRadius: '12px',
                    cursor: 'pointer',
                    flexShrink: 0,
                    bgcolor: isSelected
                      ? isDark
                        ? '#334155'
                        : '#1F3A5F'
                      : 'transparent',
                    color: isSelected ? '#FFFFFF' : 'text.primary',
                    transition: 'background-color 140ms ease',
                    '&:hover': {
                      bgcolor: isSelected
                        ? isDark
                          ? '#334155'
                          : '#1F3A5F'
                        : isDark
                          ? 'rgba(148,163,184,0.08)'
                          : 'rgba(15,23,42,0.045)',
                    },
                  }}
                >
                  <Box sx={{ minWidth: 0, flex: 1, display: 'flex', alignItems: 'center', gap: 0.75 }} title={cls.courseName || cls.courseCode || ''}>
                    <Typography
                      sx={{
                        fontSize: 13.5,
                        fontWeight: 700,
                        color: isSelected ? '#FFFFFF' : 'text.primary',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        lineHeight: 1.35,
                      }}
                    >
                      {cls.classCode || cls.courseName || 'Chưa rõ lớp'}
                    </Typography>
                    {missingGv && (
                      <Box
                        component="span"
                        sx={{
                          display: 'inline-block',
                          flexShrink: 0,
                          px: 0.75,
                          py: 0.15,
                          borderRadius: '6px',
                          fontSize: 10.5,
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                          bgcolor: isSelected
                            ? 'rgba(254, 243, 199, 0.22)'
                            : isDark
                              ? 'rgba(245, 158, 11, 0.16)'
                              : '#FEF3C7',
                          color: isSelected
                            ? '#FDE68A'
                            : isDark
                              ? '#FCD34D'
                              : '#B45309',
                        }}
                      >
                        Thiếu GV
                      </Box>
                    )}
                  </Box>

                  <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                    <Typography
                      sx={{
                        fontSize: 12.5,
                        fontWeight: 700,
                        color: isSelected ? '#FFFFFF' : 'text.primary',
                        fontVariantNumeric: 'tabular-nums',
                        lineHeight: 1.35,
                      }}
                    >
                      {cur}/{max}
                    </Typography>
                  </Box>
                </Box>
              )
            })}
            {totalClassListPages > 1 && (
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  pt: 1.25,
                  mt: 0.75,
                  px: 0.5,
                  borderTop: '1px solid',
                  borderColor: 'divider',
                }}
              >
                <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                  Trang {safeClassListPage + 1} / {totalClassListPages}
                </Typography>
                <Box sx={{ display: 'flex', gap: 0.75 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={safeClassListPage === 0}
                    onClick={() => setClassListPage((p) => Math.max(0, p - 1))}
                    sx={{
                      minWidth: 34,
                      px: 1,
                      py: 0.35,
                      fontSize: 12,
                      fontWeight: 700,
                      borderRadius: '8px',
                      textTransform: 'none',
                      ...(isDark && {
                        color: '#FAFAFA',
                        bgcolor: 'transparent',
                        borderColor: 'rgba(255,255,255,0.14)',
                        '&:hover': { bgcolor: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.14)' },
                        '&.Mui-disabled': {
                          color: 'rgba(255,255,255,0.38)',
                          borderColor: 'rgba(255,255,255,0.08)',
                        },
                      }),
                    }}
                  >
                    Trước
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={safeClassListPage >= totalClassListPages - 1}
                    onClick={() => setClassListPage((p) => Math.min(totalClassListPages - 1, p + 1))}
                    sx={{
                      minWidth: 34,
                      px: 1,
                      py: 0.35,
                      fontSize: 12,
                      fontWeight: 700,
                      borderRadius: '8px',
                      textTransform: 'none',
                      ...(isDark && {
                        color: '#FAFAFA',
                        bgcolor: 'transparent',
                        borderColor: 'rgba(255,255,255,0.14)',
                        '&:hover': { bgcolor: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.14)' },
                        '&.Mui-disabled': {
                          color: 'rgba(255,255,255,0.38)',
                          borderColor: 'rgba(255,255,255,0.08)',
                        },
                      }),
                    }}
                  >
                    Sau
                  </Button>
                </Box>
              </Box>
            )}
          </Box>
        )}
      </Box>

      {/* Right Panel: Chi tiết lớp đang chọn */}
      <Paper
        elevation={0}
        sx={{
          p: { xs: 2, sm: 3 },
          borderRadius: '16px',
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: 'background.paper',
          minWidth: 0,
        }}
      >
        {!currentClass ? (
          <Box sx={{ py: 8, textAlign: 'center' }}>
            <Typography variant="body1" color="text.secondary">
              Chọn một lớp học ở danh sách bên trái để xem chi tiết sinh viên và giảng viên phụ trách.
            </Typography>
          </Box>
        ) : (
          <>
            {/* Header lớp + Thanh sĩ số */}
            <Box
              sx={{
                display: 'flex',
                alignItems: { xs: 'flex-start', sm: 'center' },
                justifyContent: 'space-between',
                flexDirection: { xs: 'column', sm: 'row' },
                gap: 2,
                mb: 2.25,
              }}
            >
              <Box sx={{ minWidth: 0, display: 'flex', alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
                <Typography
                  variant="h5"
                  sx={{
                    fontWeight: 800,
                    fontSize: { xs: 18, sm: 20 },
                    color: 'text.primary',
                    lineHeight: 1.25,
                    whiteSpace: 'nowrap',
                  }}
                >
                  Lớp {currentClass.classCode}
                </Typography>
                {currentClass.courseName && (
                  <Typography
                    sx={{
                      fontSize: { xs: 14, sm: 15 },
                      fontWeight: 500,
                      color: 'text.secondary',
                      lineHeight: 1.3,
                    }}
                  >
                    · {currentClass.courseName}
                  </Typography>
                )}
              </Box>

              <Box sx={{ width: { xs: '100%', sm: 210 }, flexShrink: 0 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 0.75 }}>
                  <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
                    <Box component="span" sx={{ fontSize: 16, fontWeight: 800, color: 'text.primary' }}>
                      {activeStudentCount}
                    </Box>
                    /{maxStudents} sinh viên
                  </Typography>
                  <Typography sx={{ fontSize: 12, color: remainingSeats === 0 ? 'success.main' : 'text.secondary', fontWeight: 600 }}>
                    {remainingSeats === 0 ? 'Đã đủ chỗ' : `Còn ${remainingSeats} chỗ`}
                  </Typography>
                </Box>
                <LinearProgress
                  variant="determinate"
                  value={capacityPct}
                  sx={{
                    height: 6,
                    borderRadius: 99,
                    bgcolor: isDark ? 'rgba(255, 255, 255, 0.10)' : '#E2E8F0',
                    '& .MuiLinearProgress-bar': {
                      borderRadius: 99,
                      bgcolor: capacityPct >= 100 ? '#16A34A' : isDark ? '#3B82F6' : '#0B4F96',
                    },
                  }}
                />
              </Box>
            </Box>

            {/* Thẻ Giảng viên phụ trách */}
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 2,
                flexWrap: 'wrap',
                px: 2,
                py: 1.5,
                mb: 2.75,
                borderRadius: '12px',
                bgcolor: isDark ? '#121215' : '#F8FAFC',
                border: '1px solid',
                borderColor: 'divider',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
                <Avatar
                  sx={{
                    width: 42,
                    height: 42,
                    bgcolor: assignedInstructor ? (isDark ? '#2563EB' : '#0B4F96') : isDark ? '#27272A' : '#CBD5E1',
                    color: '#FFFFFF',
                    fontWeight: 800,
                    fontSize: 14,
                    flexShrink: 0,
                  }}
                >
                  {assignedInstructor ? getInitials(assignedInstructor.fullName) : <PersonIcon />}
                </Avatar>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontSize: 11.5, color: 'text.secondary', lineHeight: 1.3 }}>
                    Giảng viên phụ trách
                  </Typography>
                  <Typography sx={{ fontSize: 14.5, fontWeight: 800, color: 'text.primary', lineHeight: 1.35 }}>
                    {assignedInstructor ? assignedInstructor.fullName : 'Chưa phân công giảng viên'}
                  </Typography>
                </Box>
              </Box>

              {canManageRoster && (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                  <Button
                    size="small"
                    variant="text"
                    startIcon={<PersonAddIcon sx={{ fontSize: 16 }} />}
                    onClick={handleOpenAddInstructorDialog}
                    sx={{
                      color: 'primary.main',
                      borderRadius: isDark ? '6px' : '10px',
                      px: 1.5,
                      py: 0.75,
                      fontWeight: 700,
                      fontSize: 13,
                      textTransform: 'none',
                      ...(isDark && {
                        color: '#60A5FA',
                        border: 'none',
                        '&:hover': { bgcolor: 'rgba(255,255,255,0.08)' },
                      }),
                    }}
                  >
                    Thêm giảng viên
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => {
                      if (assignedInstructor) {
                        const matched = instructors.find(
                          (i) => i.name?.toLowerCase() === assignedInstructor.fullName?.toLowerCase()
                        )
                        if (matched) handleSelectInstructor(matched)
                      } else {
                        handleSelectInstructor(null)
                      }
                      setOpenChangeLecturerDialog(true)
                    }}
                    sx={{
                      bgcolor: isDark ? 'transparent' : '#FFFFFF',
                      color: isDark ? '#FAFAFA' : 'text.primary',
                      borderColor: isDark ? 'rgba(255,255,255,0.16)' : 'divider',
                      borderRadius: isDark ? '8px' : '10px',
                      px: 2,
                      py: 0.75,
                      fontWeight: isDark ? 500 : 700,
                      fontSize: 13,
                      textTransform: 'none',
                      '&:hover': {
                        bgcolor: isDark ? 'rgba(255,255,255,0.06)' : '#F8FAFC',
                        borderColor: isDark ? 'rgba(255,255,255,0.28)' : 'text.secondary',
                      },
                    }}
                  >
                    {assignedInstructor ? 'Đổi giảng viên' : 'Phân công'}
                  </Button>
                </Box>
              )}
            </Box>

            {/* Thanh tiêu đề Sinh viên + Filter pills + Actions */}
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 1.5,
                mb: 1.75,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <Box
                  component="button"
                  type="button"
                  onClick={() => {
                    setStudentFilter('all')
                    setStudentPage(0)
                  }}
                  sx={{
                    border: 'none',
                    cursor: 'pointer',
                    px: 1.4,
                    py: 0.55,
                    borderRadius: '8px',
                    fontFamily: 'inherit',
                    fontSize: 12.5,
                    fontWeight: 700,
                    bgcolor:
                      studentFilter === 'all'
                        ? isDark
                          ? 'rgba(147,197,253,0.16)'
                          : '#E8EFF7'
                        : 'transparent',
                    color:
                      studentFilter === 'all'
                        ? isDark
                          ? '#93C5FD'
                          : '#1F3A5F'
                        : 'text.secondary',
                  }}
                >
                  Tất cả {students.length}
                </Box>

                <Box
                  component="button"
                  type="button"
                  onClick={() => {
                    setStudentFilter('pending')
                    setStudentPage(0)
                  }}
                  sx={{
                    border: 'none',
                    cursor: 'pointer',
                    px: 1.4,
                    py: 0.55,
                    borderRadius: '8px',
                    fontFamily: 'inherit',
                    fontSize: 12.5,
                    fontWeight: 700,
                    bgcolor:
                      studentFilter === 'pending'
                        ? isDark
                          ? 'rgba(147,197,253,0.16)'
                          : '#E8EFF7'
                        : 'transparent',
                    color:
                      studentFilter === 'pending'
                        ? isDark
                          ? '#93C5FD'
                          : '#1F3A5F'
                        : 'text.secondary',
                  }}
                >
                  Chưa kích hoạt {pendingCount}
                </Box>

                {pendingCount > 0 && canManageRoster && (
                  <Button
                    size="small"
                    variant="text"
                    onClick={() => setActivateOpen(true)}
                    sx={{
                      textTransform: 'none',
                      fontWeight: 700,
                      fontSize: 12.5,
                      color: 'primary.main',
                    }}
                  >
                    Kích hoạt {pendingCount} TK
                  </Button>
                )}
              </Box>

              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Button
                  size="small"
                  variant="text"
                  startIcon={<DownloadIcon fontSize="small" />}
                  disabled={students.length === 0}
                  onClick={() => exportClassStudentsExcel(currentClass, students)}
                  sx={{
                    textTransform: 'none',
                    fontWeight: 600,
                    fontSize: 13,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    height: 32,
                    px: '10px',
                    py: 0,
                    borderRadius: '6px',
                    border: 'none',
                    boxShadow: 'none',
                    bgcolor: 'transparent',
                    color: isDark ? '#60A5FA' : '#0B4F96',
                    transition: 'background-color 160ms ease',
                    '& .MuiButton-startIcon': { ml: 0, mr: '6px' },
                    '&:hover': {
                      border: 'none',
                      bgcolor: isDark ? 'rgba(255,255,255,0.08)' : '#EFF6FF',
                      boxShadow: 'none',
                    },
                    '&:focus-visible': {
                      border: 'none',
                      bgcolor: isDark ? 'rgba(255,255,255,0.08)' : '#EFF6FF',
                      boxShadow: 'none',
                    },
                  }}
                >
                  Xuất Excel
                </Button>

                {canManageRoster && (
                  <Button
                    size="small"
                    variant={importPanelOpen ? 'outlined' : 'contained'}
                    startIcon={!importPanelOpen ? <UploadFileIcon sx={{ fontSize: 16 }} /> : undefined}
                    onClick={() => setImportPanelOpen((prev) => !prev)}
                    sx={
                      importPanelOpen
                        ? {
                            textTransform: 'none',
                            fontWeight: 700,
                            fontSize: 13,
                            borderRadius: 2,
                            px: 2,
                            bgcolor: isDark ? 'transparent' : '#EDF2F7',
                            borderColor: isDark ? 'rgba(255,255,255,0.16)' : 'transparent',
                            color: isDark ? '#FAFAFA' : 'text.primary',
                            ...(isDark && {
                              fontWeight: 500,
                              borderRadius: '8px',
                            }),
                            '&:hover': {
                              bgcolor: isDark ? 'rgba(255,255,255,0.06)' : '#E2E8F0',
                              borderColor: isDark ? 'rgba(255,255,255,0.28)' : 'transparent',
                            },
                          }
                        : {
                            textTransform: 'none',
                            fontWeight: 700,
                            fontSize: 13,
                            borderRadius: 2,
                            px: 2,
                            bgcolor: isDark ? '#2563EB' : '#0B4F96',
                            color: '#FFFFFF',
                            ...(isDark
                              ? {
                                  fontWeight: 600,
                                  borderRadius: '8px',
                                  border: 'none',
                                  boxShadow: 'none',
                                  '&:hover': { bgcolor: '#1D4ED8', boxShadow: 'none' },
                                  '&:active': { bgcolor: '#1E40AF' },
                                  '&.Mui-disabled': {
                                    bgcolor: 'rgba(255,255,255,0.08)',
                                    color: 'rgba(255,255,255,0.38)',
                                  },
                                }
                              : { '&:hover': { bgcolor: '#083A70' } }),
                          }
                    }
                  >
                    {importPanelOpen ? 'Đóng' : 'Nhập danh sách'}
                  </Button>
                )}
              </Box>
            </Box>

            {/* Khu vực nhập Excel & thêm sinh viên (thu gọn / mở ra) */}
            <Collapse in={importPanelOpen} unmountOnExit>
              <Box
                sx={{
                  mb: 2,
                  p: 2,
                  borderRadius: '12px',
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: isDark ? '#121215' : '#F8FAFC',
                }}
              >
                {selectedFile ? (
                  <Box>
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 1.5,
                      }}
                    >
                      <Box>
                        <Typography sx={{ fontWeight: 800, fontSize: 14, color: 'text.primary' }}>
                          {selectedFile.name}
                        </Typography>
                        <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                          {filePreview
                            ? `${filePreview.validCount} sinh viên hợp lệ${filePreview.skippedRows.length > 0 ? `, ${filePreview.skippedRows.length} dòng sẽ bị bỏ qua` : ''}`
                            : `${(selectedFile.size / 1024).toFixed(1)} KB`}
                        </Typography>
                      </Box>

                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Button
                          size="small"
                          disabled={uploading}
                          onClick={() => {
                            setSelectedFile(null)
                            setFilePreview(null)
                            setImportError('')
                          }}
                          sx={{ textTransform: 'none', fontWeight: 700, color: 'text.secondary' }}
                        >
                          Bỏ tệp này
                        </Button>
                        <Button
                          size="small"
                          variant="contained"
                          disabled={uploading || (filePreview && filePreview.validCount === 0)}
                          onClick={handleUploadRoster}
                          startIcon={uploading ? <CircularProgress size={14} color="inherit" /> : undefined}
                          sx={{
                            textTransform: 'none',
                            fontWeight: 700,
                            borderRadius: 2,
                            px: 2,
                            bgcolor: '#1F3A5F',
                            '&:hover': { bgcolor: '#162B47' },
                          }}
                        >
                          {uploading
                            ? 'Đang ghi danh...'
                            : filePreview
                              ? `Ghi danh ${filePreview.validCount} sinh viên`
                              : 'Tải lên & Ghi danh'}
                        </Button>
                      </Box>
                    </Box>

                    {filePreview?.skippedRows?.length > 0 && (
                      <Box
                        sx={{
                          mt: 1.5,
                          borderRadius: 2,
                          border: '1px solid',
                          borderColor: 'divider',
                          bgcolor: 'background.paper',
                          maxHeight: 190,
                          overflowY: 'auto',
                        }}
                      >
                        {filePreview.skippedRows.map((row) => (
                          <Box
                            key={`${row.rowNumber}-${row.code}-${row.email}`}
                            sx={{
                              display: 'grid',
                              gridTemplateColumns: '76px minmax(0, 1fr) auto',
                              alignItems: 'center',
                              gap: 1.5,
                              px: 2,
                              py: 1,
                              borderBottom: '1px solid',
                              borderColor: 'divider',
                              '&:last-of-type': { borderBottom: 'none' },
                            }}
                          >
                            <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                              Dòng {row.rowNumber}
                            </Typography>
                            <Typography
                              sx={{
                                fontSize: 13,
                                fontWeight: 600,
                                color: 'text.primary',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {row.name || 'Chưa có tên'}
                              {row.code ? ` (${row.code})` : ''}
                            </Typography>
                            <Typography sx={{ fontSize: 12.5, fontWeight: 600, color: '#B45309', whiteSpace: 'nowrap' }}>
                              {row.reason}
                            </Typography>
                          </Box>
                        ))}
                      </Box>
                    )}
                  </Box>
                ) : (
                  <Box>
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
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 1.5,
                        p: 1.75,
                        border: '1.5px dashed',
                        borderColor: isDragging ? '#1F3A5F' : 'divider',
                        borderRadius: 2,
                        bgcolor: isDragging ? 'action.hover' : 'background.paper',
                        cursor: 'pointer',
                        transition: 'all 160ms ease',
                        '&:hover': { borderColor: '#1F3A5F' },
                      }}
                    >
                      <input type="file" accept=".xlsx, .xls, .csv" hidden onChange={handleFileChange} />
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                        <CloudUploadIcon sx={{ fontSize: 22, color: 'primary.main' }} />
                        <Box>
                          <Typography sx={{ fontSize: 13.5, fontWeight: 700, color: 'text.primary' }}>
                            Chọn tệp hoặc kéo thả danh sách Excel vào đây
                          </Typography>
                          <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                            Hỗ trợ .xlsx, .xls, .csv (tối đa 5MB)
                          </Typography>
                        </Box>
                      </Box>
                      <Button
                        size="small"
                        startIcon={<DownloadIcon sx={{ fontSize: 15 }} />}
                        onClick={(e) => {
                          e.preventDefault()
                          downloadRosterTemplate()
                        }}
                        sx={{ textTransform: 'none', fontWeight: 700, fontSize: 12.5 }}
                      >
                        Tải tệp mẫu
                      </Button>
                    </Box>

                    {/* Thêm nhanh 1 sinh viên */}
                    <Box ref={studentComboRef} sx={{ position: 'relative', mt: 1.5 }}>
                      <TextField
                        fullWidth
                        size="small"
                        placeholder="Hoặc gõ MSSV, họ tên, email để thêm nhanh 1 sinh viên..."
                        disabled={!selectedClassId || addingStudentFromCombo}
                        value={studentComboQuery}
                        onChange={(e) => setStudentComboQuery(e.target.value)}
                        onFocus={() => {
                          if (studentComboQuery.trim().length >= 2) setStudentComboOpen(true)
                        }}
                        onKeyDown={handleStudentComboKeyDown}
                        slotProps={{
                          input: {
                            startAdornment: (
                              <InputAdornment position="start">
                                <PersonAddIcon sx={{ fontSize: 17, color: 'text.secondary' }} />
                              </InputAdornment>
                            ),
                            endAdornment: (
                              <InputAdornment position="end">
                                {(searchingStudents || addingStudentFromCombo) && (
                                  <CircularProgress size={16} sx={{ mr: studentComboQuery ? 0.5 : 0 }} />
                                )}
                                {studentComboQuery && !addingStudentFromCombo && (
                                  <IconButton size="small" onClick={handleClearStudentCombo} edge="end" sx={{ p: 0.25 }}>
                                    <CloseIcon sx={{ fontSize: 16 }} />
                                  </IconButton>
                                )}
                              </InputAdornment>
                            ),
                          },
                        }}
                        sx={{
                          '& .MuiOutlinedInput-root': {
                            borderRadius: 2,
                            bgcolor: 'background.paper',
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
                            borderRadius: 2,
                            border: '1px solid',
                            borderColor: 'divider',
                            bgcolor: 'background.paper',
                            overflow: 'hidden',
                          }}
                        >
                          <Box sx={{ maxHeight: 240, overflowY: 'auto' }}>
                            {searchingStudents && studentSearchResults.length === 0 ? (
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 2, color: 'text.secondary' }}>
                                <CircularProgress size={16} />
                                <Typography sx={{ fontSize: 12.5 }}>Đang tìm kiếm sinh viên...</Typography>
                              </Box>
                            ) : studentComboError ? (
                              <Box sx={{ px: 2, py: 1.5 }}>
                                <Typography sx={{ fontSize: 12.5, color: 'error.main' }}>{studentComboError}</Typography>
                              </Box>
                            ) : sortedStudentSearchResults.length === 0 ? (
                              <Box sx={{ px: 2, py: 1.5 }}>
                                <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                                  Không tìm thấy sinh viên khớp &quot;{studentComboQuery.trim()}&quot;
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
                                      py: 1,
                                      cursor: enrolled ? 'default' : 'pointer',
                                      opacity: enrolled ? 0.6 : 1,
                                      bgcolor: isHighlighted ? 'action.hover' : 'transparent',
                                      borderBottom: '1px solid',
                                      borderColor: 'divider',
                                    }}
                                  >
                                    <Box sx={{ minWidth: 0, flex: 1 }}>
                                      <Typography sx={{ fontWeight: 700, fontSize: 13, color: 'text.primary' }}>
                                        {fullName}{' '}
                                        <Box component="span" sx={{ color: 'primary.main', fontWeight: 700 }}>
                                          ({code})
                                        </Box>
                                      </Typography>
                                      <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>{email}</Typography>
                                    </Box>
                                    {enrolled && <Chip size="small" label="Đã trong lớp" sx={{ height: 22, fontSize: 11 }} />}
                                  </Box>
                                )
                              })
                            )}
                          </Box>

                          {!hasExactStudentMatch && (
                            <Box
                              onMouseEnter={() => setHighlightedStudentIndex(sortedStudentSearchResults.length)}
                              onClick={() => handleOpenAddStudentDialog(studentComboQuery)}
                              sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 1,
                                px: 1.75,
                                py: 1.15,
                                borderTop: '1px solid',
                                borderColor: 'divider',
                                bgcolor: 'action.hover',
                                color: 'primary.main',
                                cursor: 'pointer',
                              }}
                            >
                              <PersonAddIcon sx={{ fontSize: 16 }} />
                              <Typography sx={{ fontSize: 13, fontWeight: 700 }}>
                                + Tạo tài khoản mới với mã &quot;{studentComboQuery.trim()}&quot;
                              </Typography>
                            </Box>
                          )}
                        </Paper>
                      )}
                    </Box>
                  </Box>
                )}

                {importError && (
                  <Alert severity="error" sx={{ mt: 1.5 }} onClose={() => setImportError('')}>
                    {importError}
                  </Alert>
                )}

                {importResult && (() => {
                  const failedRows = readImportResult(importResult).rows.filter((row) => row.outcome === 'Failed')
                  return (
                    <Box sx={{ mt: 1.5 }}>
                      <Alert severity={importSeverity(importResult)} onClose={() => setImportResult(null)}>
                        {importSummary(importResult)}
                      </Alert>
                      {failedRows.length > 0 && (
                        <TableContainer sx={{ mt: 1, border: '1px solid', borderColor: 'divider', borderRadius: 1.5, maxHeight: 220, bgcolor: 'background.paper' }}>
                          <Table size="small" stickyHeader>
                            <TableHead>
                              <TableRow>
                                {['Dòng', 'MSSV', 'Họ tên', 'Lỗi'].map((h) => (
                                  <TableCell key={h} sx={{ fontWeight: 700, fontSize: 12 }}>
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
                                  <TableCell sx={{ fontSize: 12, color: 'error.main' }}>{row.message}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </TableContainer>
                      )}
                    </Box>
                  )
                })()}
              </Box>
            </Collapse>

            {/* Ô tìm kiếm sinh viên trong lớp */}
            <TextField
              fullWidth
              size="small"
              placeholder="Tìm theo tên, mã SV hoặc email trong lớp"
              value={studentSearch}
              onChange={(e) => {
                setStudentSearch(e.target.value)
                setStudentPage(0)
              }}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                    </InputAdornment>
                  ),
                },
              }}
              sx={{
                mb: 1.75,
                '& .MuiOutlinedInput-root': {
                  borderRadius: 2,
                  fontSize: 13,
                  bgcolor: isDark ? '#121215' : '#F8FAFC',
                },
              }}
            />

            {selectedStudentIds.length > 0 && (
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  px: 1.5,
                  py: 0.75,
                  mb: 1.25,
                  borderRadius: 2,
                  bgcolor: isDark ? 'rgba(59, 130, 246, 0.12)' : 'rgba(11, 79, 150, 0.08)',
                }}
              >
                <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: 'text.primary' }}>
                  Đã chọn {selectedStudentIds.length} sinh viên
                </Typography>
                <Button size="small" onClick={() => setSelectedStudentIds([])} sx={{ textTransform: 'none', fontWeight: 700 }}>
                  Bỏ chọn
                </Button>
              </Box>
            )}

            {/* Bảng sinh viên */}
            {loadingStudents ? (
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', py: 5, gap: 1.5 }}>
                <CircularProgress size={22} />
                <Typography variant="body2" color="text.secondary">
                  Đang tải danh sách sinh viên...
                </Typography>
              </Box>
            ) : students.length === 0 ? (
              <Box sx={{ py: 5, textAlign: 'center', border: '1px dashed', borderColor: 'divider', borderRadius: 2.5 }}>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                  Lớp chưa có sinh viên nào được ghi danh.
                </Typography>
                {canManageRoster && !importPanelOpen && (
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => setImportPanelOpen(true)}
                    sx={{ textTransform: 'none', fontWeight: 700, borderRadius: 2 }}
                  >
                    Nhập danh sách sinh viên
                  </Button>
                )}
              </Box>
            ) : (
              <>
                <TableContainer>
                  <Table size="small" sx={{ '& th, & td': { py: 1.15 } }}>
                    <TableHead>
                      <TableRow sx={{ '& th': { bgcolor: 'transparent', fontWeight: 700, fontSize: 12, color: 'text.secondary', whiteSpace: 'nowrap' } }}>
                        <TableCell padding="checkbox" sx={{ width: 42 }}>
                          <Checkbox size="small" checked={allPagedSelected} onChange={toggleSelectAllPaged} />
                        </TableCell>
                        <TableCell sx={{ width: 52 }}>STT</TableCell>
                        <TableCell>Mã SV</TableCell>
                        <TableCell>Họ và tên</TableCell>
                        <TableCell>Email</TableCell>
                        <TableCell>Tài khoản</TableCell>
                        {canManageRoster && <TableCell align="right" sx={{ width: 72 }} />}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {pagedStudents.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={canManageRoster ? 7 : 6} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                            Không có sinh viên nào khớp bộ lọc hiện tại.
                          </TableCell>
                        </TableRow>
                      ) : (
                        pagedStudents.map((s, index) => {
                          const rowId = s.studentProfileId || s.id || s.studentCode || `${index}`
                          const code = s.studentCode || s.StudentCode || s.code || s.studentId || '—'
                          const name = s.fullName || s.FullName || s.name || s.studentName || '—'
                          const email = s.email || s.Email || s.userEmail || '—'
                          const checked = selectedStudentIds.includes(rowId)

                          return (
                            <TableRow key={rowId} hover selected={checked}>
                              <TableCell padding="checkbox">
                                <Checkbox size="small" checked={checked} onChange={() => toggleSelectStudent(rowId)} />
                              </TableCell>
                              <TableCell sx={{ fontSize: 13, color: 'text.secondary' }}>
                                {safeStudentPage * studentRowsPerPage + index + 1}
                              </TableCell>
                              <TableCell sx={{ fontWeight: 700, fontSize: 13, color: 'primary.main', whiteSpace: 'nowrap' }}>
                                {code}
                              </TableCell>
                              <TableCell sx={{ fontWeight: 700, fontSize: 13, color: 'text.primary' }}>
                                {name}
                              </TableCell>
                              <TableCell sx={{ fontSize: 13, color: 'text.secondary' }}>
                                {email}
                              </TableCell>
                              <TableCell>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, whiteSpace: 'nowrap' }}>
                                  <AccountStatusChip account={s} />
                                  {s.activationPending && (
                                    <Tooltip title="Gửi lại email tài khoản">
                                      <span>
                                        <IconButton
                                          size="small"
                                          disabled={resendingId === s.userId}
                                          onClick={() => handleResend(s.userId)}
                                          sx={{
                                            p: 0.25,
                                            color: isDark ? '#A1A1AA' : 'text.secondary',
                                            ...(isDark && {
                                              bgcolor: 'transparent',
                                              '&:hover': { color: '#FAFAFA', bgcolor: 'rgba(255,255,255,0.08)' },
                                            }),
                                          }}
                                        >
                                          <MailIcon sx={{ fontSize: 17 }} />
                                        </IconButton>
                                      </span>
                                    </Tooltip>
                                  )}
                                </Box>
                              </TableCell>
                              {canManageRoster && (
                                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                                  {s.status === 'Dropped' ? (
                                    <Tooltip title="Cho học lại">
                                      <span>
                                        <IconButton
                                          size="small"
                                          disabled={rosterBusy === s.studentProfileId}
                                          onClick={() => undoDrop(s)}
                                          sx={{
                                            color: isDark ? '#A1A1AA' : 'text.secondary',
                                            ...(isDark && {
                                              bgcolor: 'transparent',
                                              '&:hover': { color: '#FAFAFA', bgcolor: 'rgba(255,255,255,0.08)' },
                                            }),
                                          }}
                                        >
                                          <UndoIcon sx={{ fontSize: 18 }} />
                                        </IconButton>
                                      </span>
                                    </Tooltip>
                                  ) : (
                                    <Tooltip title="Cho thôi học">
                                      <span>
                                        <IconButton
                                          size="small"
                                          disabled={rosterBusy === s.studentProfileId}
                                          onClick={() => setDropTarget(s)}
                                          sx={{
                                            color: isDark ? '#A1A1AA' : 'text.secondary',
                                            ...(isDark
                                              ? {
                                                  bgcolor: 'transparent',
                                                  '&:hover': { color: '#F87171', bgcolor: 'rgba(248,113,113,0.12)' },
                                                }
                                              : { '&:hover': { color: 'error.main' } }),
                                          }}
                                        >
                                          <DropIcon sx={{ fontSize: 18 }} />
                                        </IconButton>
                                      </span>
                                    </Tooltip>
                                  )}
                                </TableCell>
                              )}
                            </TableRow>
                          )
                        })
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>

                {filteredStudents.length > 0 && (
                  <TablePagination
                    component="div"
                    count={filteredStudents.length}
                    page={safeStudentPage}
                    onPageChange={(_, nextPage) => setStudentPage(nextPage)}
                    rowsPerPage={studentRowsPerPage}
                    onRowsPerPageChange={(e) => {
                      setStudentRowsPerPage(parseInt(e.target.value, 10))
                      setStudentPage(0)
                    }}
                    rowsPerPageOptions={[10, 20, 50]}
                    labelRowsPerPage="Số dòng / trang:"
                    sx={{ borderTop: '1px solid', borderColor: 'divider' }}
                  />
                )}
              </>
            )}
          </>
        )}
      </Paper>

      {/* Dialog Đổi / Phân công giảng viên */}
      <Dialog
        open={openChangeLecturerDialog}
        onClose={() => !assigning && setOpenChangeLecturerDialog(false)}
        maxWidth="xs"
        fullWidth
        slotProps={{ paper: { sx: { borderRadius: 2.5 } } }}
      >
        <DialogTitle sx={{ fontWeight: 800, fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span>{assignedInstructor ? 'Đổi giảng viên phụ trách' : 'Phân công giảng viên'}</span>
          <Button
            size="small"
            startIcon={<PersonAddIcon sx={{ fontSize: 15 }} />}
            onClick={() => {
              setOpenChangeLecturerDialog(false)
              handleOpenAddInstructorDialog()
            }}
            sx={{ textTransform: 'none', fontWeight: 700, fontSize: 12 }}
          >
            Tạo mới
          </Button>
        </DialogTitle>
        <DialogContent dividers>
          {instructorsError && (
            <Alert
              severity="error"
              sx={{ mb: 1.5 }}
              action={
                <Button
                  color="inherit"
                  size="small"
                  onClick={() => {
                    setInstructorsError('')
                    setLoadingInstructors(true)
                    setInstructorReload((v) => v + 1)
                  }}
                >
                  Thử lại
                </Button>
              }
            >
              {instructorsError}
            </Alert>
          )}
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            Chọn giảng viên phụ trách cho lớp <strong>{currentClass?.classCode}</strong>:
          </Typography>
          <Autocomplete
            fullWidth
            size="small"
            options={instructors}
            loading={loadingInstructors}
            loadingText="Đang tải giảng viên..."
            value={instructors.find((inst) => inst.code === instructorForm.instructorCode) || null}
            onChange={(_, selected) => handleSelectInstructor(selected)}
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
                  <Box component="span" sx={{ color: 'text.secondary', ml: 1 }}>
                    {inst.code} · {inst.email}
                  </Box>
                </Typography>
              </li>
            )}
            noOptionsText="Không tìm thấy giảng viên"
            renderInput={(params) => (
              <TextField
                {...params}
                label="Giảng viên"
                placeholder="Gõ tên, mã hoặc email"
                slotProps={{
                  ...params.slotProps,
                  inputLabel: { ...params.slotProps?.inputLabel, shrink: true },
                }}
              />
            )}
          />
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setOpenChangeLecturerDialog(false)} disabled={assigning} sx={{ textTransform: 'none' }}>
            Hủy
          </Button>
          <Button
            variant="contained"
            onClick={handleAssignInstructor}
            disabled={assigning || !selectedClassId || !instructorForm.instructorCode}
            startIcon={assigning ? <CircularProgress size={16} color="inherit" /> : <AssignmentIndIcon />}
            sx={{ textTransform: 'none', fontWeight: 700, bgcolor: '#1F3A5F', '&:hover': { bgcolor: '#162B47' } }}
          >
            {assigning ? 'Đang lưu...' : 'Xác nhận'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Dialog kích hoạt tài khoản chờ */}
      <Dialog open={activateOpen} onClose={() => !activating && setActivateOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800, fontSize: 16 }}>Kích hoạt {pendingCount} tài khoản chờ</DialogTitle>
        <DialogContent dividers>
          <Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 2 }}>
            Các sinh viên đang chờ kích hoạt của lớp sẽ dùng chung mật khẩu tạm này. Lần đầu đăng nhập phải đổi mật khẩu.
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
          <Button onClick={() => setActivateOpen(false)} disabled={activating} sx={{ textTransform: 'none' }}>
            Hủy
          </Button>
          <Button
            variant="contained"
            onClick={handleActivateClass}
            disabled={activating || !activatePassword || Boolean(activatePasswordError)}
            sx={{ textTransform: 'none', fontWeight: 700, bgcolor: '#1F3A5F', '&:hover': { bgcolor: '#162B47' } }}
          >
            {activating ? 'Đang kích hoạt...' : 'Kích hoạt'}
          </Button>
        </DialogActions>
      </Dialog>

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
                          <CircularProgress size={16} sx={{ color: '#1F3A5F' }} />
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
                          <CircularProgress size={16} sx={{ color: '#1F3A5F' }} />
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
                          color: '#1F3A5F',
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
              sx={{ bgcolor: '#1F3A5F', textTransform: 'none', fontWeight: 700, '&:hover': { bgcolor: '#162B47' } }}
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
            sx={{ bgcolor: '#1F3A5F', textTransform: 'none', fontWeight: 700, '&:hover': { bgcolor: '#162B47' } }}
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
