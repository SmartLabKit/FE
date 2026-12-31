import { useEffect, useMemo, useState, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import {
  CheckCircle as ApproveIcon,
  ChevronRight as ChevronRightIcon,
  OpenInNew as OpenIcon,
  PictureAsPdf as PdfIcon,
  Description as SubmissionIcon,
  Replay as ReturnIcon,
  Search as SearchIcon,
} from '@mui/icons-material'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  Link,
  MenuItem,
  Paper,
  Snackbar,
  TablePagination,
  TextField,
  Typography,
} from '@mui/material'
import PortalLayout from '../../components/layout/PortalLayout'
import SummaryStatCards from '../../components/common/SummaryStatCards'
import { useAuth } from '../../context/AuthContext'
import { academicService } from '../../services/academicService'
import { projectService } from '../../services/projectService'

const PAGE_SIZE = 10

const EXTRA_LINKS = [
  { key: 'githubUrl', label: 'GitHub' },
  { key: 'slideUrl', label: 'Slide thuyết trình' },
  { key: 'demoVideoUrl', label: 'Video giới thiệu' },
  { key: 'sourceCodeUrl', label: 'Mã nguồn ZIP' },
]

/** Một ô thông tin trong popup: nhãn nhỏ màu xám, giá trị đậm. */
function InfoBox({ label, value }) {
  return (
    <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'action.hover', border: '1px solid #eef0f5', minWidth: 0 }}>
      <Typography sx={{ fontSize: 12, color: 'text.secondary', fontWeight: 600 }}>{label}</Typography>
      <Typography sx={{ fontWeight: 700, color: 'text.primary', mt: 0.25 }} noWrap>{value || '—'}</Typography>
    </Box>
  )
}

function formatDateTime(value) {
  return value ? new Date(value).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'
}

/**
 * Giảng viên xem các bài nộp cuối kỳ đang chờ xác nhận của lớp mình: danh sách chỉ có đề tài, bấm vào thì mở chi tiết
 * (file, link, nhận xét) để xác nhận (nhận xét không bắt buộc) hoặc từ chối (bắt buộc nhận xét). Admin thấy tất cả nhưng chỉ xem: chỉ giảng viên của lớp được chấm bài.
 */
export default function FinalSubmissionReview() {
  const { hasRole } = useAuth()
  const isLecturer = hasRole?.('Lecturer')

  const [params, setParams] = useSearchParams()
  const classId = params.get('classId') || ''
  const projectToOpen = params.get('project')
  const [classes, setClasses] = useState([])
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [sortOrder, setSortOrder] = useState('oldest')
  const [submissions, setSubmissions] = useState(null)
  const queryKey = JSON.stringify([search, classId, page])
  const loading = submissions?.key !== queryKey
  const result = loading ? null : submissions.result
  const error = loading ? '' : submissions.error
  const [reloadKey, setReloadKey] = useState(0)
  // Dữ liệu đổi ở nơi khác thì tự tải lại
  const bumpReload = useCallback(() => setReloadKey((key) => key + 1), [])
  useEntityChanged(bumpReload)

  const [dialog, setDialog] = useState(null)
  const [comment, setComment] = useState('')
  const [deciding, setDeciding] = useState(false)
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' })

  useEffect(() => {
    let active = true
    const loadClasses = isLecturer ? academicService.getMyClasses() : academicService.getClasses()
    loadClasses
      .then((data) => {
        if (!active) return
        const list = Array.isArray(data) ? data : data?.items || []
        list.sort((a, b) =>
          String(a.semesterCode || '').localeCompare(String(b.semesterCode || '')) ||
          String(a.classCode || '').localeCompare(String(b.classCode || ''), 'vi', { numeric: true })
        )
        setClasses(list)
      })
      .catch(() => { if (active) setClasses([]) })
    return () => { active = false }
  }, [isLecturer])

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(async () => {
      try {
        const data = await projectService.getFinalSubmissions({
          search: search || undefined,
          classId: classId || undefined,
          page,
          size: PAGE_SIZE,
        })
        if (active) setSubmissions({ key: queryKey, result: data, error: '' })
      } catch (loadError) {
        if (active) setSubmissions((previous) => ({
          key: queryKey,
          result: previous?.key === queryKey ? previous.result : null,
          error: loadError.message,
        }))
      }
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [search, classId, page, reloadKey, queryKey])

  const items = useMemo(() => {
    const raw = Array.isArray(result) ? result : result?.items || []
    return [...raw].sort((a, b) => {
      if (sortOrder === 'newest') {
        return new Date(b.finalSubmittedAt || 0).getTime() - new Date(a.finalSubmittedAt || 0).getTime()
      }
      if (sortOrder === 'title') {
        return String(a.title || '').localeCompare(String(b.title || ''), 'vi', { numeric: true, sensitivity: 'base' })
      }
      if (sortOrder === 'class') {
        return String(a.classCode || '').localeCompare(String(b.classCode || ''), 'vi', { numeric: true, sensitivity: 'base' })
      }
      return new Date(a.finalSubmittedAt || 0).getTime() - new Date(b.finalSubmittedAt || 0).getTime()
    })
  }, [result, sortOrder])

  useEffect(() => {
    if (!projectToOpen) return undefined
    let active = true
    projectService.getProject(projectToOpen)
      .then((submission) => {
        if (!active) return
        if (submission?.finalStatus === 'Pending') {
          setComment('')
          setDialog({ submission })
        } else {
          setToast({ open: true, message: 'Bài nộp này đã được xử lý hoặc chưa gửi xác nhận.', severity: 'info' })
        }
      })
      .catch((detailError) => {
        if (active) setToast({ open: true, message: detailError.message, severity: 'error' })
      })
      .finally(() => {
        if (!active) return
        setParams((current) => {
          const next = new URLSearchParams(current)
          next.delete('project')
          return next
        }, { replace: true })
      })
    return () => { active = false }
  }, [projectToOpen, setParams])

  const openDetail = (submission) => {
    setDialog({ submission })
    setComment('')
  }

  const decide = async (type) => {
    const { submission } = dialog
    setDeciding(true)
    try {
      if (type === 'approve') {
        await projectService.approveFinal(submission.projectId, comment)
      } else {
        await projectService.rejectFinal(submission.projectId, comment)
      }
      setDialog(null)
      setToast({
        open: true,
        severity: 'success',
        message: type === 'approve' ? `Đã xác nhận bài nộp "${submission.title}".` : `Đã từ chối bài nộp "${submission.title}", nhóm sẽ sửa và nộp lại.`,
      })
      setReloadKey((key) => key + 1)
    } catch (decideError) {
      setToast({ open: true, severity: 'error', message: decideError.message })
    } finally {
      setDeciding(false)
    }
  }

  return (
    <PortalLayout headerTitle="Duyệt bài cuối kỳ" headerSubtitle="Bài nộp cuối kỳ đang chờ xác nhận, cũ nhất lên trước">
      <>
        {!isLecturer && (
          <Alert severity="info" sx={{ mb: 2 }}>
            Chỉ giảng viên của lớp được xác nhận hoặc từ chối. Bạn đang xem ở chế độ theo dõi.
          </Alert>
        )}

        {(() => {
          const totalPending = Number(result?.totalCount ?? items.length)
          const countByClass = new Map()
          for (const item of items) {
            const key = item.classId || item.classCode
            if (!key) continue
            const current = countByClass.get(key) || { classId: item.classId, classCode: item.classCode || 'Lớp', count: 0 }
            current.count += 1
            countByClass.set(key, current)
          }
          const topClass = [...countByClass.values()].sort((a, b) => b.count - a.count)[0] || null
          const oldestSubmission = items[0] || null

          return (
            <SummaryStatCards
              items={[
                {
                  label: 'Bài chờ xác nhận',
                  value: totalPending.toLocaleString('vi-VN'),
                  hint: classId ? 'Đang lọc theo lớp · bấm để xem tất cả' : 'Tổng số bài đang chờ duyệt',
                  color: totalPending > 0 ? '#8F5212' : 'text.primary',
                  active: !classId && totalPending > 0,
                  onClick: classId
                    ? () => {
                        const next = new URLSearchParams(params)
                        next.delete('classId')
                        setParams(next, { replace: true })
                        setPage(1)
                      }
                    : undefined,
                },
                {
                  label: 'Lớp nhiều bài chờ nhất',
                  value: topClass ? topClass.classCode : 'Không có',
                  hint: topClass ? `${topClass.count} bài chờ · bấm để lọc nhanh` : 'Hiện không có lớp nào tồn bài',
                  color: topClass ? '#245B8E' : 'text.secondary',
                  active: Boolean(topClass && topClass.classId && classId === topClass.classId),
                  onClick: topClass?.classId
                    ? () => {
                        const next = new URLSearchParams(params)
                        next.set('classId', topClass.classId)
                        setParams(next, { replace: true })
                        setPage(1)
                      }
                    : undefined,
                },
                {
                  label: 'Bài nộp cũ nhất cần duyệt',
                  value: oldestSubmission ? (oldestSubmission.teamName || oldestSubmission.title || '—') : 'Không có',
                  hint: oldestSubmission
                    ? `${oldestSubmission.classCode ? `${oldestSubmission.classCode} · ` : ''}Nộp ${formatDateTime(oldestSubmission.finalSubmittedAt)}`
                    : 'Chưa có bài nộp mới',
                  color: oldestSubmission ? '#1F5E40' : 'text.secondary',
                  onClick: oldestSubmission ? () => openDetail(oldestSubmission) : undefined,
                },
              ]}
            />
          )
        })()}
        <Paper variant="outlined" sx={{ p: 2, mb: 2, borderColor: 'divider', display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
          <Box
            component="form"
            onSubmit={(event) => {
              event.preventDefault()
              setSearch(searchInput.trim())
              setPage(1)
            }}
            sx={{ flexGrow: 1, minWidth: 240 }}
          >
            <TextField
              size="small"
              fullWidth
              placeholder="Tìm tên đề tài, tên nhóm..."
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>
                  ),
                },
              }}
            />
          </Box>
          <TextField
            select
            size="small"
            label="Lớp"
            value={classes.some((row) => row.classId === classId) ? classId : ''}
            onChange={(event) => {
              const next = new URLSearchParams(params)
              if (event.target.value) next.set('classId', event.target.value)
              else next.delete('classId')
              setParams(next, { replace: true })
              setPage(1)
            }}
            slotProps={{
              inputLabel: { shrink: true },
              select: {
                displayEmpty: true,
                MenuProps: {
                  disableScrollLock: true,
                  anchorOrigin: { vertical: 'bottom', horizontal: 'left' },
                  transformOrigin: { vertical: 'top', horizontal: 'left' },
                  PaperProps: { sx: { mt: 0.5, maxHeight: 280, maxWidth: 280 } },
                },
              },
            }}
            sx={{ minWidth: 205 }}
          >
            <MenuItem value="">{isLecturer ? 'Tất cả lớp phụ trách' : 'Tất cả lớp'}</MenuItem>
            {classes.map((classItem) => (
              <MenuItem key={classItem.classId} value={classItem.classId}>
                {classItem.classCode}{classItem.semesterCode ? ` · ${classItem.semesterCode}` : ''}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Sắp xếp"
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value)}
            sx={{ minWidth: 175 }}
          >
            <MenuItem value="oldest">Cũ nhất trước</MenuItem>
            <MenuItem value="newest">Mới nhất trước</MenuItem>
            <MenuItem value="title">Tên đề tài (A–Z)</MenuItem>
            <MenuItem value="class">Lớp (A–Z)</MenuItem>
          </TextField>
        </Paper>

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        {loading ? (
          <Box sx={{ py: 6, display: 'flex', justifyContent: 'center' }}><CircularProgress size={28} /></Box>
        ) : items.length === 0 ? (
          <Paper variant="outlined" sx={{ py: 6, borderColor: 'divider', textAlign: 'center' }}>
            <Typography color="text.secondary">Không có bài nộp nào đang chờ xác nhận.</Typography>
          </Paper>
        ) : (
          <>
            <Typography sx={{ fontWeight: 800, color: 'text.primary', mb: 1 }}>
              {result?.totalCount || items.length} bài chờ xác nhận
            </Typography>
            <Paper variant="outlined" sx={{ borderColor: 'divider', borderRadius: 2.5, overflow: 'hidden' }}>
              {items.map((submission) => (
                <Box
                  key={submission.projectId}
                  onClick={() => openDetail(submission)}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 2,
                    px: 2.5,
                    py: 2,
                    cursor: 'pointer',
                    borderBottom: '1px solid #eef0f5',
                    '&:last-of-type': { borderBottom: 0 },
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                >
                  <Box sx={{ width: 44, height: 44, borderRadius: 2, bgcolor: '#eef4ff', color: '#1F3A5F', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <SubmissionIcon />
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 800, color: 'text.primary', fontSize: 16 }} noWrap>{submission.title}</Typography>
                    <Typography variant="body2" color="text.secondary" noWrap>
                      {submission.teamName || '—'} · Lớp {submission.classCode || '—'}
                      {submission.leaderName ? ` · Trưởng nhóm ${submission.leaderName}` : ''}
                    </Typography>
                  </Box>
                  <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                    <Chip label="Chờ xác nhận" size="small" sx={{ bgcolor: '#fef3c7', color: '#b45309', fontWeight: 700 }} />
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5, whiteSpace: 'nowrap' }}>
                      Nộp {formatDateTime(submission.finalSubmittedAt)}
                    </Typography>
                  </Box>
                  <ChevronRightIcon sx={{ color: '#cbd5e1' }} />
                </Box>
              ))}
            </Paper>
          </>
        )}

        <TablePagination
          component="div"
          count={result?.totalCount || 0}
          page={Math.min(page - 1, Math.max(0, Math.ceil((result?.totalCount || 0) / PAGE_SIZE) - 1))}
          onPageChange={(_, nextPage) => setPage(nextPage + 1)}
          rowsPerPage={PAGE_SIZE}
          rowsPerPageOptions={[PAGE_SIZE]}
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
        />
      </>

      <Dialog
        open={Boolean(dialog)}
        onClose={() => !deciding && setDialog(null)}
        fullWidth
        maxWidth="sm"
        slotProps={{ paper: { sx: { borderRadius: 3 } } }}
      >
        <DialogTitle sx={{ pb: 1 }}>
          <Chip label="Chờ xác nhận" size="small" sx={{ bgcolor: '#fef3c7', color: '#b45309', fontWeight: 700, mb: 1 }} />
          <Typography sx={{ fontWeight: 800, fontSize: 20, color: 'text.primary', lineHeight: 1.3 }}>{dialog?.submission.title}</Typography>
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1 }}>
            <InfoBox label="Nhóm" value={dialog?.submission.teamName} />
            <InfoBox label="Lớp" value={dialog?.submission.classCode} />
            <InfoBox label="Trưởng nhóm" value={dialog?.submission.leaderName} />
            <InfoBox label="Nộp lúc" value={formatDateTime(dialog?.submission.finalSubmittedAt)} />
          </Box>

          {dialog?.submission.reportUrl ? (
            <Box sx={{ mt: 2, p: 2, borderRadius: 2, border: '1px solid #bfdbfe', bgcolor: '#eff6ff', display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <PdfIcon sx={{ color: '#dc2626', fontSize: 36 }} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography sx={{ fontWeight: 800, color: 'text.primary' }}>Báo cáo cuối kỳ</Typography>
                <Typography variant="body2" color="text.secondary">File PDF nhóm đã nộp</Typography>
              </Box>
              <Button
                variant="contained"
                href={dialog.submission.reportUrl}
                target="_blank"
                rel="noopener noreferrer"
                endIcon={<OpenIcon sx={{ fontSize: 16 }} />}
                sx={{ textTransform: 'none', fontWeight: 700, boxShadow: 'none', bgcolor: '#1F3A5F', flexShrink: 0 }}
              >
                Mở báo cáo
              </Button>
            </Box>
          ) : (
            <Alert severity="warning" sx={{ mt: 2 }}>Nhóm chưa có file báo cáo PDF.</Alert>
          )}

          {EXTRA_LINKS.some(({ key }) => dialog?.submission[key]) && (
            <Box sx={{ mt: 1.5, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              {EXTRA_LINKS.filter(({ key }) => dialog?.submission[key]).map(({ key, label }) => (
                <Button
                  key={key}
                  size="small"
                  variant="outlined"
                  component={Link}
                  href={dialog.submission[key]}
                  target="_blank"
                  rel="noopener noreferrer"
                  endIcon={<OpenIcon sx={{ fontSize: 14 }} />}
                  sx={{ textTransform: 'none', fontWeight: 600, borderRadius: 999 }}
                >
                  {label}
                </Button>
              ))}
            </Box>
          )}

          {isLecturer && (
            <TextField
              label="Nhận xét (bắt buộc khi từ chối)"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              multiline
              minRows={3}
              fullWidth
              slotProps={{ htmlInput: { maxLength: 500 } }}
              helperText={`${comment.length}/500 ký tự`}
              sx={{ mt: 2.5 }}
            />
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
          <Button onClick={() => setDialog(null)} disabled={deciding} sx={{ mr: 'auto', textTransform: 'none', color: 'text.secondary' }}>
            Đóng
          </Button>
          {isLecturer && (
            <>
              <Button
                variant="outlined"
                color="error"
                startIcon={<ReturnIcon />}
                onClick={() => decide('reject')}
                disabled={deciding || !comment.trim()}
                sx={{ textTransform: 'none', fontWeight: 700 }}
              >
                Từ chối
              </Button>
              <Button
                variant="contained"
                color="success"
                startIcon={deciding ? <CircularProgress size={16} color="inherit" /> : <ApproveIcon />}
                onClick={() => decide('approve')}
                disabled={deciding}
                sx={{ textTransform: 'none', fontWeight: 700, boxShadow: 'none' }}
              >
                Xác nhận
              </Button>
            </>
          )}
        </DialogActions>
      </Dialog>

      <Snackbar
        open={toast.open}
        autoHideDuration={5000}
        onClose={() => setToast((current) => ({ ...current, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert severity={toast.severity} onClose={() => setToast((current) => ({ ...current, open: false }))} sx={{ width: '100%' }}>
          {toast.message}
        </Alert>
      </Snackbar>
    </PortalLayout>
  )
}
