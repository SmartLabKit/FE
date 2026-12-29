import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import DotStatus from '../../components/common/DotStatus'
import OriginDialog from '../../components/common/OriginDialog'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Avatar,
  Box,
  Button,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputAdornment,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
  useTheme,
} from '@mui/material'
import {
  ChevronRight as ChevronRightIcon,
  ExpandMore as ExpandMoreIcon,
  Groups as GroupsIcon,
  Search as SearchIcon,
  Star as LeaderIcon,
  SwapHoriz as TransferIcon,
} from '@mui/icons-material'
import { academicService } from '../../services/academicService'
import { teamService } from '../../services/teamService'
import { useAuth } from '../../context/AuthContext'
import TeamFormationTab from './TeamFormationTab'

function asArray(value) {
  if (Array.isArray(value)) return value
  if (Array.isArray(value?.items)) return value.items
  if (Array.isArray(value?.data)) return value.data
  return []
}

function studentName(student) {
  return student?.fullName || student?.studentName || student?.name || 'Chưa có tên'
}

function teamIdOf(student) {
  return student?.teamId || student?.team?.teamId || ''
}

function teamNameOf(student) {
  return student?.teamName || student?.team?.teamName || 'Chưa có nhóm'
}

function getErrorDetails(error) {
  let source = error
  while (source && !source.response && source.cause) source = source.cause

  const response = source?.response
  const data = response?.data
  const rawErrors = data?.errors
  const fieldErrors = rawErrors && typeof rawErrors === 'object'
    ? Object.entries(rawErrors).flatMap(([field, messages]) =>
      (Array.isArray(messages) ? messages : [messages])
        .filter(Boolean)
        .map((message) => `${field}: ${message}`)
    )
    : []

  return {
    status: response?.status,
    message: data?.message || error?.message || 'Đã xảy ra lỗi. Vui lòng thử lại.',
    fieldErrors,
  }
}

function isAccepted(student) {
  return String(student?.status || student?.memberStatus || student?.invitationStatus || '').toLowerCase() === 'accepted'
}

function isInTeam(student) {
  const status = String(student?.status || student?.memberStatus || student?.invitationStatus || '').toLowerCase()
  return Boolean(teamIdOf(student)) && !['pending', 'invited', 'rejected'].includes(status)
}

function hasRegisteredProject(team) {
  return Boolean(
    team?.hasProject ||
    team?.projectId ||
    team?.project?.projectId ||
    team?.project?.status ||
    team?.projectStatus,
  )
}

function statusLabel(status) {
  const labels = {
    Accepted: 'Đang tham gia',
    Pending: 'Chờ phản hồi',
    Invited: 'Đã mời',
    Rejected: 'Đã từ chối',
    Studying: 'Đang học',
    Active: 'Đang hoạt động',
    Dropped: 'Đã thôi học',
  }
  return labels[status] || status || '—'
}

export default function LecturerClassManagement() {
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'
  const classSectionTitleSx = { fontWeight: 800, fontSize: 14, color: 'text.primary' }
  const { hasRole } = useAuth()
  const isLecturer = hasRole('Lecturer')
  const [semesters, setSemesters] = useState([])
  const [semesterId, setSemesterId] = useState('')
  const [classes, setClasses] = useState([])
  const [classSearch, setClassSearch] = useState('')
  const [selectedClassId, setSelectedClassId] = useState('')
  const [teamFilter, setTeamFilter] = useState('')
  const [students, setStudents] = useState([])
  const [selectedTeam, setSelectedTeam] = useState(null)
  const [selectedLeaderId, setSelectedLeaderId] = useState('')
  const [studentSearch, setStudentSearch] = useState('')
  const [expandedTeamIds, setExpandedTeamIds] = useState(() => new Set())
  const toggleTeamExpanded = (teamId) => {
    setExpandedTeamIds((current) => {
      const next = new Set(current)
      if (next.has(teamId)) next.delete(teamId)
      else next.add(teamId)
      return next
    })
  }
  const [classSubTab, setClassSubTab] = useState(0)
  const [loadingClasses, setLoadingClasses] = useState(true)
  const [loadingStudents, setLoadingStudents] = useState(false)
  const [loadingTeam, setLoadingTeam] = useState(false)
  const [transferring, setTransferring] = useState(false)
  const [pageError, setPageError] = useState('')
  const [semesterError, setSemesterError] = useState('')
  const [studentError, setStudentError] = useState('')
  const [teamError, setTeamError] = useState('')
  const [transferError, setTransferError] = useState(null)
  const classRequestSequence = useRef(0)
  const studentRequestSequence = useRef(0)
  const semestersRef = useRef([])

  useEffect(() => {
    semestersRef.current = semesters
  }, [semesters])

  const selectedClass = classes.find((item) => item.classId === selectedClassId)

  const loadStudents = useCallback(async (classId, silent = false) => {
    const requestSequence = ++studentRequestSequence.current
    if (!classId) {
      setStudents([])
      setLoadingStudents(false)
      return []
    }
    if (!silent) setLoadingStudents(true)
    setStudentError('')
    try {
      const result = await academicService.getClassStudents(classId)
      const list = asArray(result)
      if (requestSequence === studentRequestSequence.current) setStudents(list)
      return list
    } catch (error) {
      const details = getErrorDetails(error)
      if (requestSequence === studentRequestSequence.current) {
        setStudentError(details.status === 403
          ? 'Bạn không phụ trách lớp này hoặc không có quyền xem danh sách lớp.'
          : details.message)
        setStudents([])
      }
      return []
    } finally {
      if (requestSequence === studentRequestSequence.current) setLoadingStudents(false)
    }
  }, [])

  // Sinh viên kích hoạt, vào nhóm, thôi học... thì danh sách tự cập nhật
  const reloadStudentsQuietly = useCallback(() => {
    if (selectedClassId) loadStudents(selectedClassId, true)
  }, [loadStudents, selectedClassId])
  useEntityChanged(reloadStudentsQuietly)

  const loadClasses = useCallback(async (nextSemesterId = '', preferredClassId = '') => {
    const requestSequence = ++classRequestSequence.current
    setLoadingClasses(true)
    setPageError('')
    try {
      const result = await academicService.getMyClasses(nextSemesterId || undefined)
      let list = asArray(result)
      if (requestSequence !== classRequestSequence.current) return

      // Nếu có chọn học kỳ cụ thể, đảm bảo chỉ giữ lớp thuộc học kỳ đó
      if (nextSemesterId && list.length > 0) {
        const targetSem = semestersRef.current.find((s) => s.semesterId === nextSemesterId)
        const filteredList = list.filter((item) =>
          item.semesterId === nextSemesterId ||
          (targetSem?.semesterCode && item.semesterCode === targetSem.semesterCode)
        )
        if (filteredList.length < list.length) {
          list = filteredList
        }
      }

      setClasses(list)
      const nextSelectedClass = list.find((item) => item.classId === preferredClassId) || list[0]
      setSelectedClassId(nextSelectedClass?.classId || '')
      if (nextSelectedClass?.classId) {
        await loadStudents(nextSelectedClass.classId)
      } else {
        setStudents([])
      }
    } catch (error) {
      if (requestSequence !== classRequestSequence.current) return
      const details = getErrorDetails(error)
      setPageError(details.status === 403
        ? 'Bạn không có quyền xem danh sách lớp này.'
        : details.message)
      setClasses([])
      setSelectedClassId('')
      setStudents([])
    } finally {
      if (requestSequence === classRequestSequence.current) setLoadingClasses(false)
    }
  }, [loadStudents])

  useEffect(() => {
    let active = true
    const initialize = async () => {
      setLoadingClasses(true)
      setPageError('')
      setSemesterError('')

      let semList = []
      try {
        const result = await academicService.getSemesters()
        if (!active) return
        semList = asArray(result)
        setSemesters(semList)
        semestersRef.current = semList
      } catch (error) {
        if (active) setSemesterError(getErrorDetails(error).message)
      }

      try {
        // Tải danh sách tất cả lớp học của giảng viên (không lọc kỳ)
        const allClassesResult = await academicService.getMyClasses()
        if (!active) return
        const myClassesList = asArray(allClassesResult)

        // Chỉ hiện các học kỳ mà giảng viên có lớp
        semList = semList.filter((s) =>
          myClassesList.some((c) => c.semesterId === s.semesterId || (s.semesterCode && c.semesterCode === s.semesterCode))
        )
        setSemesters(semList)
        semestersRef.current = semList

        // Ưu tiên chọn học kỳ đang diễn ra theo ngày hiện tại; nếu không có mới lấy kỳ isActive
        const nowMs = Date.now()
        const currentByDate = semList.find((s) => {
          const start = s.startDate ? new Date(s.startDate).getTime() : NaN
          const end = s.endDate ? new Date(s.endDate).getTime() : NaN
          return Number.isFinite(start) && Number.isFinite(end) && nowMs >= start && nowMs <= end
        })
        const activeSem = currentByDate || semList.find((s) => s.isActive)
        const hasClassesInActiveSem = activeSem && myClassesList.some(
          (c) => c.semesterId === activeSem.semesterId || (activeSem.semesterCode && c.semesterCode === activeSem.semesterCode)
        )

        let initialSemester = ''
        let initialClasses = myClassesList

        if (hasClassesInActiveSem) {
          initialSemester = activeSem.semesterId
          initialClasses = myClassesList.filter(
            (c) => c.semesterId === activeSem.semesterId || (activeSem.semesterCode && c.semesterCode === activeSem.semesterCode)
          )
        } else if (myClassesList.length > 0) {
          // Nếu kỳ active không có lớp, nhưng giảng viên có lớp ở kỳ khác:
          // Mặc định chọn "" (Tất cả học kỳ) để hiển thị đầy đủ lớp ngay từ đầu
          initialSemester = ''
          initialClasses = myClassesList
        } else {
          initialSemester = activeSem?.semesterId || ''
          initialClasses = []
        }

        setSemesterId(initialSemester)
        setClasses(initialClasses)
        const firstClass = initialClasses[0]
        setSelectedClassId(firstClass?.classId || '')
        if (firstClass?.classId) {
          await loadStudents(firstClass.classId)
        } else {
          setStudents([])
        }
      } catch (error) {
        if (!active) return
        const details = getErrorDetails(error)
        setPageError(details.status === 403
          ? 'Bạn không có quyền xem danh sách lớp này.'
          : details.message)
        setClasses([])
        setSelectedClassId('')
        setStudents([])
      } finally {
        if (active) {
          setLoadingClasses(false)
        }
      }
    }
    initialize()
    return () => {
      active = false
    }
  }, [loadStudents])

  const studentGroups = useMemo(() => {
    const groups = new Map()
    students.forEach((student) => {
      const id = teamIdOf(student)
      if (!id) return
      if (!groups.has(id)) {
        groups.set(id, {
          teamId: id,
          teamName: teamNameOf(student),
          students: [],
        })
      }
      groups.get(id).students.push(student)
    })
    return Array.from(groups.values()).sort((a, b) =>
      a.teamName.localeCompare(b.teamName, 'vi', { numeric: true }),
    )
  }, [students])

  const filteredStudents = useMemo(() => {
    const search = studentSearch.trim().toLowerCase()
    return students.filter((student) => {
      const matchesSearch = !search ||
        [studentName(student), student.studentCode, student.email, teamNameOf(student)]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(search))
      return matchesSearch
    })
  }, [students, studentSearch])

  const visibleTeamIds = useMemo(
    () => new Set(filteredStudents.filter(isInTeam).map(teamIdOf)),
    [filteredStudents],
  )
  const groupedFilteredStudents = filteredStudents.filter(isInTeam)
  const ungroupedFilteredStudents = filteredStudents.filter((student) => !isInTeam(student))
  const visibleTeams = studentGroups.filter((group) => visibleTeamIds.has(group.teamId))

  const openTeamDetail = async (teamId) => {
    setSelectedTeam(null)
    setSelectedLeaderId('')
    setTeamError('')
    setTransferError(null)
    setLoadingTeam(true)
    try {
      const team = await teamService.getTeamById(teamId)
      setSelectedTeam(team)
      const members = asArray(team?.members || team?.students)
      const leader = members.find((member) => member.isTeamLeader || member.isLeader) ||
        members.find((member) => String(member.studentProfileId) === String(team?.leaderId))
      const firstEligibleMember = members.find(
        (member) => isAccepted(member) && String(member.studentProfileId) !== String(leader?.studentProfileId),
      )
      setSelectedLeaderId(firstEligibleMember?.studentProfileId || '')
    } catch (error) {
      const details = getErrorDetails(error)
      setTeamError(details.status === 403
        ? 'Bạn không có quyền xem nhóm này.'
        : details.status === 404
          ? 'Không tìm thấy nhóm. Danh sách lớp sẽ được tải lại.'
          : details.message)
      if (details.status === 404) await loadStudents(selectedClassId)
    } finally {
      setLoadingTeam(false)
    }
  }

  const teamMembers = asArray(selectedTeam?.members || selectedTeam?.students).filter(
    (member) => String(member.status || member.memberStatus || '').toLowerCase() !== 'rejected',
  )
  const acceptedMembers = teamMembers.filter(isAccepted)
  const pendingMemberCount = teamMembers.length - acceptedMembers.length
  const projectRegistered = hasRegisteredProject(selectedTeam)
  const currentLeader = teamMembers.find((member) => member.isTeamLeader || member.isLeader) ||
    teamMembers.find((member) => String(member.studentProfileId) === String(selectedTeam?.leaderId))
  const eligibleLeaders = acceptedMembers.filter(
    (member) => String(member.studentProfileId) !== String(currentLeader?.studentProfileId),
  )

  const handleTransferLeader = async () => {
    if (!selectedTeam?.teamId || !selectedLeaderId || !isLecturer) return
    setTransferring(true)
    setTransferError(null)
    try {
      const updatedTeam = await teamService.transferLeader(selectedTeam.teamId, selectedLeaderId)
      setSelectedTeam(updatedTeam)
      setSelectedLeaderId('')
      await loadStudents(selectedClassId)
    } catch (error) {
      const details = getErrorDetails(error)
      setTransferError(details)
      if (details.status === 409) {
        try {
          setSelectedTeam(await teamService.getTeamById(selectedTeam.teamId))
        } catch (reloadError) {
          const reloadDetails = getErrorDetails(reloadError)
          setTeamError(reloadDetails.message)
        }
        await loadStudents(selectedClassId)
      } else if (details.status === 404) {
        await loadStudents(selectedClassId)
      }
    } finally {
      setTransferring(false)
    }
  }

  const handleSelectSemester = async (nextSemesterId) => {
    setSemesterId(nextSemesterId)
    setSelectedTeam(null)
    await loadClasses(nextSemesterId)
  }

  const handleSemesterChange = (event) => {
    handleSelectSemester(event.target.value)
  }

  const handleSelectClass = (classId) => {
    setSelectedClassId(classId)
    setTeamFilter('')
    loadStudents(classId)
  }

  const flatStudents = useMemo(() => {
    const list = filteredStudents.filter((student) => {
      if (!teamFilter) return true
      if (teamFilter === '__none__') return !isInTeam(student)
      return student.teamId === teamFilter
    })
    return [...list].sort((a, b) => {
      const ta = isInTeam(a) ? (a.teamName || '') : '\uffff'
      const tb = isInTeam(b) ? (b.teamName || '') : '\uffff'
      const byTeam = ta.localeCompare(tb, 'vi', { numeric: true })
      if (byTeam !== 0) return byTeam
      const la = (a.isTeamLeader || a.isLeader) ? 0 : 1
      const lb = (b.isTeamLeader || b.isLeader) ? 0 : 1
      if (la !== lb) return la - lb
      return studentName(a).localeCompare(studentName(b), 'vi')
    })
  }, [filteredStudents, teamFilter])

  if (!isLecturer) {
    return <Alert severity="warning">Chức năng này chỉ dành cho giảng viên.</Alert>
  }

  return (
    <Stack spacing={2} sx={{ width: '100%', maxWidth: 1440, minWidth: 0, mx: 'auto', alignItems: 'stretch' }}>
      {pageError && <Alert severity="error">{pageError}</Alert>}
      {semesterError && <Alert severity="warning">Không tải được danh sách học kỳ: {semesterError}. Danh sách lớp vẫn được tải không lọc.</Alert>}

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '290px minmax(0, 1fr)' },
          alignItems: 'stretch',
          minWidth: 0,
          p: 0,
          bgcolor: isDark ? '#18181B' : '#FFFFFF',
          border: `1px solid ${isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0'}`,
          borderRadius: '14px',
          overflow: 'hidden',
        }}
      >
        {/* Cột trái: Học kỳ + Danh sách lớp */}
        <Box
          sx={{
            minWidth: 0,
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-start',
            alignItems: 'stretch',
            alignSelf: 'stretch',
            borderRight: { xs: 'none', lg: `1px solid ${isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0'}` },
            borderBottom: { xs: `1px solid ${isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0'}`, lg: 'none' },
            bgcolor: isDark ? '#141417' : '#FFFFFF',
          }}
        >
          <Box
            sx={{
              p: 2.5,
              height: '100%',
              position: { lg: 'sticky' },
              top: { lg: 76 },
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'flex-start',
              alignItems: 'stretch',
              alignSelf: 'stretch',
              gap: 1.5,
            }}
          >
          <Box sx={{ flexShrink: 0 }}>
            <Typography
              component="label"
              variant="subtitle1"
              htmlFor="lecturer-semester-select"
              sx={[{ display: 'block', mb: 0.75 }, classSectionTitleSx]}
            >
              Học kỳ
            </Typography>
            <FormControl fullWidth size="small">
              <Select
                id="lecturer-semester-select"
                displayEmpty
                value={semesterId}
                sx={{
                  bgcolor: isDark ? '#18181B' : '#FFFFFF',
                  '& .MuiOutlinedInput-notchedOutline': {
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.16)' : '#CBD5E1',
                  },
                  '&:hover .MuiOutlinedInput-notchedOutline': {
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.28)' : '#94A3B8',
                  },
                }}
                onChange={(e) => {
                  setTeamFilter('')
                  setClassSearch('')
                  handleSemesterChange(e)
                }}
                MenuProps={{
                  disableScrollLock: true,
                  PaperProps: { sx: { maxHeight: 280 } },
                }}
              >
                <MenuItem value="">Tất cả học kỳ</MenuItem>
                {semesters.map((semester) => (
                  <MenuItem key={semester.semesterId} value={semester.semesterId}>
                    {semester.semesterCode} · {semester.term} {semester.year}{semester.isActive ? ' (Đang mở)' : ''}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          <Box sx={{ px: 0.25, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexShrink: 0 }}>
            <Typography variant="subtitle1" sx={classSectionTitleSx}>
              Lớp của tôi
            </Typography>
            <Box
              component="span"
              sx={{
                px: 1,
                py: 0.2,
                borderRadius: '999px',
                bgcolor: 'action.hover',
                color: 'text.secondary',
                fontSize: 11.5,
                fontWeight: 700,
              }}
            >
              {classes.length} lớp
            </Box>
          </Box>

          {classes.length > 5 && (
            <TextField
              size="small"
              placeholder="Tìm mã lớp, môn..."
              value={classSearch}
              onChange={(e) => setClassSearch(e.target.value)}
              sx={{
                flexShrink: 0,
                '& .MuiOutlinedInput-root': { borderRadius: 1.75, fontSize: 12.5, height: 34 },
              }}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
                    </InputAdornment>
                  ),
                },
              }}
            />
          )}

          {loadingClasses ? (
            <Box sx={{ display: 'flex', justifyContent: 'flex-start', py: 4 }}>
              <CircularProgress size={28} />
            </Box>
          ) : !classes.length ? (
            <Alert severity="info">Không có lớp được phân công trong học kỳ này.</Alert>
          ) : (() => {
            const q = classSearch.trim().toLowerCase()
            const filteredList = q
              ? classes.filter((c) => `${c.classCode || ''} ${c.courseName || ''} ${c.courseCode || ''}`.toLowerCase().includes(q))
              : classes
            return (
              <Stack spacing={0.75} sx={{ flex: 1, minHeight: 0, overflowY: 'auto', pr: 0.5 }}>
                {filteredList.length === 0 ? (
                  <Typography variant="caption" color="text.secondary" align="center" sx={{ py: 2 }}>
                    Không tìm thấy lớp phù hợp
                  </Typography>
                ) : filteredList.map((classItem) => {
                  const isSelected = selectedClassId === classItem.classId
                  const studentCount = classItem.currentStudents ?? classItem.studentCount ?? 0
                  return (
                    <Box
                      key={classItem.classId}
                      component="button"
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleSelectClass(classItem.classId)}
                      sx={{
                        px: 1.25,
                        py: 0.9,
                        cursor: 'pointer',
                        width: '100%',
                        minWidth: 0,
                        flexShrink: 0,
                        textAlign: 'left',
                        fontFamily: 'inherit',
                        color: 'inherit',
                        appearance: 'none',
                        border: '1px solid',
                        borderRadius: '8px',
                        borderColor: isSelected
                          ? (isDark ? 'rgba(96, 165, 250, 0.35)' : '#BFDBFE')
                          : 'transparent',
                        bgcolor: isSelected
                          ? (isDark ? 'rgba(96, 165, 250, 0.10)' : '#EFF6FF')
                          : 'transparent',
                        boxShadow: isSelected && !isDark ? '0 1px 2px rgba(15, 23, 42, 0.04)' : 'none',
                        transition: 'all 150ms ease',
                        '&:hover': {
                          borderColor: isSelected
                            ? (isDark ? 'rgba(96, 165, 250, 0.45)' : '#BFDBFE')
                            : 'divider',
                          bgcolor: isSelected
                            ? (isDark ? 'rgba(96, 165, 250, 0.14)' : '#EFF6FF')
                            : 'action.hover',
                        },
                      }}
                    >
                      <Stack direction="row" spacing={0.75} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                        <Typography sx={{ fontWeight: 800, fontSize: 13, color: isSelected ? 'primary.main' : 'text.primary', lineHeight: 1.3 }} noWrap>
                          {classItem.classCode}
                          {!semesterId && classItem.semesterCode ? ` · ${classItem.semesterCode}` : ''}
                        </Typography>
                        <Stack direction="row" spacing={0.25} alignItems="center" sx={{ flexShrink: 0 }}>
                          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, fontSize: 11.5 }}>
                            <Box component="span" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                              {studentCount}{classItem.maxStudents ? `/${classItem.maxStudents}` : ' SV'}
                            </Box>
                          </Typography>
                          <ChevronRightIcon sx={{ fontSize: 16 }} color={isSelected ? 'primary' : 'disabled'} />
                        </Stack>
                      </Stack>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        noWrap
                        title={classItem.courseName || classItem.courseCode || 'Môn học'}
                        sx={{ display: 'block', mt: 0.15, fontSize: 11.5 }}
                      >
                        {classItem.courseName || classItem.courseCode || 'Môn học'}
                      </Typography>
                    </Box>
                  )
                })}
              </Stack>
            )
          })()}
          </Box>
        </Box>

        {/* Cột phải: Thẻ lớp đang chọn + Lưới thẻ Nhóm 2 cột */}
        <Box sx={{ minWidth: 0, overflow: 'hidden', bgcolor: isDark ? '#18181B' : '#FFFFFF', p: 3 }}>
          {loadingClasses ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
              <CircularProgress />
            </Box>
          ) : !classes.length ? (
            <Box sx={{ p: 5, textAlign: 'center' }}>
              <Typography variant="subtitle1" fontWeight={700} color="text.secondary">
                Không có lớp học nào trong học kỳ này
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                Vui lòng chọn học kỳ khác hoặc bấm &quot;Tất cả học kỳ&quot; để xem các lớp bạn phụ trách.
              </Typography>
            </Box>
          ) : (
            <Box>
              {/* Header lớp + tìm kiếm */}
              <Box
                sx={{
                  px: 0,
                  pt: 0,
                  pb: 1.75,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: { xs: 'stretch', sm: 'center' },
                  flexDirection: { xs: 'column', sm: 'row' },
                  gap: 1.5,
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                    <Typography variant="h6" sx={{ fontWeight: 800, fontSize: 18, color: 'primary.main', lineHeight: 1.25 }}>
                      {selectedClass?.classCode || 'Lớp giảng dạy'}
                    </Typography>
                    {selectedClass?.semesterCode && (
                      <Box
                        component="span"
                        sx={{
                          px: 1,
                          py: 0.2,
                          borderRadius: 1.5,
                          bgcolor: 'action.hover',
                          color: 'text.secondary',
                          fontSize: 12,
                          fontWeight: 700,
                        }}
                      >
                        {selectedClass.semesterCode}
                      </Box>
                    )}
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.3 }}>
                    {selectedClass?.courseName || selectedClass?.courseCode || 'Môn học'}
                    {' · '}
                    <strong>{students.length}</strong> sinh viên
                    {visibleTeams.length > 0 ? ` · ${visibleTeams.length} nhóm` : ''}
                  </Typography>
                </Box>

                {classSubTab === 0 && (
                  <TextField
                    size="small"
                    placeholder="Tìm sinh viên hoặc nhóm..."
                    value={studentSearch}
                    onChange={(event) => setStudentSearch(event.target.value)}
                    sx={{ width: { xs: '100%', sm: 250 } }}
                    slotProps={{
                      input: {
                        startAdornment: (
                          <InputAdornment position="start">
                            <SearchIcon fontSize="small" sx={{ color: 'text.secondary' }} />
                          </InputAdornment>
                        ),
                      },
                    }}
                  />
                )}
              </Box>

              {/* Tabs */}
              <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
                <Tabs
                  value={classSubTab}
                  onChange={(e, val) => setClassSubTab(val)}
                  sx={{
                    minHeight: 40,
                    '& .MuiTab-root': {
                      fontWeight: 700,
                      fontSize: 13.5,
                      textTransform: 'none',
                      minHeight: 40,
                      py: 1,
                    },
                  }}
                >
                  <Tab label={`Danh sách nhóm (${visibleTeams.length})`} />
                  <Tab label="Chia nhóm" />
                </Tabs>
              </Box>

              <Box sx={{ mt: 2.5 }}>
                {classSubTab === 1 ? (
                  <TeamFormationTab classId={selectedClassId} />
                ) : (
                  <Stack spacing={2.5}>
                    {studentError && <Alert severity="error">{studentError}</Alert>}
                    {loadingStudents ? (
                      <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
                    ) : (
                      <>
                        {visibleTeams.length > 0 && (
                          <Box
                            sx={{
                              display: 'grid',
                              gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' },
                              gap: 1.75,
                            }}
                          >
                            {visibleTeams.map((group) => {
                              const members = group.students.filter(isInTeam)
                              const leader = members.find((m) => m.isTeamLeader || m.isLeader)
                              const palette = ['#2563eb', '#16a34a', '#d97706', '#7c3aed', '#0891b2']
                              return (
                                <Paper
                                  key={group.teamId}
                                  variant="outlined"
                                  onClick={() => openTeamDetail(group.teamId)}
                                  sx={{
                                    p: 2,
                                    borderRadius: 2,
                                    borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 1.25,
                                    transition: 'border-color 150ms ease, box-shadow 150ms ease, transform 150ms ease',
                                    '&:hover': {
                                      borderColor: 'primary.main',
                                      boxShadow: '0 6px 18px rgba(15, 23, 42, 0.06)',
                                      transform: 'translateY(-1px)',
                                    },
                                  }}
                                >
                                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                                      <Box
                                        sx={{
                                          width: 30,
                                          height: 30,
                                          borderRadius: 1.5,
                                          bgcolor: 'primary.light',
                                          color: 'primary.main',
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          flexShrink: 0,
                                        }}
                                      >
                                        <GroupsIcon sx={{ fontSize: 17 }} />
                                      </Box>
                                      <Typography sx={{ fontWeight: 750, fontSize: 14.5, color: 'text.primary' }} noWrap>
                                        {group.teamName}
                                      </Typography>
                                    </Box>
                                    <Box
                                      component="span"
                                      sx={{
                                        px: 1,
                                        py: 0.25,
                                        borderRadius: '999px',
                                        bgcolor: 'action.hover',
                                        color: 'text.secondary',
                                        fontSize: 11.5,
                                        fontWeight: 700,
                                        whiteSpace: 'nowrap',
                                      }}
                                    >
                                      {members.length} thành viên
                                    </Box>
                                  </Box>

                                  {leader && (
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6 }}>
                                      <LeaderIcon sx={{ fontSize: 15, color: '#d99b26', flexShrink: 0 }} />
                                      <Typography variant="body2" sx={{ fontSize: 13, fontWeight: 600, color: 'text.primary' }} noWrap>
                                        {studentName(leader)}
                                      </Typography>
                                      {leader.studentCode && (
                                        <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                                          · {leader.studentCode}
                                        </Typography>
                                      )}
                                    </Box>
                                  )}

                                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', pt: 1, borderTop: '1px dashed', borderColor: 'divider', mt: 'auto' }}>
                                    <Stack direction="row" spacing={-0.75} alignItems="center">
                                      {members.slice(0, 5).map((member, idx) => {
                                        const name = studentName(member)
                                        const initial = name.trim().split(/\s+/).slice(-1)[0]?.[0]?.toUpperCase() || '?'
                                        return (
                                          <Avatar
                                            key={member.studentProfileId || member.studentCode || idx}
                                            title={`${name}${member.studentCode ? ` (${member.studentCode})` : ''}`}
                                            sx={{
                                              width: 26,
                                              height: 26,
                                              fontSize: 11,
                                              fontWeight: 700,
                                              bgcolor: palette[idx % palette.length],
                                              color: '#FFFFFF',
                                              boxShadow: `0 0 0 2px ${theme.palette.background.paper}`,
                                              position: 'relative',
                                              zIndex: 5 - idx,
                                            }}
                                          >
                                            {initial}
                                          </Avatar>
                                        )
                                      })}
                                      {members.length > 5 && (
                                        <Typography variant="caption" color="text.secondary" sx={{ pl: 1.5, fontWeight: 600 }}>
                                          +{members.length - 5}
                                        </Typography>
                                      )}
                                    </Stack>
                                    <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: 'primary.main' }}>
                                      Chi tiết →
                                    </Typography>
                                  </Box>
                                </Paper>
                              )
                            })}
                          </Box>
                        )}

                        {ungroupedFilteredStudents.length > 0 && (
                          <Box>
                            <Typography sx={{ fontWeight: 700, fontSize: 13.5, color: 'text.secondary', mb: 1 }}>
                              Chưa vào nhóm ({ungroupedFilteredStudents.length})
                            </Typography>
                            <TableContainer sx={{ maxHeight: 'none', overflowY: 'visible' }}>
                              <Table
                                size="small"
                                sx={{
                                  '& .MuiTableCell-root': {
                                    borderBottom: '1px solid',
                                    borderColor: 'divider',
                                  },
                                  '& .MuiTableCell-head': {
                                    bgcolor: 'transparent',
                                    fontWeight: 700,
                                    color: 'text.secondary',
                                  },
                                }}
                              >
                                <TableHead>
                                  <TableRow>
                                    <TableCell>Sinh viên</TableCell>
                                    <TableCell>MSSV</TableCell>
                                    <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Email</TableCell>
                                    <TableCell>Trạng thái</TableCell>
                                  </TableRow>
                                </TableHead>
                                <TableBody>
                                  {ungroupedFilteredStudents.map((student) => (
                                    <TableRow key={student.studentProfileId || student.studentCode} hover>
                                      <TableCell sx={{ fontWeight: 600 }}>{studentName(student)}</TableCell>
                                      <TableCell sx={{ color: 'primary.main', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{student.studentCode || '—'}</TableCell>
                                      <TableCell sx={{ color: 'text.secondary', display: { xs: 'none', sm: 'table-cell' } }}>{student.email || '—'}</TableCell>
                                      <TableCell><DotStatus color="warning" label="Chưa vào nhóm" /></TableCell>
                                    </TableRow>
                                  ))}
                                </TableBody>
                              </Table>
                            </TableContainer>
                          </Box>
                        )}

                        {!filteredStudents.length && (
                          <Alert severity="info">Không tìm thấy sinh viên hoặc nhóm phù hợp.</Alert>
                        )}
                      </>
                    )}
                  </Stack>
                )}
              </Box>
            </Box>
          )}
        </Box>
      </Box>

      <OriginDialog
        open={loadingTeam || Boolean(selectedTeam) || Boolean(teamError)}
        onClose={() => {
          if (!transferring) {
            setSelectedTeam(null)
            setTeamError('')
            setTransferError(null)
          }
        }}
        maxWidth="md"
      >
        <DialogTitle>Chi tiết nhóm{selectedTeam?.teamName ? ` · ${selectedTeam.teamName}` : ''}</DialogTitle>
        <DialogContent dividers>
          {loadingTeam ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}><CircularProgress /></Box>
          ) : teamError ? (
            <Alert severity="error">{teamError}</Alert>
          ) : selectedTeam ? (
            <Stack spacing={2}>
              {transferError && (
                <Alert severity="error">
                  {transferError.message}
                  {transferError.fieldErrors.map((message) => <Typography key={message} variant="body2">{message}</Typography>)}
                </Alert>
              )}
              {isLecturer && projectRegistered && (
                <Alert severity="info">
                  Nhóm đã có đề tài: giảng viên đổi trưởng nhóm được ngay (ví dụ trưởng nhóm thôi học), trưởng nhóm mới nhận
                  lại đề tài, mượn thêm và trả linh kiện của nhóm.
                </Alert>
              )}
              <Stack direction="row" spacing={1} alignItems="center">
                <Avatar sx={{ bgcolor: 'primary.main' }}><GroupsIcon /></Avatar>
                <Box>
                  <Typography fontWeight={800}>{selectedTeam.teamName}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {selectedTeam.classCode || selectedClass?.classCode || ''} · {acceptedMembers.length} thành viên{pendingMemberCount > 0 ? ` · ${pendingMemberCount} lời mời đang chờ` : ''}
                  </Typography>
                </Box>
              </Stack>
              <TableContainer>
                <Table size="small" sx={{ minWidth: 560 }}>
                  <TableHead>
                    <TableRow sx={{ bgcolor: 'background.default' }}>
                      <TableCell sx={{ py: 1.1, fontSize: 11, fontWeight: 800, color: 'text.secondary' }}>SINH VIÊN</TableCell>
                      <TableCell align="center" sx={{ py: 1.1, fontSize: 11, fontWeight: 800, color: 'text.secondary' }}>MSSV</TableCell>
                      <TableCell align="center" sx={{ py: 1.1, fontSize: 11, fontWeight: 800, color: 'text.secondary' }}>VAI TRÒ</TableCell>
                      <TableCell align="center" sx={{ py: 1.1, fontSize: 11, fontWeight: 800, color: 'text.secondary' }}>TRẠNG THÁI</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {teamMembers.map((member) => (
                      <TableRow key={member.studentProfileId || member.studentCode} sx={{ '&:last-child td': { borderBottom: 0 } }}>
                        <TableCell sx={{ py: 1.2, fontWeight: 600 }}>{studentName(member)}</TableCell>
                        <TableCell align="center" sx={{ py: 1.2, fontFamily: 'monospace', fontVariantNumeric: 'tabular-nums' }}>{member.studentCode || '—'}</TableCell>
                        <TableCell align="center" sx={{ py: 1.2 }}>{member.isTeamLeader || member.isLeader ? 'Trưởng nhóm' : 'Thành viên'}</TableCell>
                        <TableCell align="center" sx={{ py: 1.2 }}>{statusLabel(member.status || member.memberStatus)}</TableCell>
                      </TableRow>
                    ))}
                    {!teamMembers.length && <TableRow><TableCell colSpan={4}>Nhóm chưa có danh sách thành viên.</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </TableContainer>
              {isLecturer && (
                <Box sx={{ pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
                  {eligibleLeaders.length ? (
                    <Box>
                      <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
                        CHUYỂN TRƯỞNG NHÓM
                      </Typography>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <FormControl size="small" sx={{ minWidth: 0, flex: 1 }}>
                          <InputLabel id="new-team-leader-label">Thành viên mới</InputLabel>
                          <Select
                            labelId="new-team-leader-label"
                            label="Thành viên mới"
                            value={selectedLeaderId}
                            onChange={(event) => setSelectedLeaderId(event.target.value)}
                          >
                            {eligibleLeaders.map((member) => (
                              <MenuItem key={member.studentProfileId} value={member.studentProfileId}>
                                {studentName(member)} · {member.studentCode || '—'}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                        <Button
                          size="small"
                          variant="contained"
                          aria-label="Chuyển trưởng nhóm"
                          title="Chuyển trưởng nhóm"
                          startIcon={transferring ? <CircularProgress size={16} color="inherit" /> : <TransferIcon />}
                          disabled={!selectedLeaderId || transferring}
                          onClick={handleTransferLeader}
                          sx={{
                            minWidth: { xs: 44, sm: 184 },
                            px: { xs: 1, sm: 1.5 },
                            py: 1,
                            whiteSpace: 'nowrap',
                            textTransform: 'uppercase',
                            fontSize: 11,
                            letterSpacing: 0.2,
                            '& .MuiButton-startIcon': { mr: { xs: 0, sm: 0.75 } },
                          }}
                        >
                          <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                            Chuyển trưởng nhóm
                          </Box>
                        </Button>
                      </Stack>
                    </Box>
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      Không có thành viên chính thức đủ điều kiện để nhận quyền trưởng nhóm.
                    </Typography>
                  )}
                </Box>
              )}
            </Stack>
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setSelectedTeam(null); setTeamError(''); setTransferError(null) }} disabled={transferring}>
            Đóng
          </Button>
        </DialogActions>
      </OriginDialog>
    </Stack>
  )
}
