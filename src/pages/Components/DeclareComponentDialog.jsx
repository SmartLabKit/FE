import { useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material'
import { inventoryService } from '../../services/inventoryService'
import { extractErrorMessage } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { suggestLabForCategory } from '../../utils/labSuggestion'
import { findDuplicateSpecKeys, generateComponentShortCode, isYoutubeUrl, parseSpecsText } from './componentHelpers'
import { IMAGE_ACCEPT } from '../../utils/imageFile'
import FieldGuideToggle from '../../components/common/FieldGuideToggle'

const TRACKING_TYPES = [
  { value: 'CONSUMABLE', label: 'Tiêu hao (dùng một lần)' },
  { value: 'REUSABLE', label: 'Tái sử dụng (quản lý từng chiếc)' },
  { value: 'HIGH_VALUE', label: 'Giá trị cao (có Serial & Bảo hành)' },
]

const TWO_COLUMNS = { display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }

const isHttpUrl = (url) => /^https?:\/\/\S+\.\S+/i.test(url)

/** Lỗi đầu tiên của biểu mẫu, hợp lệ thì trả ''. Chỉ tên, danh mục, loại quản lý, đơn vị và tồn tối thiểu là bắt buộc. */
function validate(form) {
  const minStock = form.minStock.trim()
  const duplicates = findDuplicateSpecKeys(parseSpecsText(form.specifications))
  if (!form.componentName.trim()) return 'Nhập tên linh kiện.'
  if (!form.categoryId) return 'Chọn danh mục.'
  if (!form.trackingType) return 'Chọn loại quản lý.'
  if (!form.unit.trim()) return 'Nhập đơn vị tính.'
  if (!minStock) return 'Nhập tồn tối thiểu (0 nếu không cần giữ sẵn).'
  if (!/^\d+$/.test(minStock)) return 'Tồn tối thiểu phải là số nguyên từ 0.'
  if (!/^[A-Za-z0-9.-]*$/.test(form.shortCode.trim())) return 'Mã viết tắt chỉ gồm chữ không dấu, số, dấu chấm và gạch ngang.'
  if (duplicates.length > 0) return `Thông số bị trùng tên: ${duplicates.join(', ')}.`
  if (form.datasheetUrl.trim() && !isHttpUrl(form.datasheetUrl.trim())) return 'Đường dẫn datasheet phải bắt đầu bằng http:// hoặc https://.'
  if (form.youtubeUrl.trim() && !isYoutubeUrl(form.youtubeUrl.trim())) {
    return 'Đường dẫn YouTube không đúng định dạng (VD: https://www.youtube.com/watch?v=...).'
  }
  if (form.pdfGuideUrl.trim() && !isHttpUrl(form.pdfGuideUrl.trim())) return 'Link PDF hướng dẫn phải bắt đầu bằng http:// hoặc https://.'
  return ''
}

/** Tải ảnh, file datasheet và lưu hướng dẫn cho linh kiện vừa tạo; trả về danh sách lỗi, không dừng giữa chừng. */
async function saveExtras(id, name, form, images, datasheet) {
  const errors = []
  const run = async (action, message) => {
    try {
      await action()
    } catch (extraError) {
      errors.push(`${message}: ${extractErrorMessage(extraError, 'không rõ lỗi')}`)
    }
  }
  for (const file of images) await run(() => inventoryService.uploadComponentImage(id, file), `Ảnh ${file.name}`)
  if (datasheet) await run(() => inventoryService.uploadDatasheet(id, datasheet), `File ${datasheet.name}`)
  if (form.youtubeUrl.trim()) {
    const tutorial = {
      title: `Video hướng dẫn ${name} (YouTube)`,
      url: form.youtubeUrl.trim(),
      content: `Video YouTube hướng dẫn đấu nối và lập trình cho ${name}.`,
    }
    await run(() => inventoryService.createTutorial(id, tutorial), 'Link YouTube')
  }
  if (form.pdfGuideUrl.trim()) {
    const tutorial = {
      title: `Tài liệu PDF hướng dẫn ${name}`,
      url: form.pdfGuideUrl.trim(),
      content: `Tài liệu PDF hướng dẫn thực hành sử dụng ${name}.`,
    }
    await run(() => inventoryService.createTutorial(id, tutorial), 'Link PDF hướng dẫn')
  }
  return errors
}

/** Khai báo linh kiện có trong file phiếu nhập nhưng chưa có trong hệ thống, không rời phiếu đang lập. */
export default function DeclareComponentDialog({ row, categories, roomId, labRooms = [], catalog = [], onClose, onDeclared }) {
  const [form, setForm] = useState({
    componentName: row.componentName || '',
    shortCode: generateComponentShortCode(row.componentName || ''),
    categoryId: '',
    trackingType: '',
    unit: 'cái',
    minStock: '',
    manufacturer: '',
    description: '',
    specifications: '',
    datasheetUrl: '',
    youtubeUrl: '',
    pdfGuideUrl: '',
  })
  const { hasPermission } = useAuth()
  const canAddTutorial = hasPermission('TUTORIAL_MANAGE')
  const [manualShortCode, setManualShortCode] = useState(false)
  const [images, setImages] = useState([])
  const [datasheet, setDatasheet] = useState(null)
  const [saving, setSaving] = useState(false)
  const [showFieldHints, setShowFieldHints] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState(null)
  const [extraErrors, setExtraErrors] = useState([])

  // Thuộc lab: chọn sẵn theo gợi ý của danh mục, không có gợi ý thì lab của phiếu; người nhập sửa lại được
  const [pickedRoomIds, setPickedRoomIds] = useState(null)
  const receiptRoom = labRooms.find((room) => room.roomId === roomId)
  const suggestion = form.categoryId
    ? suggestLabForCategory(catalog, form.categoryId, undefined, receiptRoom?.roomCode)
    : null
  const suggestedRoom = suggestion ? labRooms.find((room) => room.roomCode === suggestion.roomCode) : null
  let defaultRoomIds = []
  if (suggestedRoom) defaultRoomIds = [suggestedRoom.roomId]
  else if (roomId) defaultRoomIds = [roomId]
  const roomIds = pickedRoomIds ?? defaultRoomIds
  const chosenCodes = labRooms.filter((room) => roomIds.includes(room.roomId)).map((room) => room.roomCode)
  const outsideReceipt = Boolean(receiptRoom) && roomIds.length > 0 && !roomIds.includes(roomId)

  const change = (event) => {
    const { name, value } = event.target
    if (name === 'shortCode') setManualShortCode(value.trim() !== '')
    setForm((current) => {
      const next = { ...current, [name]: value }
      if (!manualShortCode && (name === 'componentName' || name === 'categoryId')) {
        const category = categories.find((item) => item.id === next.categoryId)
        next.shortCode = generateComponentShortCode(next.componentName, category?.name || '')
      }
      return next
    })
    setError('')
  }

  const save = async () => {
    const invalid = validate(form) || (roomIds.length === 0 ? 'Chọn ít nhất 1 lab.' : '')
    if (invalid) return setError(invalid)

    setSaving(true)
    setError('')
    try {
      const name = form.componentName.trim()
      const saved = await inventoryService.createComponent({
        categoryId: form.categoryId,
        componentName: name,
        shortCode: form.shortCode.trim().toUpperCase() || null,
        manufacturer: form.manufacturer.trim() || null,
        description: form.description.trim() || null,
        datasheetUrl: form.datasheetUrl.trim() || null,
        trackingType: form.trackingType,
        unit: form.unit.trim(),
        minStock: Number(form.minStock),
        specs: parseSpecsText(form.specifications),
        roomIds,
      })
      const failed = await saveExtras(saved.componentId, name, form, images, datasheet)
      if (failed.length === 0) return onDeclared(saved)
      setCreated(saved)
      setExtraErrors(failed)
    } catch (saveError) {
      setError(extractErrorMessage(saveError, 'Không thể khai báo linh kiện.'))
    }
    setSaving(false)
  }

  const close = () => {
    if (saving) return
    if (created) onDeclared(created)
    else onClose()
  }

  const field = (name, label, props) => (
    <TextField fullWidth size="small" name={name} label={label} value={form[name]} onChange={change} {...props} />
  )

  return (
    <Dialog open onClose={(_event, reason) => reason !== 'backdropClick' && close()} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <span>Khai báo linh kiện mới</span>
        <FieldGuideToggle show={showFieldHints} onToggle={() => setShowFieldHints((v) => !v)} />
      </DialogTitle>
      <DialogContent dividers>
        {created ? (
          <Alert severity="warning">
            Đã khai báo {created.componentName}, nhưng chưa lưu được: {extraErrors.join('; ')}. Bạn bổ
            sung sau ở trang sửa linh kiện.
          </Alert>
        ) : (
          <Box sx={{ display: 'grid', gap: 2 }}>
            <Alert severity="info">
              Dòng #{row.rowNumber} trong file{row.componentCode ? ` (mã "${row.componentCode}")` : ''} chưa có trong hệ
              thống. Chỉ ô có dấu * là bắt buộc.
            </Alert>
            <Box sx={TWO_COLUMNS}>
              {field('componentName', 'Tên linh kiện', { required: true, slotProps: { htmlInput: { maxLength: 150 } } })}
              {field('categoryId', 'Danh mục', {
                required: true,
                select: true,
                children: categories.map((category) => (
                  <MenuItem key={category.id} value={category.id}>
                    {category.name}
                  </MenuItem>
                )),
              })}
              {field('trackingType', 'Loại quản lý', {
                required: true,
                select: true,
                helperText: showFieldHints ? 'Không đổi được sau khi khai báo.' : undefined,
                children: TRACKING_TYPES.map((type) => (
                  <MenuItem key={type.value} value={type.value}>
                    {type.label}
                  </MenuItem>
                )),
              })}
              {field('unit', 'Đơn vị tính', { required: true, slotProps: { htmlInput: { maxLength: 20 } } })}
              {field('minStock', 'Tồn tối thiểu', {
                required: true,
                helperText: showFieldHints ? 'Dưới mức này sẽ báo Sắp hết. Nhập 0 nếu không cần giữ sẵn.' : undefined,
              })}
            </Box>
            <TextField
              fullWidth
              size="small"
              select
              required
              label="Thuộc lab"
              value={roomIds}
              onChange={(event) => setPickedRoomIds(event.target.value)}
              slotProps={{ select: { multiple: true, renderValue: () => chosenCodes.join(', ') } }}
              helperText={
                showFieldHints
                  ? suggestion
                    ? `Gợi ý ${suggestion.roomCode}: ${suggestion.count} linh kiện cùng danh mục đang ở lab này. Linh kiện dùng chung (điện trở, dây) chọn nhiều lab.`
                    : 'Linh kiện dùng chung (điện trở, dây) chọn nhiều lab.'
                  : undefined
              }
            >
              {labRooms.map((room) => (
                <MenuItem key={room.roomId} value={room.roomId}>
                  {room.roomCode} · {room.roomName}
                </MenuItem>
              ))}
            </TextField>
            {outsideReceipt && (
              <Alert severity="warning">
                Linh kiện không thuộc {receiptRoom.roomCode} nên dòng này sẽ bị bỏ khỏi phiếu. Hãy lập phiếu cho {chosenCodes.join(', ')}.
              </Alert>
            )}

            <Typography sx={{ fontWeight: 700, color: '#334155' }}>Thông tin thêm (không bắt buộc)</Typography>
            <Box sx={TWO_COLUMNS}>
              {field('shortCode', 'Mã viết tắt', {
                helperText: showFieldHints ? 'Tự sinh từ tên, sửa được.' : undefined,
                slotProps: { htmlInput: { maxLength: 30 } },
              })}
              {field('manufacturer', 'Hãng sản xuất', { slotProps: { htmlInput: { maxLength: 100 } } })}
              {field('datasheetUrl', 'Đường dẫn datasheet', { placeholder: 'https://...' })}
              {field('description', 'Mô tả', { multiline: true, minRows: 2, slotProps: { htmlInput: { maxLength: 2000 } } })}
              {field('specifications', 'Thông số kỹ thuật', {
                multiline: true,
                minRows: 2,
                placeholder: 'Điện áp: 3.3V; Giao tiếp: I2C',
                helperText: showFieldHints ? 'Ghi "Tên: giá trị", cách nhau bằng dấu ; hoặc xuống dòng.' : undefined,
              })}
              {canAddTutorial && field('youtubeUrl', 'Đường dẫn YouTube hướng dẫn', { placeholder: 'https://www.youtube.com/watch?v=...' })}
              {canAddTutorial && field('pdfGuideUrl', 'Link PDF hướng dẫn', { placeholder: 'https://.../huong-dan.pdf' })}
              <Box>
                <Button component="label" variant="outlined" size="small" sx={{ textTransform: 'none', fontWeight: 600 }}>
                  Chọn ảnh linh kiện
                  <input
                    hidden
                    multiple
                    type="file"
                    accept={IMAGE_ACCEPT}
                    onChange={(event) => {
                      const files = [...(event.target.files || [])]
                      const invalid = files.find(
                        (f) => f.size === 0 || f.size > 5 * 1024 * 1024 || !/\.(jpe?g|png|webp)$/i.test(f.name) || !f.type.startsWith('image/')
                      )
                      if (invalid) {
                        setError('Chỉ nhận ảnh JPG, PNG hoặc WEBP (tối đa 5 MB).')
                        event.target.value = ''
                        return
                      }
                      setError('')
                      setImages(files)
                    }}
                  />
                </Button>
                <Typography sx={{ mt: 0.5, fontSize: 12, color: '#697386', wordBreak: 'break-word' }}>
                  {images.map((file) => file.name).join(', ') || 'Chưa chọn ảnh.'}
                </Typography>
              </Box>
              <Box>
                <Button component="label" variant="outlined" size="small" sx={{ textTransform: 'none', fontWeight: 600 }}>
                  Chọn file datasheet (PDF)
                  <input
                    hidden
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={(event) => {
                      const file = event.target.files?.[0] || null
                      if (file && (!/\.pdf$/i.test(file.name) || file.size === 0 || file.size > 10 * 1024 * 1024)) {
                        setError('Datasheet chỉ nhận file PDF (tối đa 10 MB).')
                        event.target.value = ''
                        return
                      }
                      setError('')
                      setDatasheet(file)
                    }}
                  />
                </Button>
                <Typography sx={{ mt: 0.5, fontSize: 12, color: '#697386', wordBreak: 'break-word' }}>
                  {datasheet?.name || 'Chưa chọn file.'}
                </Typography>
              </Box>
            </Box>
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ gap: 1 }}>
        {error && (
          <Alert severity="error" sx={{ flex: 1, py: 0 }}>
            {error}
          </Alert>
        )}
        <Button onClick={close} disabled={saving} sx={{ textTransform: 'none' }}>
          Đóng
        </Button>
        {!created && (
          <Button variant="contained" onClick={save} disabled={saving} sx={{ textTransform: 'none', fontWeight: 700 }}>
            {saving ? 'Đang lưu…' : 'Khai báo'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  )
}
