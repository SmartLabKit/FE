import { useState } from 'react'
import {
  AccessTime as OverdueIcon,
  ArrowForward as ArrowIcon,
  AssignmentOutlined as ProjectIcon,
  CheckCircleOutlineRounded as CheckDoneIcon,
  ExpandMore as ExpandMoreIcon,
  FactCheckOutlined as SubmissionIcon,
  InboxOutlined as InboxIcon,
  Inventory2Outlined as SupplementIcon,
} from '@mui/icons-material'
import {
  Alert, Box, Button, ButtonBase, Grid, Menu, MenuItem, Paper, Snackbar, Stack, TextField, Typography,
} from '@mui/material'
import { alpha } from '@mui/material/styles'
import { Link, useSearchParams } from 'react-router-dom'
import PortalLayout from '../../components/layout/PortalLayout'
import DotStatus from '../../components/common/DotStatus'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import { useReport } from '../../hooks/useReport'
import { academicService } from '../../services/academicService'
import { borrowService } from '../../services/borrowService'
import { projectService } from '../../services/projectService'
import { reportService } from '../../services/reportService'
import { getTeamFormationOverview } from '../../services/teamFormationApi'
import ProjectApprovalDialog from '../Borrowing/ProjectApprovalDialog'
import { formatDate, formatNumber, getRows } from './reportFormat'
import { ReportSection, ReportTable } from './reportUi'
import { UI_TOKENS } from '../../theme/index.js'

const PAGE_SIZE = 100
const PREVIEW_SIZE = 2
const CLASS_PAGE_SIZE = 5
const BORROW_REPORT = '/reports?tab=borrowing'
const FINAL_REVIEW = '/class-setup/lecturer/final-submissions'
const WORK_TYPES = [
  { key: 'project', label: 'Đề tài chờ duyệt', icon: ProjectIcon, tone: 'primary' },
  { key: 'supplement', label: 'Đơn mượn thêm chờ duyệt', icon: SupplementIcon, tone: 'secondary' },
  { key: 'final', label: 'Bài cuối kỳ chờ xác nhận', icon: SubmissionIcon, tone: 'success' },
  { key: 'overdue', label: 'Đơn mượn quá hạn', icon: OverdueIcon, tone: 'error' },
]

async function getAllRows(loadPage) {
  const first = await loadPage({ page: 1, size: PAGE_SIZE })
  const rows = [...getRows(first)]
  const pages = first?.totalPages ?? Math.ceil((first?.totalCount ?? rows.length) / (first?.pageSize || PAGE_SIZE))
  for (let page = 2; page <= pages; page += 1) {
    rows.push(...getRows(await loadPage({ page, size: PAGE_SIZE })))
  }
  return rows
}

async function getActiveLoans() {
  const groups = await Promise.all(['Borrowing', 'Overdue'].map((status) =>
    getAllRows((params) => borrowService.getTeachingBorrowRequestPage({ ...params, status })),
  ))
  const byId = new Map(groups.flat().map((request) => [request.borrowRequestId, request]))
  return [...byId.values()]
}

async function getClassTeamCounts(classIds) {
  const counts = new Map()
  const batchSize = 4
  for (let index = 0; index < classIds.length; index += batchSize) {
    const batch = classIds.slice(index, index + batchSize)
    const results = await Promise.allSettled(batch.map(getTeamFormationOverview))
    results.forEach((result, offset) => {
      if (result.status === 'fulfilled' && result.value.teamCount != null) {
        counts.set(batch[offset], result.value.teamCount)
      }
    })
  }
  return counts
}

function LecturerClassFilter({ classList, selectedClass, groupCounts, loading, onChange }) {
  const [anchorEl, setAnchorEl] = useState(null)
  const classLabel = (row) => {
    const count = groupCounts.data?.get(row.classId)
    return row.classCode + ' (' + (count == null ? (groupCounts.loading ? '…' : '—') : formatNumber(count)) + ')'
  }
  const selectedLabel = selectedClass ? classLabel(selectedClass) : 'Tất cả lớp'
  const closeMenu = () => setAnchorEl(null)
  const selectClass = (classId) => {
    onChange(classId)
    closeMenu()
  }

  return (
    <>
      <ButtonBase
        aria-label={'Lớp phụ trách: ' + selectedLabel}
        aria-haspopup="menu"
        aria-expanded={Boolean(anchorEl)}
        disabled={loading || classList.length === 0}
        onClick={(event) => setAnchorEl(event.currentTarget)}
        sx={(theme) => ({
          display: 'inline-flex',
          alignItems: 'center',
          gap: 0.5,
          minWidth: 0,
          maxWidth: { xs: 'calc(100vw - 200px)', sm: 250 },
          px: 1,
          py: 0.5,
          border: selectedClass && theme.palette.mode !== 'dark' ? '1.5px solid #0B4F96' : '1px solid transparent',
          borderRadius: '7px',
          bgcolor: selectedClass && theme.palette.mode !== 'dark' ? '#EFF6FF' : 'transparent',
          boxShadow: 'none',
          color: theme.palette.mode === 'dark' ? '#FAFAFA' : '#0F172A',
          cursor: 'pointer',
          fontSize: { xs: 14, sm: 15 },
          fontWeight: 600,
          lineHeight: 1.4,
          textAlign: 'left',
          whiteSpace: 'nowrap',
          transition: 'background-color 160ms ease',
          '&:hover, &[aria-expanded="true"]': {
            bgcolor: theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.08)' : selectedClass ? '#DBEAFE' : '#F1F5F9',
          },
          '&.Mui-disabled': {
            color: theme.palette.mode === 'dark' ? '#FAFAFA' : '#0F172A',
            opacity: 0.6,
          },
        })}
      >
        <Typography component="span" noWrap sx={{ minWidth: 0, fontSize: 'inherit', fontWeight: 'inherit' }}>
          {selectedLabel}
        </Typography>
        <ExpandMoreIcon
          sx={(theme) => ({
            flexShrink: 0,
            fontSize: 18,
            color: theme.palette.mode === 'dark' ? '#A1A1AA' : '#64748B',
            transition: 'transform 160ms ease',
            transform: anchorEl ? 'rotate(180deg)' : 'none',
          })}
        />
      </ButtonBase>
      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={closeMenu}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{ paper: { sx: { minWidth: 220, borderRadius: '8px' } }, list: { sx: { py: 0.5 } } }}
      >
        <MenuItem
          selected={!selectedClass}
          onClick={() => selectClass('')}
          sx={{ mx: 0.5, borderRadius: 1, justifyContent: 'space-between' }}
        >
          Tất cả lớp
          {!selectedClass && <CheckDoneIcon fontSize="small" color="primary" />}
        </MenuItem>
        {classList.map((row) => (
          <MenuItem
            key={row.classId}
            selected={selectedClass?.classId === row.classId}
            onClick={() => selectClass(row.classId)}
            sx={{ mx: 0.5, borderRadius: 1, justifyContent: 'space-between' }}
          >
            <Box sx={{ mr: 1 }}>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>{classLabel(row)}</Typography>
              <Typography variant="caption" color="text.secondary">
                {[row.courseName, row.semesterCode].filter(Boolean).join(' · ')}
              </Typography>
            </Box>
            {selectedClass?.classId === row.classId && <CheckDoneIcon fontSize="small" color="primary" />}
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}

function trackingPath({ classCode, classId }) {
  return '/borrow/my-requests?' + new URLSearchParams({ tab: 'borrows', class: classCode, classId })
}

function submissionPath(projectId, classId) {
  const params = new URLSearchParams({ project: projectId })
  if (classId) params.set('classId', classId)
  return FINAL_REVIEW + '?' + params
}

function taskMeta(row, date) {
  return [row.teamName || row.requesterName || row.ownerName, row.classCode, date].filter(Boolean).join(' · ')
}

function TaskRow({ task, onOpenProject }) {
  const { type, title, meta, to, state, project } = task
  const Icon = type.icon
  const action = to ? { component: Link, to, state } : { onClick: () => onOpenProject(project) }
  return (
    <Box
      component="li"
      sx={{
        px: 2, py: 1.25, display: 'flex', alignItems: 'center', gap: 1.25,
        borderBottom: '1px solid', borderColor: 'divider', '&:last-of-type': { borderBottom: 0 },
      }}
    >
      <Box
        sx={(theme) => ({
          p: 0.75, borderRadius: 1.5, lineHeight: 0, flexShrink: 0, color: theme.palette[type.tone].main,
          bgcolor: alpha(theme.palette[type.tone].main, 0.1), display: { xs: 'none', sm: 'block' },
        })}
      >
        <Icon fontSize="small" />
      </Box>
      <Box sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
        <Typography variant="body2" sx={{ fontWeight: 750 }}>{title}</Typography>
        <Stack direction="row" sx={{ mt: 0.4, flexWrap: 'wrap', gap: 1.25, alignItems: 'center' }}>
          <DotStatus color={type.tone} label={type.label} sx={{ '& span:last-of-type': { fontSize: 12.5 } }} />
          <Typography variant="caption" color="text.secondary">{meta}</Typography>
        </Stack>
      </Box>
      <Button {...action} size="small" aria-label={'Xem ' + title} endIcon={<ArrowIcon />} sx={{ flexShrink: 0 }}>
        Xem
      </Button>
    </Box>
  )
}

export default function LecturerDashboard() {
  const [params, setParams] = useSearchParams()
  const [category, setCategory] = useState('')
  const [limit, setLimit] = useState(PREVIEW_SIZE)
  const [classPage, setClassPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [approval, setApproval] = useState(null)
  const [message, setMessage] = useState('')

  const refresh = () => setRevision((current) => current + 1)
  useEntityChanged(refresh)
  const classes = useReport(() => academicService.getMyClasses(), [revision])
  const approvals = useReport(() => getAllRows(projectService.getPendingApprovalProjects), [revision])
  const finals = useReport(() => getAllRows(projectService.getFinalSubmissions), [revision])
  const active = useReport(getActiveLoans, [revision])
  const usage = useReport(() => reportService.getClassUsage({}), [revision])

  const classList = getRows(classes.data)
  const classIds = classList.map((row) => row.classId)
  const groupCounts = useReport(() => getClassTeamCounts(classIds), [classIds, revision], classIds.length > 0)
  const selectedClass = classList.find((row) => row.classId === params.get('classId'))
  const duplicateCode = selectedClass && classList.some((row) =>
    row.classId !== selectedClass.classId && row.classCode === selectedClass.classCode,
  )
  // The approval lists return only the class code. A reused code is resolved by the project's class ID.
  const scopedProjects = useReport(() => projectService.getMyProjects(), [revision], Boolean(duplicateCode))
  const projectClassIds = new Map(getRows(scopedProjects.data).map((row) => [row.projectId, row.classId]))
  const classScopeLoading = Boolean(params.get('classId')) && classes.loading
  const approvalScope = duplicateCode ? scopedProjects : classes
  const approvalScopeLoading = classScopeLoading || Boolean(duplicateCode && (scopedProjects.loading || !scopedProjects.data && !scopedProjects.error))
  const scopeError = params.get('classId') ? approvalScope.error : ''
  const inClass = (row) => !selectedClass || (
    duplicateCode ? projectClassIds.get(row.projectId) === selectedClass.classId : row.classCode === selectedClass.classCode
  )

  const pending = getRows(approvals.data).filter(inClass)
  const projects = [...new Map(pending.filter((row) => !row.isSupplementary).map((row) => [row.projectId, row])).values()]
  const supplementary = pending.filter((row) => row.isSupplementary)
  const submissions = getRows(finals.data).filter(inClass)
  const loans = getRows(active.data)
  const scopedLoans = loans.filter((row) => !selectedClass || row.classId === selectedClass.classId)
  const overdue = scopedLoans.filter((row) => row.isOverdue).sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))

  const typeData = {
    project: { rows: projects, report: approvals },
    supplement: { rows: supplementary, report: approvals },
    final: { rows: submissions, report: finals },
    overdue: { rows: overdue, report: active },
  }
  const groups = WORK_TYPES.map((type) => {
    const { rows, report } = typeData[type.key]
    return {
      type, rows,
      loading: report.loading || (type.key === 'overdue' ? classScopeLoading : approvalScopeLoading),
      error: report.error || (type.key === 'overdue' ? (params.get('classId') && classes.error) : scopeError),
    }
  })
  const selectedGroup = groups.find((group) => group.type.key === category)
  const visibleGroups = selectedGroup ? [selectedGroup] : groups
  const available = visibleGroups.filter((group) => !group.loading && !group.error)
  const loadErrors = [...new Set(visibleGroups.map((group) => group.error).filter(Boolean))]
  // Show one record from each category before filling the rest of the preview.
  const orderedTasks = [
    ...available.flatMap(({ type, rows }) => rows.slice(0, 1).map((row) => ({ type, row }))),
    ...available.flatMap(({ type, rows }) => rows.slice(1).map((row) => ({ type, row }))),
  ]
  const tasks = orderedTasks.slice(0, limit).map(({ type, row }) => {
    if (type.key === 'final') {
      return {
        key: 'final-' + row.projectId, type, title: row.title,
        meta: taskMeta(row, row.finalSubmittedAt ? 'Nộp ' + formatDate(row.finalSubmittedAt) : ''),
        to: submissionPath(row.projectId, selectedClass?.classId),
      }
    }
    if (type.key === 'overdue') {
      return {
        key: 'overdue-' + row.borrowRequestId, type,
        title: [row.requestCode, row.projectTitle].filter(Boolean).join(' · '),
        meta: taskMeta(row, 'Hạn trả ' + formatDate(row.dueDate)),
        to: '/borrow/requests/' + row.borrowRequestId,
        state: { fromLecturerBorrowTracking: true },
      }
    }
    const isSupplement = type.key === 'supplement'
    return {
      key: isSupplement ? 'supplement-' + row.borrowRequestId : 'project-' + row.projectId,
      type,
      title: isSupplement && row.requestCode ? row.requestCode + ' · ' + row.title : row.title,
      meta: taskMeta(row, row.submittedAt && !isSupplement ? 'Gửi ' + formatDate(row.submittedAt) : ''),
      project: row,
    }
  })

  const classUsage = new Map(getRows(usage.data).map((row) => [row.classId, row]))
  const visibleClasses = selectedClass ? [selectedClass] : classList
  const semesters = new Map()
  for (const { semesterId, semesterCode, semesterName } of classList) {
    if (!semesterId) continue
    const semester = semesters.get(semesterId)
    if (semester) semester.classCount += 1
    else semesters.set(semesterId, { label: semesterCode || semesterName || 'Học kỳ', classCount: 1 })
  }
  const requestedSemester = params.get('semesterId')
  const selectedSemester = semesters.has(requestedSemester) ? requestedSemester : ''
  const tableClasses = selectedSemester ? classList.filter((row) => row.semesterId === selectedSemester) : classList
  const lateByClass = new Map()
  loans.filter((row) => row.isOverdue).forEach((row) => {
    lateByClass.set(row.classId, (lateByClass.get(row.classId) || 0) + 1)
  })
  const classRows = tableClasses.map((row) => ({
    ...row,
    ...classUsage.get(row.classId),
    overdue: active.error || active.loading ? null : lateByClass.get(row.classId) || 0,
  }))
  const holdingQuantity = selectedClass
    ? classUsage.get(selectedClass.classId)?.holdingQuantity || 0
    : getRows(usage.data).reduce((sum, row) => sum + Number(row.holdingQuantity || 0), 0)
  const chooseCategory = (next) => {
    setCategory(next)
    setLimit(PREVIEW_SIZE)
  }
  const chooseClass = (classId) => {
    const next = new URLSearchParams(params)
    if (classId) next.set('classId', classId)
    else next.delete('classId')
    setParams(next, { replace: true })
    setLimit(PREVIEW_SIZE)
  }
  const chooseSemester = (semesterId) => {
    const next = new URLSearchParams(params)
    if (semesterId) next.set('semesterId', semesterId)
    else next.delete('semesterId')
    setParams(next, { replace: true })
  }

  const surfaceSx = (theme) => ({
    bgcolor: theme.palette.mode === 'dark' ? '#18181B' : '#FFFFFF',
    borderColor: theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.08)' : '#CBD5E1',
    boxShadow: theme.palette.mode === 'dark' ? 'none' : UI_TOKENS.shadow.subtle,
  })

  return (
    <PortalLayout
      headerActions={(
        <LecturerClassFilter
          classList={classList}
          selectedClass={selectedClass}
          groupCounts={groupCounts}
          loading={classes.loading}
          onChange={chooseClass}
        />
      )}
    >
      <Box sx={{ maxWidth: 1440, mx: 'auto' }}>
        <Paper
          variant="outlined"
          sx={(theme) => ({
            ...surfaceSx(theme),
            mt: { xs: 1, sm: 0 },
            mb: 2,
            borderRadius: 1.5,
            overflow: 'hidden',
            display: 'grid',
            gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' },
          })}
        >
          {groups.map(({ type, rows, loading, error }, index) => {
            const Icon = type.icon
            const selected = category === type.key
            const displayValue = loading ? '…' : error ? '—' : formatNumber(rows.length)
            return (
              <ButtonBase
                key={type.key}
                onClick={() => chooseCategory(selected ? '' : type.key)}
                aria-pressed={selected}
                sx={(theme) => {
                  const dividerColor = theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.08)' : '#D8E0EB'
                  const toneColor = theme.palette[type.tone].main
                  return {
                    position: 'relative',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    textAlign: 'left',
                    px: { xs: 1.75, sm: 2.25 },
                    py: { xs: 1.5, sm: 1.75 },
                    minWidth: 0,
                    gap: 1,
                    borderRight: {
                      xs: index % 2 === 0 ? `1px solid ${dividerColor}` : 'none',
                      md: index < groups.length - 1 ? `1px solid ${dividerColor}` : 'none',
                    },
                    borderBottom: {
                      xs: index < 2 ? `1px solid ${dividerColor}` : 'none',
                      md: 'none',
                    },
                    bgcolor: selected ? alpha(toneColor, theme.palette.mode === 'dark' ? 0.1 : 0.05) : 'transparent',
                    boxShadow: selected ? `inset 0 -2px 0 ${toneColor}` : 'none',
                    transition: 'background-color 150ms ease, box-shadow 150ms ease',
                    '&:hover': {
                      bgcolor: selected
                        ? alpha(toneColor, theme.palette.mode === 'dark' ? 0.14 : 0.07)
                        : theme.palette.action.hover,
                    },
                  }
                }}
              >
                <Stack direction="row" spacing={1} sx={{ width: '100%', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500, fontSize: 12.5, lineHeight: 1.35 }}>
                    {type.label}
                  </Typography>
                  <Box
                    sx={(theme) => ({
                      color: alpha(theme.palette[type.tone].main, theme.palette.mode === 'dark' ? 0.9 : 0.8),
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    })}
                  >
                    <Icon sx={{ fontSize: 18 }} />
                  </Box>
                </Stack>
                <Typography
                  component="span"
                  sx={{
                    fontWeight: 750,
                    fontSize: { xs: 24, sm: 26 },
                    lineHeight: 1.2,
                    fontVariantNumeric: 'tabular-nums',
                    color: type.key === 'overdue' && !loading && !error && rows.length > 0 ? 'error.main' : 'text.primary',
                  }}
                >
                  {displayValue}
                </Typography>
              </ButtonBase>
            )
          })}
        </Paper>

        <Grid container spacing={2} sx={{ mb: 2 }}>
          <Grid size={{ xs: 12, lg: 7 }}>
            <ReportSection
              title="Việc cần xử lý"
              action={category && <Button size="small" onClick={() => chooseCategory('')}>Bỏ lọc</Button>}
              sx={[(theme) => surfaceSx(theme), { mb: 0, height: '100%', display: 'flex', flexDirection: 'column' }]}
            >
              <Box aria-live="polite" sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                {loadErrors.map((error) => <Alert key={error} severity="error" sx={{ m: 1.5 }}>{error}</Alert>)}
                {tasks.length > 0 && (
                  <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                    {tasks.map((task) => <TaskRow key={task.key} task={task} onOpenProject={setApproval} />)}
                  </Box>
                )}
                {visibleGroups.some((group) => group.loading) ? (
                  <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 168, p: 2 }}>
                    <Typography variant="body2" color="text.secondary">Đang tải công việc…</Typography>
                  </Box>
                ) : tasks.length === 0 && loadErrors.length === 0 && (
                  <Stack
                    spacing={1}
                    sx={{
                      flex: 1,
                      minHeight: 168,
                      px: 3,
                      py: 3,
                      alignItems: 'center',
                      justifyContent: 'center',
                      textAlign: 'center',
                    }}
                  >
                    <Box
                      sx={(theme) => ({
                        width: 44,
                        height: 44,
                        borderRadius: '50%',
                        display: 'grid',
                        placeItems: 'center',
                        bgcolor: selectedGroup
                          ? theme.palette.action.hover
                          : alpha(theme.palette.success.main, theme.palette.mode === 'dark' ? 0.14 : 0.1),
                        color: selectedGroup ? 'text.secondary' : 'success.main',
                        mb: 0.25,
                      })}
                    >
                      {selectedGroup ? <InboxIcon fontSize="small" /> : <CheckDoneIcon fontSize="small" />}
                    </Box>
                    <Typography variant="body2" sx={{ fontWeight: 600, color: 'text.primary' }}>
                      Không có việc cần xử lý
                    </Typography>
                  </Stack>
                )}
                {tasks.length > 0 && (
                  <Stack
                    direction="row"
                    sx={(theme) => ({
                      mt: 'auto',
                      px: 2,
                      py: 0.875,
                      bgcolor: theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.02)' : '#F8FAFC',
                      borderTop: '1px solid',
                      borderColor: theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.06)' : '#D8E0EB',
                      flexWrap: 'wrap',
                      gap: 1,
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    })}
                  >
                    <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                      Hiển thị {formatNumber(tasks.length)} / {formatNumber(orderedTasks.length)} việc
                    </Typography>
                    <Stack direction="row" spacing={1}>
                      {limit > PREVIEW_SIZE && orderedTasks.length > PREVIEW_SIZE && (
                        <Button size="small" onClick={() => setLimit(PREVIEW_SIZE)}>Thu gọn</Button>
                      )}
                      {orderedTasks.length > limit && (
                        <Button size="small" onClick={() => setLimit((value) => value + PREVIEW_SIZE)}>Xem thêm</Button>
                      )}
                    </Stack>
                  </Stack>
                )}
              </Box>
            </ReportSection>
          </Grid>
          <Grid size={{ xs: 12, lg: 5 }}>
            <ReportSection
              title="Lớp phụ trách và tình hình mượn"
              sx={[(theme) => surfaceSx(theme), { mb: 0, height: '100%', display: 'flex', flexDirection: 'column' }]}
            >
              {[...new Set([classes.error, active.error, usage.error].filter(Boolean))].map((error) => (
                <Alert key={error} severity="error" sx={{ m: 1.5 }}>{error}</Alert>
              ))}
              <Box
                component="dl"
                sx={{
                  m: 0,
                  px: 2.25,
                  py: 0.75,
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                }}
              >
                {[
                  [selectedClass ? 'Số lớp đang xem' : 'Số lớp phụ trách', visibleClasses.length, classes],
                  ['Đơn đang mượn', scopedLoans.length, active],
                  ['Linh kiện đang giữ', holdingQuantity, usage],
                ].map(([label, value, request]) => (
                  <Stack
                    key={label}
                    direction="row"
                    sx={(theme) => ({
                      py: 1.5,
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 1.5,
                      borderBottom: '1px solid',
                      borderColor: theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.06)' : '#D8E0EB',
                      '&:last-of-type': { borderBottom: 0 },
                    })}
                  >
                    <Typography component="dt" variant="body2" color="text.secondary">{label}</Typography>
                    <Typography
                      component="dd"
                      sx={{
                        m: 0,
                        fontWeight: 700,
                        fontSize: 16,
                        fontVariantNumeric: 'tabular-nums',
                        color: 'text.primary',
                      }}
                    >
                      {request.loading || classScopeLoading ? '…' : request.error ? '—' : formatNumber(value)}
                    </Typography>
                  </Stack>
                ))}
              </Box>
              {!active.loading && !active.error && !classScopeLoading && (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={(theme) => ({
                    display: 'block',
                    mt: 'auto',
                    px: 2.25,
                    py: 1.25,
                    borderTop: '1px solid',
                    borderColor: theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.06)' : '#D8E0EB',
                    bgcolor: theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.02)' : '#F8FAFC',
                    fontVariantNumeric: 'tabular-nums',
                  })}
                >
                  Trong {formatNumber(scopedLoans.length)} đơn đang mượn có {formatNumber(overdue.length)} đơn quá hạn.
                </Typography>
              )}
            </ReportSection>
          </Grid>
        </Grid>

        <ReportSection
          title="Mượn linh kiện theo lớp"
          subtitle="Nhóm, số đơn đã giao và hỏng/mất trong 30 ngày gần nhất"
          loading={classes.loading || usage.loading}
          error={classes.error || usage.error}
          sx={[(theme) => surfaceSx(theme), { mb: 0 }]}
          action={
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1.25}
              sx={{ alignItems: { xs: 'stretch', sm: 'center' }, width: { xs: '100%', sm: 'auto' } }}
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', width: { xs: '100%', sm: 'auto' } }}>
                <Typography
                  component="label"
                  htmlFor="lecturer-semester-filter"
                  variant="body2"
                  color="text.secondary"
                  sx={{ whiteSpace: 'nowrap', fontWeight: 500, flexShrink: 0 }}
                >
                  Học kỳ
                </Typography>
                <TextField
                  id="lecturer-semester-filter"
                  select
                  size="small"
                  value={selectedSemester}
                  disabled={classes.loading || semesters.size === 0}
                  onChange={(event) => chooseSemester(event.target.value)}
                  slotProps={{ select: { displayEmpty: true } }}
                  sx={{
                    flex: { xs: 1, sm: 'none' },
                    width: { xs: '100%', sm: 190 },
                  }}
                >
                  <MenuItem value="">Tất cả học kỳ</MenuItem>
                  {[...semesters].map(([id, { label, classCount }]) => (
                    <MenuItem key={id} value={id}>{label} ({formatNumber(classCount)} lớp)</MenuItem>
                  ))}
                </TextField>
              </Stack>
              <Button
                component={Link}
                to={BORROW_REPORT}
                size="small"
                endIcon={<ArrowIcon />}
                sx={{ whiteSpace: 'nowrap', flexShrink: 0, alignSelf: { xs: 'flex-start', sm: 'center' } }}
              >
                Báo cáo Mượn trả
              </Button>
            </Stack>
          }
        >
          <Box
            sx={(theme) => ({
              '& .MuiTableCell-root:first-of-type': {
                minWidth: { xs: 200, sm: 240 },
              },
              '& .MuiTableCell-body': {
                py: 1.25,
                borderBottom: `1px solid ${theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.06)' : '#D8E0EB'}`,
              },
              '& .MuiTableRow-root:last-of-type .MuiTableCell-body': {
                borderBottom: 0,
              },
              '& .MuiTableCell-alignRight': {
                fontVariantNumeric: 'tabular-nums',
              },
            })}
          >
            <ReportTable
              rows={classRows.slice((Math.min(classPage, Math.max(1, Math.ceil(classRows.length / CLASS_PAGE_SIZE))) - 1) * CLASS_PAGE_SIZE, Math.min(classPage, Math.max(1, Math.ceil(classRows.length / CLASS_PAGE_SIZE))) * CLASS_PAGE_SIZE)}
              rowKey={(row) => row.classId}
              emptyText="Chưa có lớp được phân công."
              pagination={classRows.length > CLASS_PAGE_SIZE ? {
                page: Math.min(classPage, Math.max(1, Math.ceil(classRows.length / CLASS_PAGE_SIZE))),
                size: CLASS_PAGE_SIZE,
                totalCount: classRows.length,
                onPageChange: setClassPage,
              } : undefined}
              columns={[
                {
                  key: 'classCode', label: 'Lớp',
                  render: (row) => (
                    <Box sx={{ minWidth: { xs: 190, sm: 230 } }}>
                      <Typography variant="body2" sx={{ fontWeight: 700, color: 'text.primary' }}>
                        {row.classCode}
                      </Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                      >
                        {[row.courseName, row.semesterCode].filter(Boolean).join(' · ')}
                      </Typography>
                    </Box>
                  ),
                },
                { key: 'teamCount', label: 'Nhóm mượn (30 ngày)', align: 'right', render: (row) => formatNumber(row.teamCount) },
                { key: 'requestCount', label: 'Tổng đơn (30 ngày)', align: 'right', render: (row) => formatNumber(row.requestCount) },
                { key: 'holdingQuantity', label: 'Đang giữ hiện tại', align: 'right', render: (row) => formatNumber(row.holdingQuantity) },
                {
                  key: 'overdue', label: 'Đang quá hạn', align: 'right',
                  render: (row) => row.overdue == null ? (active.loading ? '…' : '—') : (
                    <Typography
                      variant="body2"
                      color={row.overdue ? 'error.main' : 'text.primary'}
                      sx={{ fontWeight: row.overdue ? 700 : 400, fontVariantNumeric: 'tabular-nums' }}
                    >
                      {formatNumber(row.overdue)}
                    </Typography>
                  ),
                },
                {
                  key: 'damage', label: 'Hỏng / mất (30 ngày)', align: 'right',
                  sortValue: (row) => Number(row.damagedUnits || 0) + Number(row.lostUnits || 0),
                  render: (row) => formatNumber(row.damagedUnits) + ' / ' + formatNumber(row.lostUnits),
                },
                {
                  key: 'action', label: 'Chi tiết', align: 'right',
                  render: (row) => (
                    <Button component={Link} to={trackingPath(row)} size="small" sx={{ whiteSpace: 'nowrap' }}>
                      Theo dõi
                    </Button>
                  ),
                },
              ]}
            />
          </Box>
        </ReportSection>
      </Box>
      {approval && (
        <ProjectApprovalDialog
          project={approval} open onClose={() => setApproval(null)}
          onReviewed={(notice) => {
            setApproval(null)
            setMessage(notice)
            refresh()
          }}
        />
      )}
      <Snackbar open={Boolean(message)} autoHideDuration={5000} onClose={() => setMessage('')} message={message} />
    </PortalLayout>
  )
}
