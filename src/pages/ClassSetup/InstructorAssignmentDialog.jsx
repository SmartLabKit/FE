import { useEffect, useState } from 'react'
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
  createFilterOptions,
} from '@mui/material'
import { academicService } from '../../services/academicService'
import { userService } from '../../services/userService'

const filterInstructors = createFilterOptions({
  trim: true,
  stringify: ({ name, code, email }) => `${name} ${code} ${email}`,
})

export default function InstructorAssignmentDialog({ classId, classCode, onClose, onAssigned }) {
  const [directory, setDirectory] = useState(null)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [instructor, setInstructor] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    let active = true
    userService.getInstructors()
      .then((options) => {
        if (active) setDirectory({ options, error: '' })
      })
      .catch((error) => {
        if (active) setDirectory({ options: [], error: error.message || 'Không thể tải danh sách giảng viên.' })
      })

    return () => { active = false }
  }, [loadAttempt])

  const retryLoad = () => {
    setDirectory(null)
    setLoadAttempt((attempt) => attempt + 1)
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!instructor || saving) return

    setSaving(true)
    setSaveError('')
    try {
      const assignment = await academicService.assignInstructor({
        classId,
        instructorCode: instructor.code,
        fullName: instructor.name,
        email: instructor.email,
        academicTitle: instructor.title,
      })
      onAssigned(assignment?.fullName || instructor.name)
    } catch (error) {
      setSaveError(error.message || 'Phân công giảng viên thất bại.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onClose={() => !saving && onClose()} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 800, fontSize: 16 }}>Phân công giảng viên</DialogTitle>
      <Box component="form" onSubmit={submit}>
        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            Chọn giảng viên phụ trách lớp <strong>{classCode}</strong>.
          </Typography>
          {directory?.error && (
            <Alert severity="error" sx={{ mb: 1.5 }} action={<Button color="inherit" size="small" onClick={retryLoad}>Thử lại</Button>}>
              {directory.error}
            </Alert>
          )}
          {saveError && <Alert severity="error" sx={{ mb: 1.5 }}>{saveError}</Alert>}
          <Autocomplete
            fullWidth
            size="small"
            options={directory?.options || []}
            loading={!directory}
            loadingText="Đang tải giảng viên..."
            noOptionsText="Không tìm thấy giảng viên"
            disabled={saving}
            value={instructor}
            onChange={(_, selected) => {
              setInstructor(selected)
              setSaveError('')
            }}
            getOptionKey={(option) => option.code}
            getOptionLabel={(option) => `${option.name} · ${option.code}`}
            isOptionEqualToValue={(option, value) => option.code === value.code}
            filterOptions={filterInstructors}
            renderInput={(params) => (
              <TextField {...params} label="Giảng viên" placeholder="Tìm theo tên, mã hoặc email" autoFocus />
            )}
          />
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={onClose} disabled={saving} sx={{ textTransform: 'none' }}>Hủy</Button>
          <Button type="submit" variant="contained" disabled={!instructor || saving} sx={{ textTransform: 'none', fontWeight: 700 }}>
            {saving ? 'Đang phân công...' : 'Xác nhận'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  )
}
