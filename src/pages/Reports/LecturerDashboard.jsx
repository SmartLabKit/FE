import { useState } from 'react'
import {
  AccessTime as OverdueIcon,
  ArrowForward as ArrowIcon,
  AssignmentOutlined as ProjectIcon,
  FactCheckOutlined as SubmissionIcon,
  Inventory2Outlined as SupplementIcon,
} from '@mui/icons-material'
import {
  Alert, Box, Button, Chip, Grid, MenuItem, Snackbar, Stack, TextField, Typography,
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
import { ReportSection, ReportTable, StatTile } from './reportUi'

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

function LecturerClassFilter({ label, classList, selectedClass, groupCounts, loading, onChange, helperText, sx }) {
  const classLabel = (row) => {
    const count = groupCounts.data?.get(row.classId)
    return row.classCode + ' (' + (count == null ? (groupCounts.loading ? '…' : '—') : formatNumber(count)) + ')'
  }

  return (
    <TextField
      select size="small" label={label} value={selectedClass?.classId ?? ''}
      helperText={helperText}
      disabled={loading || classList.length === 0}
      onChange={(event) => onChange(event.target.value)}
      slotProps={{
        inputLabel: { shrink: true },
        select: {
          displayEmpty: true,
          renderValue: () => selectedClass ? classLabel(selectedClass) : 'Tất cả lớp',
        },
      }}
      sx={sx}
    >
      <MenuItem value="">Tất cả lớp</MenuItem>
      {classList.map((row) => (
        <MenuItem key={row.classId} value={row.classId}>
          <Box>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{classLabel(row)}</Typography>
            <Typography variant="caption" color="text.secondary">
              {[row.courseName, row.semesterCode].filter(Boolean).join(' · ')}
            </Typography>
          </Box>
        </MenuItem>
      ))}
    </TextField>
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
  const selectedTerm = selectedClass?.semesterCode || selectedClass?.semesterName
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

  return (
    <PortalLayout>
      <Box sx={{ maxWidth: 1440, mx: 'auto' }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ mb: 2.5, justifyContent: 'space-between', gap: 2 }}>
          
          <LecturerClassFilter
            label="Lớp phụ trách"
            classList={classList}
            selectedClass={selectedClass}
            groupCounts={groupCounts}
            loading={classes.loading}
            onChange={chooseClass}
            helperText={selectedTerm ? 'Học kỳ ' + selectedTerm : undefined}
            sx={{ width: { xs: '100%', sm: 285 } }}
          />
        </Stack>
        <Grid container spacing={1.5} sx={{ mb: 2 }}>
          {groups.map(({ type, rows, loading, error }) => {
            const Icon = type.icon
            return (
              <Grid key={type.key} size={{ xs: 6, md: 3 }}>
                <StatTile
                  icon={<Icon fontSize="small" />}
                  color={type.tone + '.main'}
                  label={type.label}
                  value={loading ? '…' : error ? '—' : formatNumber(rows.length)}
                  selected={category === type.key}
                  onClick={() => chooseCategory(category === type.key ? '' : type.key)}
                />
              </Grid>
            )
          })}
        </Grid>

        <Grid container spacing={2}>
          <Grid size={{ xs: 12, lg: 7 }}>
            <ReportSection
              title="Việc cần xử lý"
              subtitle={selectedGroup?.type.label || 'Các việc nổi bật trong phạm vi đang xem'}
              action={category && <Button size="small" onClick={() => chooseCategory('')}>Bỏ lọc</Button>}
            >
              <Box aria-live="polite">
                {loadErrors.map((error) => <Alert key={error} severity="error" sx={{ m: 1.5 }}>{error}</Alert>)}
                {tasks.length > 0 && (
                  <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                    {tasks.map((task) => <TaskRow key={task.key} task={task} onOpenProject={setApproval} />)}
                  </Box>
                )}
                {visibleGroups.some((group) => group.loading) ? (
                  <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>Đang tải công việc…</Typography>
                ) : tasks.length === 0 && loadErrors.length === 0 && (
                  <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>Không có việc cần xử lý trong phạm vi này.</Typography>
                )}
                {tasks.length > 0 && (
                  <Stack
                    direction="row"
                    sx={{ px: 2, py: 0.75, bgcolor: 'action.hover', flexWrap: 'wrap', gap: 1, justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <Typography variant="caption" color="text.secondary">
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
              subtitle={selectedClass ? 'Đang xem lớp ' + selectedClass.classCode : 'Tất cả lớp được phân công'}
            >
              {[...new Set([classes.error, active.error, usage.error].filter(Boolean))].map((error) => (
                <Alert key={error} severity="error" sx={{ m: 1.5 }}>{error}</Alert>
              ))}
              <Box component="dl" sx={{ m: 0, px: 2 }}>
                {[
                  [selectedClass ? 'Số lớp đang xem' : 'Số lớp phụ trách', visibleClasses.length, classes],
                  ['Đơn đang mượn', scopedLoans.length, active],
                  ['Linh kiện đang giữ', holdingQuantity, usage],
                ].map(([label, value, request]) => (
                  <Stack
                    key={label} direction="row"
                    sx={{ py: 1.25, justifyContent: 'space-between', alignItems: 'center', gap: 1 }}
                  >
                    <Typography component="dt" variant="body2" color="text.secondary">{label}</Typography>
                    <Typography component="dd" sx={{ m: 0, fontWeight: 800 }}>
                      {request.loading || classScopeLoading ? '…' : request.error ? '—' : formatNumber(value)}
                    </Typography>
                  </Stack>
                ))}
              </Box>
              {!active.loading && !active.error && !classScopeLoading && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', px: 2, py: 1.25, bgcolor: 'action.hover' }}>
                  Trong {formatNumber(scopedLoans.length)} đơn đang mượn có {formatNumber(overdue.length)} đơn quá hạn.
                </Typography>
              )}
            </ReportSection>
          </Grid>
        </Grid>

        <ReportSection
          title="Mượn linh kiện theo lớp"
          subtitle="Nhóm, số đơn đã giao và hỏng/mất trong 30 ngày · Đang giữ và quá hạn tính hiện tại"
          loading={classes.loading || usage.loading}
          error={classes.error || usage.error}
          action={
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' }, width: { xs: '100%', sm: 'auto' } }}>
              <TextField
                select size="small" label="Lọc theo học kỳ" value={selectedSemester}
                disabled={classes.loading || semesters.size === 0}
                onChange={(event) => chooseSemester(event.target.value)}
                slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
                sx={{ width: { xs: '100%', sm: 240 } }}
              >
                <MenuItem value="">Tất cả học kỳ</MenuItem>
                {[...semesters].map(([id, { label, classCount }]) => (
                  <MenuItem key={id} value={id}>{label} ({formatNumber(classCount)} lớp)</MenuItem>
                ))}
              </TextField>
              <Button component={Link} to={BORROW_REPORT} size="small" endIcon={<ArrowIcon />}>Báo cáo Mượn trả</Button>
            </Stack>
          }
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
                  <Box>
                    <b>{row.classCode}</b>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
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
                  <Typography variant="body2" color={row.overdue ? 'error.main' : 'text.primary'} sx={{ fontWeight: row.overdue ? 700 : 400 }}>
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
