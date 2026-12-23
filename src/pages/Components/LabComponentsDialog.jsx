import { useEffect, useMemo, useState } from 'react'
import {
  Alert, Autocomplete, Box, Button, CircularProgress, Collapse, DialogActions, DialogContent, DialogTitle,
  IconButton, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TextField, Tooltip, Typography,
} from '@mui/material'
import { Close as RemoveIcon } from '@mui/icons-material'
import TrackingTypeBadge from '../../components/common/TrackingTypeBadge'
import OriginDialog from '../../components/common/OriginDialog'
import FieldGuideToggle from '../../components/common/FieldGuideToggle'
import { extractErrorMessage } from '../../services/api'
import { inventoryService } from '../../services/inventoryService'
import { filterComponentsByText, getDisplayCode } from './componentHelpers'
import { suggestLabForCategory } from '../../utils/labSuggestion'

const headCellSx = { fontWeight: 700, color: 'text.secondary' }

/**
 * Danh sách linh kiện một lab được nhận. Phiếu nhập của lab chỉ nhập được các linh kiện này,
 * dự án của môn học ở lab cũng chỉ chọn được các linh kiện này.
 * - canEdit (COMPONENT_MANAGE): thêm, bỏ linh kiện; linh kiện lab còn hàng thì không bỏ được.
 */
export default function LabComponentsDialog({ room, canEdit, onClose, onSaved }) {
  const [rows, setRows] = useState([])
  const [catalog, setCatalog] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState([])
  const [dirty, setDirty] = useState(false)
  const [showGuide, setShowGuide] = useState(false)
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [dialogOpen, setDialogOpen] = useState(true)

  const closeWithAnimation = (callback) => {
    setDialogOpen(false)
    window.setTimeout(() => {
      callback()
    }, 280)
  }

  useEffect(() => {
    let active = true
    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const [list, components] = await Promise.all([
          inventoryService.getLabRoomComponents(room.roomId),
          canEdit ? inventoryService.getComponents() : Promise.resolve([]),
        ])
        if (!active) return
        setRows(list)
        setCatalog(components.filter((component) => component.isActive !== false))
      } catch (loadError) {
        if (active) setError(extractErrorMessage(loadError, 'Không thể tải danh sách linh kiện của lab.'))
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => { active = false }
  }, [room.roomId, canEdit])

  const labHint = (component) => suggestLabForCategory(catalog, component.categoryId)?.roomCode || ''

  const listedIds = useMemo(() => new Set(rows.map((row) => row.componentId)), [rows])
  const addable = useMemo(
    () => catalog.filter((component) => !listedIds.has(component.componentId)),
    [catalog, listedIds],
  )

  const keyword = search.trim().toLowerCase()
  const shown = rows.filter((row) => {
    if (!keyword) return true
    const text = `${row.componentName} ${row.shortCode || ''} ${row.componentCode} ${row.categoryName}`.toLowerCase()
    return text.includes(keyword)
  })

  const addPicked = () => {
    const added = picked.map((component) => ({
      componentId: component.componentId,
      componentCode: component.componentCode,
      shortCode: component.shortCode,
      componentName: component.componentName,
      categoryName: component.categoryName,
      trackingType: component.trackingType,
      unit: component.unit,
      quantityInLab: 0,
      isNew: true,
    }))
    setRows((current) => [...added, ...current])
    setPicked([])
    setDirty(true)
  }

  const removeRow = (componentId) => {
    setRows((current) => current.filter((row) => row.componentId !== componentId))
    setDirty(true)
  }

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      await inventoryService.updateLabRoomComponents(room.roomId, rows.map((row) => row.componentId))
      closeWithAnimation(() => onSaved(`Đã cập nhật danh sách linh kiện của ${room.roomCode}.`))
    } catch (saveError) {
      setError(extractErrorMessage(saveError, 'Không thể lưu danh sách linh kiện.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <OriginDialog open={dialogOpen} onClose={() => !saving && closeWithAnimation(onClose)} maxWidth="md">
      <DialogTitle sx={{ fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap', pb: 1.25 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <span>Linh kiện của lab · {room.roomCode} {room.roomName}</span>
          <Typography component="span" variant="caption" sx={{ px: 1, py: 0.25, borderRadius: 999, bgcolor: 'action.hover', color: 'text.secondary', fontWeight: 700 }}>
            {rows.length} linh kiện
          </Typography>
        </Box>
        <FieldGuideToggle show={showGuide} onToggle={() => setShowGuide((prev) => !prev)} />
      </DialogTitle>
      <DialogContent sx={{ pt: '8px !important' }}>
        {error && <Alert severity="error" sx={{ mb: 1.5 }}>{error}</Alert>}
        <Collapse in={showGuide} unmountOnExit>
          <Alert severity="info" sx={{ mb: 1.5 }}>
            Phiếu nhập kho của lab chỉ nhập được các linh kiện trong danh sách. Đề tài của môn học ở lab này cũng chỉ chọn được các linh kiện này,
            phần còn lại sinh viên ghi vào mục tự chuẩn bị.
          </Alert>
        </Collapse>

        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} alignItems={{ xs: 'stretch', md: 'center' }} sx={{ mb: 1.5 }}>
          {canEdit && (
            <Stack direction="row" spacing={1} sx={{ flex: 1.35, minWidth: 0 }}>
              <Autocomplete
                multiple
                size="small"
                limitTags={2}
                options={addable}
                value={picked}
                onChange={(event, value) => setPicked(value)}
                filterOptions={filterComponentsByText}
                getOptionLabel={(option) => `${option.componentName} · ${getDisplayCode(option)}`}
                isOptionEqualToValue={(option, value) => option.componentId === value.componentId}
                renderOption={(props, option) => {
                  const { key, ...rest } = props
                  return (
                    <Box component="li" key={key} {...rest} sx={{ display: 'block !important', py: 0.5 }}>
                      <Typography sx={{ fontSize: 13, fontWeight: 700 }}>{option.componentName}</Typography>
                      <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                        {getDisplayCode(option)} · {option.categoryName}
                        {option.roomCodes?.length ? ` · đang thuộc ${option.roomCodes.join(', ')}` : ' · chưa thuộc lab nào'}
                        {!option.roomCodes?.length && labHint(option) ? ` · nên vào ${labHint(option)}` : ''}
                      </Typography>
                    </Box>
                  )
                }}
                renderInput={(params) => <TextField {...params} label="Thêm linh kiện vào lab" placeholder="Tìm theo tên hoặc mã" />}
                noOptionsText="Không tìm thấy, hoặc linh kiện đã có trong lab này"
                sx={{ flex: 1, minWidth: 0 }}
                disabled={loading || saving}
              />
              <Button variant="outlined" size="small" onClick={addPicked} disabled={picked.length === 0 || saving} sx={{ textTransform: 'none', whiteSpace: 'nowrap', px: 2 }}>
                Thêm {picked.length > 0 ? picked.length : ''}
              </Button>
            </Stack>
          )}

          <TextField
            size="small"
            placeholder="Lọc trong danh sách..."
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(0)
            }}
            sx={{ flex: canEdit ? 0.85 : 1, minWidth: { xs: '100%', md: 210 } }}
          />
        </Stack>

        <TableContainer sx={{ maxHeight: '52vh' }}>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                {['Linh kiện', 'Mã', 'Loại', ''].map((head) => (
                  <TableCell key={head} sx={headCellSx}>{head}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {loading && (
                <TableRow><TableCell colSpan={4} align="center" sx={{ py: 4 }}><CircularProgress size={24} /></TableCell></TableRow>
              )}
              {!loading && shown.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map((row) => {
                const held = Number(row.quantityInLab || 0)
                return (
                  <TableRow key={row.componentId} hover sx={row.isNew ? { bgcolor: 'action.selected' } : undefined}>
                    <TableCell sx={{ fontWeight: 600 }}>
                      {row.componentName}
                      {row.isNew && <Typography component="span" sx={{ ml: 1, fontSize: 11, color: 'primary.main', fontWeight: 700 }}>mới thêm</Typography>}
                    </TableCell>
                    <TableCell sx={{ color: 'primary.main', fontWeight: 600 }}>{row.shortCode || row.componentCode}</TableCell>
                    <TableCell><TrackingTypeBadge type={row.trackingType} /></TableCell>
                    <TableCell align="right">
                      {canEdit && (
                        <Tooltip title={held > 0 ? 'Lab còn hàng nên chưa bỏ được' : 'Bỏ khỏi lab'}>
                          <span>
                            <IconButton size="small" onClick={() => removeRow(row.componentId)} disabled={held > 0 || saving}>
                              <RemoveIcon fontSize="small" />
                            </IconButton>
                          </span>
                        </Tooltip>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
              {!loading && shown.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                    {rows.length === 0 ? 'Lab chưa nhận linh kiện nào.' : 'Không có linh kiện phù hợp.'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
        {!loading && shown.length > 0 && (
          <TablePagination
            component="div"
            count={shown.length}
            page={Math.min(page, Math.max(0, Math.ceil(shown.length / rowsPerPage) - 1))}
            onPageChange={(_, nextPage) => setPage(nextPage)}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={(e) => {
              setRowsPerPage(parseInt(e.target.value, 10))
              setPage(0)
            }}
            rowsPerPageOptions={[10, 20, 50]}
            labelRowsPerPage="Số dòng:"
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
            sx={{ borderTop: '1px solid', borderColor: 'divider' }}
          />
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={() => closeWithAnimation(onClose)} disabled={saving}>Đóng</Button>
        {canEdit && (
          <Button variant="contained" onClick={save} disabled={saving || !dirty} sx={{ bgcolor: '#1F3A5F' }}>
            {saving ? 'Đang lưu...' : 'Lưu danh sách'}
          </Button>
        )}
      </DialogActions>
    </OriginDialog>
  )
}
