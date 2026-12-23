import { useState, useEffect, useCallback, useMemo } from 'react'
import DotStatus from '../../components/common/DotStatus'
import { useTableSort } from '../../hooks/useTableSort'
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  Paper,
  Snackbar,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  MenuItem,
  TextField,
  Typography,
  CircularProgress,
  Tooltip,
} from '@mui/material'
import {
  Add as AddIcon,
  Search as SearchIcon,
  Edit as EditIcon,
  DeleteOutlined as DeleteIcon,
  MenuBook as CourseIcon,
} from '@mui/icons-material'
import { academicService } from '../../services/academicService'
import { inventoryService } from '../../services/inventoryService'
import FieldGuideToggle from '../../components/common/FieldGuideToggle'

/**
 * CourseManager Component: Quản lý danh mục môn học (Admin / Lab Staff)
 * Gắn các API:
 * - GET /api/courses
 * - POST /api/courses
 * - GET /api/courses/{id}
 * - PUT /api/courses/{id}
 * - DELETE /api/courses/{id}
 */
export default function CourseManager() {
  const [courses, setCourses] = useState([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')

  // State Modal Thêm / Sửa môn học
  const [openModal, setOpenModal] = useState(false)
  const [showFieldHints, setShowFieldHints] = useState(false)
  const [modalMode, setModalMode] = useState('create') // 'create' | 'edit'
  const [selectedCourseId, setSelectedCourseId] = useState(null)
  const [form, setForm] = useState({
    courseCode: '',
    courseName: '',
    credits: 3,
    description: '',
    isActive: true,
    roomId: '',
  })
  const [labs, setLabs] = useState([])
  const [formErrors, setFormErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)

  // State Dialog xác nhận xóa
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [courseToDelete, setCourseToDelete] = useState(null)

  // Toast
  const [toast, setToast] = useState({ open: false, message: '', severity: 'success' })
  const showToast = (message, severity = 'success') => setToast({ open: true, message, severity })

  const fetchCourses = useCallback(() => {
    setLoading(true)
    academicService
      .getCourses()
      .then((data) => {
        setCourses(data || [])
      })
      .catch((err) => {
        showToast(err.message, 'error')
      })
      .finally(() => {
        setLoading(false)
      })
  }, [])

  // Lab phụ trách môn: đề tài của môn chỉ mượn ở lab này
  useEffect(() => {
    let ignore = false
    inventoryService
      .getLabRooms()
      .then((list) => {
        if (!ignore) setLabs((list || []).filter((lab) => lab.status === 'Active'))
      })
      .catch(() => {
        if (!ignore) setLabs([])
      })
    return () => {
      ignore = true
    }
  }, [])

  const labLabel = (roomId) => {
    const lab = labs.find((item) => item.roomId === roomId)
    return lab ? `${lab.roomCode} · ${lab.roomName}` : ''
  }

  useEffect(() => {
    let ignore = false
    academicService
      .getCourses()
      .then((data) => {
        if (!ignore) setCourses(data || [])
      })
      .catch((err) => {
        if (!ignore) showToast(err.message, 'error')
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })
    return () => {
      ignore = true
    }
  }, [])

  // Mở modal tạo môn học mới
  const handleOpenCreate = () => {
    setModalMode('create')
    setSelectedCourseId(null)
    setForm({
      courseCode: '',
      courseName: '',
      credits: 3,
      description: '',
      isActive: true,
      roomId: '',
    })
    setFormErrors({})
    setOpenModal(true)
  }

  // Mở modal chỉnh sửa môn học
  const handleOpenEdit = async (course) => {
    setModalMode('edit')
    setSelectedCourseId(course.courseId)
    let target = course
    try {
      const detail = await academicService.getCourseById(course.courseId)
      if (detail) target = detail
    } catch {
      // fallback
    }
    setForm({
      courseCode: target.courseCode || course.courseCode,
      courseName: target.courseName || course.courseName,
      credits: target.credits || course.credits || 3,
      description: target.description || course.description || '',
      isActive: target.isActive !== undefined ? target.isActive : (course.isActive !== undefined ? course.isActive : true),
      roomId: target.roomId || course.roomId || '',
    })
    setFormErrors({})
    setOpenModal(true)
  }

  // Validate form
  const validateForm = () => {
    const errors = {}
    const code = form.courseCode.trim()
    const name = form.courseName.trim()
    const credits = Number(form.credits)
    if (modalMode === 'create') {
      if (!code) errors.courseCode = 'Mã môn học không được để trống'
      else if (code.length > 20) errors.courseCode = 'Mã môn học tối đa 20 ký tự'
    }
    if (!name) {
      errors.courseName = 'Tên môn học không được để trống'
    } else if (name.length > 100) {
      errors.courseName = 'Tên môn học tối đa 100 ký tự'
    }
    if (!form.credits || Number.isNaN(credits) || !Number.isInteger(credits) || credits < 1 || credits > 10) {
      errors.credits = 'Số tín chỉ phải là số nguyên từ 1 đến 10'
    }
    if (!form.roomId) {
      errors.roomId = 'Chọn lab phụ trách môn'
    }
    setFormErrors(errors)
    return Object.keys(errors).length === 0
  }

  // Lưu môn học (Tạo mới hoặc Sửa)
  const handleSaveCourse = async (e) => {
    e.preventDefault()
    if (!validateForm()) return

    setSubmitting(true)
    try {
      if (modalMode === 'create') {
        // POST /api/courses
        await academicService.createCourse({
          courseCode: form.courseCode.trim().toUpperCase(),
          courseName: form.courseName.trim(),
          credits: Number(form.credits),
          description: form.description.trim(),
          isActive: form.isActive,
          roomId: form.roomId,
        })
        showToast('Tạo môn học mới thành công!', 'success')
      } else {
        // PUT /api/courses/{id}
        await academicService.updateCourse(selectedCourseId, {
          courseName: form.courseName.trim(),
          credits: Number(form.credits),
          description: form.description.trim(),
          isActive: form.isActive,
          roomId: form.roomId,
        })
        showToast('Cập nhật thông tin môn học thành công!', 'success')
      }
      setOpenModal(false)
      fetchCourses()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setSubmitting(false)
    }
  }

  // Xóa môn học
  const handleConfirmDelete = async () => {
    if (!courseToDelete) return
    try {
      // DELETE /api/courses/{id}
      await academicService.deleteCourse(courseToDelete.courseId)
      showToast(`Đã xóa môn học ${courseToDelete.courseCode}`, 'success')
      setDeleteConfirmOpen(false)
      fetchCourses()
    } catch (err) {
      showToast(err.message, 'error')
    }
  }

  // Lọc theo từ khóa tìm kiếm
  const filteredCourses = useMemo(() => {
    const q = search.toLowerCase()
    return courses.filter((c) => (
      c.courseCode?.toLowerCase().includes(q) ||
      c.courseName?.toLowerCase().includes(q) ||
      c.description?.toLowerCase().includes(q)
    ))
  }, [courses, search])

  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(10)

  const courseSortAccessors = useMemo(() => ({
    courseCode: (c) => c.courseCode || '',
    courseName: (c) => c.courseName || '',
    credits: { get: (c) => c.credits ?? 0, type: 'number' },
    lab: (c) => (c.roomId ? labLabel(c.roomId) || '' : ''),
    status: (c) => (c.isActive === false ? '0' : '1'),
  }), [labLabel])
  const { sortedRows: sortedCourses, getSortProps: getCourseSortProps } = useTableSort(
    filteredCourses,
    courseSortAccessors,
    { onSortChange: () => setPage(0) }
  )

  const safePage = Math.min(page, Math.max(0, Math.ceil(sortedCourses.length / rowsPerPage) - 1))
  const pagedCourses = useMemo(
    () => sortedCourses.slice(safePage * rowsPerPage, safePage * rowsPerPage + rowsPerPage),
    [sortedCourses, safePage, rowsPerPage]
  )

  return (
    <Box>
      {/* Thanh công cụ tìm kiếm và Thêm môn học */}
      <Paper
        elevation={0}
        sx={{
          p: 2.5,
          mb: 3,
          bgcolor: 'background.paper',
          border: '1px solid #e4e6ef',
          borderRadius: 2,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexGrow: 1 }}>
          <TextField
            size="small"
            placeholder="Tìm theo mã môn, tên môn học..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{
              minWidth: { xs: '100%', sm: 300 },
              '& .MuiOutlinedInput-root': { borderRadius: 1.5, fontSize: 13 },
            }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon sx={{ color: '#81899a', fontSize: 18 }} />
                  </InputAdornment>
                ),
              },
            }}
          />
        </Box>

        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={handleOpenCreate}
          sx={{
            bgcolor: '#1e293b',
            color: '#ffffff',
            textTransform: 'none',
            fontWeight: 700,
            borderRadius: 2,
            fontSize: 13,
            boxShadow: 'none',
            px: 2.2,
            py: 0.9,
            '&:hover': { bgcolor: '#0f172a', boxShadow: 'none' },
          }}
        >
          Thêm môn học
        </Button>
      </Paper>

      {/* Bảng danh sách môn học */}
      <Paper
        elevation={0}
        sx={{
          bgcolor: 'background.paper',
          border: '1px solid #e4e6ef',
          borderRadius: 2,
          overflow: 'hidden',
        }}
      >
        <TableContainer>
          <Table sx={{ minWidth: 650 }}>
            <TableHead sx={{ bgcolor: 'action.hover' }}>
              <TableRow>
                <TableCell sx={{ fontWeight: 800, fontSize: 11, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                  <TableSortLabel {...getCourseSortProps('courseCode')}>MÃ MÔN</TableSortLabel>
                </TableCell>
                <TableCell sx={{ fontWeight: 800, fontSize: 11, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                  <TableSortLabel {...getCourseSortProps('courseName')}>TÊN MÔN HỌC</TableSortLabel>
                </TableCell>
                <TableCell sx={{ fontWeight: 800, fontSize: 11, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                  <TableSortLabel {...getCourseSortProps('credits', 'desc')}>TÍN CHỈ</TableSortLabel>
                </TableCell>
                <TableCell sx={{ fontWeight: 800, fontSize: 11, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                  <TableSortLabel {...getCourseSortProps('lab')}>LAB</TableSortLabel>
                </TableCell>
                <TableCell sx={{ fontWeight: 800, fontSize: 11, color: 'text.secondary', whiteSpace: 'nowrap' }}>MÔ TẢ CHI TIẾT</TableCell>
                <TableCell sx={{ fontWeight: 800, fontSize: 11, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                  <TableSortLabel {...getCourseSortProps('status')}>TRẠNG THÁI</TableSortLabel>
                </TableCell>
                <TableCell align="right" sx={{ fontWeight: 800, fontSize: 11, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                  THAO TÁC
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 6 }}>
                    <CircularProgress size={30} sx={{ color: '#1F3A5F' }} />
                    <Typography variant="body2" sx={{ mt: 1, color: '#6b7280' }}>
                      Đang tải danh sách môn học...
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : filteredCourses.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 6 }}>
                    <CourseIcon sx={{ fontSize: 40, color: '#c2c6d6', mb: 1 }} />
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'text.primary' }}>
                      Không có môn học nào
                    </Typography>
                    <Typography variant="caption" sx={{ color: '#6b7280' }}>
                      Bấm nút "Thêm môn học" để tạo mới môn học vào hệ thống
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                pagedCourses.map((c) => (
                  <TableRow key={c.courseId || c.courseCode} hover>
                    <TableCell sx={{ fontWeight: 800, fontSize: 12, whiteSpace: 'nowrap', color: (t) => (t.palette.mode === 'dark' ? '#93c5fd' : '#1f3a5f') }}>
                      {c.courseCode}
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: 13, color: 'text.primary' }}>
                      {c.courseName}
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 12, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                      {c.credits} TC
                    </TableCell>
                    <TableCell sx={{ fontSize: 12, fontWeight: 600, color: c.roomId ? 'text.primary' : 'error.main' }}>
                      {c.roomId ? labLabel(c.roomId) || '—' : 'Chưa gắn lab'}
                    </TableCell>
                    <TableCell sx={{ fontSize: 12, color: 'text.secondary', maxWidth: 280 }}>
                      {c.description || 'Chưa có mô tả'}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      <DotStatus
                        color={c.isActive ? 'success' : 'default'}
                        label={c.isActive ? 'Đang mở' : 'Tạm khóa'}
                      />
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Box sx={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: 0.5 }}>
                        <Tooltip title="Chỉnh sửa môn học">
                          <IconButton
                            size="small"
                            onClick={() => handleOpenEdit(c)}
                            sx={{ color: 'text.secondary', '&:hover': { color: '#1f3a5f', bgcolor: 'action.hover' } }}
                          >
                            <EditIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Xóa môn học">
                          <IconButton
                            size="small"
                            onClick={() => {
                              setCourseToDelete(c)
                              setDeleteConfirmOpen(true)
                            }}
                            sx={{ color: '#dc2626', '&:hover': { bgcolor: 'rgba(220, 38, 38, 0.08)' } }}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={sortedCourses.length}
          page={safePage}
          onPageChange={(_, nextPage) => setPage(nextPage)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(parseInt(e.target.value, 10))
            setPage(0)
          }}
          rowsPerPageOptions={[10, 20, 50]}
          labelRowsPerPage="Số dòng / trang:"
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
        />
      </Paper>

      {/* Modal Thêm / Chỉnh sửa môn học */}
      <Dialog open={openModal} onClose={() => !submitting && setOpenModal(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 800, fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <span>{modalMode === 'create' ? 'Tạo Môn Học Mới' : `Chỉnh Sửa Môn Học: ${form.courseCode}`}</span>
          <FieldGuideToggle show={showFieldHints} onToggle={() => setShowFieldHints((v) => !v)} />
        </DialogTitle>
        <Box component="form" onSubmit={handleSaveCourse} noValidate>
          <DialogContent dividers>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
                <TextField
                  label="Mã Môn Học *"
                  placeholder="VD: EE302"
                  size="small"
                  fullWidth
                  disabled={modalMode === 'edit'}
                  value={form.courseCode}
                  onChange={(e) => setForm({ ...form, courseCode: e.target.value })}
                  slotProps={{ htmlInput: { maxLength: 20 } }}
                  error={Boolean(formErrors.courseCode)}
                  helperText={formErrors.courseCode || (showFieldHints && modalMode === 'edit' ? 'Mã môn không thể thay đổi' : undefined)}
                />
                <TextField
                  label="Số Tín Chỉ *"
                  type="number"
                  size="small"
                  fullWidth
                  value={form.credits}
                  onChange={(e) => setForm({ ...form, credits: e.target.value })}
                  slotProps={{ htmlInput: { min: 1, max: 10, step: 1 } }}
                  error={Boolean(formErrors.credits)}
                  helperText={formErrors.credits}
                />
              </Box>

              <TextField
                label="Tên Môn Học *"
                placeholder="VD: Hệ Thống Nhúng & IoT"
                size="small"
                fullWidth
                value={form.courseName}
                onChange={(e) => setForm({ ...form, courseName: e.target.value })}
                slotProps={{ htmlInput: { maxLength: 100 } }}
                error={Boolean(formErrors.courseName)}
                helperText={formErrors.courseName}
              />

              <TextField
                select
                label="Lab phụ trách *"
                size="small"
                fullWidth
                value={form.roomId}
                onChange={(e) => setForm({ ...form, roomId: e.target.value })}
                error={Boolean(formErrors.roomId)}
                helperText={formErrors.roomId || (showFieldHints ? 'Đề tài của môn chỉ mượn và trả linh kiện ở lab này' : undefined)}
              >
                {labs.map((lab) => (
                  <MenuItem key={lab.roomId} value={lab.roomId}>
                    {lab.roomCode} · {lab.roomName}
                  </MenuItem>
                ))}
              </TextField>

              <TextField
                label="Mô Tả Nội Dung Môn Học"
                placeholder="Giới thiệu mục tiêu môn học, đề tài kit thực hành..."
                size="small"
                fullWidth
                multiline
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </Box>
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button onClick={() => setOpenModal(false)} disabled={submitting} sx={{ textTransform: 'none', color: '#6b7280' }}>
              Hủy
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={submitting}
              sx={{ bgcolor: '#1F3A5F', textTransform: 'none', fontWeight: 700 }}
            >
              {submitting ? 'Đang lưu...' : modalMode === 'create' ? 'Tạo môn học' : 'Lưu thay đổi'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Dialog Xác nhận Xóa môn học */}
      <Dialog open={deleteConfirmOpen} onClose={() => setDeleteConfirmOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800, fontSize: 16, color: '#ef4444' }}>Xác nhận xóa môn học?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ color: '#424754', fontSize: 13 }}>
            Bạn có chắc chắn muốn xóa môn học <strong>{courseToDelete?.courseCode} - {courseToDelete?.courseName}</strong>?
          </Typography>
          <Typography variant="caption" sx={{ color: '#6b7280', display: 'block', mt: 1 }}>
            Lưu ý: Môn học đang có lớp sử dụng sẽ không thể xóa (lỗi 409).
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
