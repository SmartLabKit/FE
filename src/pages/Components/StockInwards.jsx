import { useEffect, useMemo, useRef, useState } from 'react'
import VietnameseDateField from '../../components/common/VietnameseDateField'
import {
  Add as AddIcon,
  ArrowBack as BackIcon,
  CancelOutlined as CancelIcon,
  CardGiftcard as GiftIcon,
  CloudUpload as UploadIcon,
  Delete as DeleteIcon,
  Download as DownloadIcon,
  FilterList as FilterIcon,
  InfoOutlined as InfoIcon,
} from '@mui/icons-material'
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Grid,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import PortalLayout from '../../components/layout/PortalLayout'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import FieldGuideToggle from '../../components/common/FieldGuideToggle'
import { inventoryService } from '../../services/inventoryService'
import { extractErrorMessage } from '../../services/api'
import {
  formatVietnamDate,
  getDefaultWarrantyDateVn,
  getVietnamDateInputValue,
  isValidYmdDate,
  toReceiptReceivedAtIso,
  toSafeInvoiceDateIso,
  toSafeWarrantyDateIso,
} from '../../utils/dateFormatting'
import {
  downloadStockReceiptTemplate,
  parseStockReceiptExcel,
} from '../../utils/excelHelper'
import {
  getComponentLatestPrice,
  getComponentShortCode,
  getDisplayCode,
  normalizeSearchText,
} from './componentHelpers'
import DeclareComponentDialog from './DeclareComponentDialog'
import { INVOICE_ACCEPT, invoiceFileError } from './invoiceFile'
import { findReceiptComponent, hasDifferentName } from './receiptCheck'
import { labLabel } from '../../utils/labLabel'
import { trackingTypeLabel } from '../../utils/trackingTypeLabel'

const MAX_DROPDOWN_OPTIONS = 50

// Bề rộng cột của bảng dòng hàng, giữ gọn để vừa màn hình desktop 1280px không cắt cột Tủ cất
const LINE_COLUMNS = [
  { head: 'Linh kiện', width: '24%' },
  { head: 'Số lượng', width: '10%' },
  { head: 'Đơn giá (VNĐ) & Cho tặng', width: '19%' },
  { head: 'Thành tiền', width: '13%' },
  { head: 'Tủ cất', width: '18%' },
  { head: 'Thông tin máy (Serial / Version / Bảo hành)', width: '22%' },
  { head: '', width: '48px' },
]

const newLine = () => ({
  key: `${Date.now()}-${Math.random()}`,
  componentId: '',
  quantity: '1',
  unitPrice: '',
  isGift: false,
  cabinetId: '',
  serialsText: '',
  version: '1.0',
  warrantyExpiresAt: getDefaultWarrantyDateVn(1),
  importError: '',
  importRow: null,
})

// Dòng hàng chuyển sang phiếu của lab khác (giữ số lượng, giá, serial như trong file)
const carryLineOf = (row, componentId) => ({
  componentId,
  quantity: Number.isInteger(Number(row.quantity)) && Number(row.quantity) > 0 ? String(Number(row.quantity)) : '1',
  unitPrice: row.isGift ? '0' : String(row.unitPrice ?? ''),
  isGift: Boolean(row.isGift),
  serialsText: row.serialsText || '',
  version: row.version || '1.0',
  warrantyExpiresAt: row.warrantyExpiresAt || getDefaultWarrantyDateVn(1),
})

const sameImportRow = (a, b) =>
  normalizeSearchText(a.componentCode) === normalizeSearchText(b.componentCode) &&
  normalizeSearchText(a.componentName) === normalizeSearchText(b.componentName)

// Hai dòng "trùng" khi cùng linh kiện và cùng tủ
const lineKeyOf = (line) => `${line.componentId}|${line.cabinetId}`

const splitSerials = (text) =>
  String(text || '')
    .split(/\n+/)
    .map((serial) => serial.trim())
    .filter(Boolean)

const samePrice = (a, b) => Boolean(a.isGift) === Boolean(b.isGift) && Number(a.unitPrice || 0) === Number(b.unitPrice || 0)

const sameSerials = (a, b) => {
  const left = splitSerials(a.serialsText).map((serial) => serial.toLowerCase()).sort().join('|')
  const right = splitSerials(b.serialsText).map((serial) => serial.toLowerCase()).sort().join('|')
  return left === right
}

const sameLineContent = (a, b) => Number(a.quantity) === Number(b.quantity) && samePrice(a, b) && sameSerials(a, b)

const missingMachineInfo = (row) => {
  const warnings = []
  if (!row.warrantyExpiresAt) warnings.push(`Dòng #${row.rowNumber}: thiếu ngày "Bảo hành đến" cho thiết bị giá trị cao`)
  if (!row.version) warnings.push(`Dòng #${row.rowNumber}: thiếu Version cho thiết bị giá trị cao`)
  return warnings
}

const notFoundWarning = (row) =>
  `Dòng #${row.rowNumber}: không tìm thấy linh kiện "${row.componentCode || row.componentName}"`

const lineArray = (receipt) => receipt?.items || receipt?.lines || receipt?.receiptLines || []
const serialList = (value) => (Array.isArray(value) ? value : [])

// Chặn nhập các ký tự âm, thập phân, ký hiệu khoa học vào ô số nguyên dương
const blockNonIntegerKey = (event) => {
  if (['-', '+', 'e', 'E', '.', ','].includes(event.key)) {
    event.preventDefault()
  }
}

export default function StockInwards() {
  const navigate = useNavigate()
  const location = useLocation()
  // Mở từ kiểm kê: thiết bị tìm thấy trong tủ mà chưa từng nhập kho, điền sẵn phiếu nhập cho đúng con đó
  const fromAudit = location.state?.fromAudit || null
  const [searchParams] = useSearchParams()
  const editId = searchParams.get('edit')
  const carryKey = searchParams.get('carry')
  const [components, setComponents] = useState([])
  const [confirmRequest, setConfirmRequest] = useState(null)
  const [categories, setCategories] = useState([])
  const [cabinets, setCabinets] = useState([])
  const [labRooms, setLabRooms] = useState([])
  const [roomId, setRoomId] = useState('')
  const [apiSuppliers, setApiSuppliers] = useState([])
  const [categoryFilter, setCategoryFilter] = useState('')
  const [supplier, setSupplier] = useState('')
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [receivedAt, setReceivedAt] = useState(() => getVietnamDateInputValue())
  const [invoiceDate, setInvoiceDate] = useState('')
  const [note, setNote] = useState('')
  const [showFieldHints, setShowFieldHints] = useState(false)
  const [invoiceFile, setInvoiceFile] = useState(null)
  const [invoiceError, setInvoiceError] = useState('')
  const invoiceInputRef = useRef(null)
  const excelInputRef = useRef(null)
  const [lines, setLines] = useState([newLine()])
  const [linesPage, setLinesPage] = useState(0)
  const [linesRowsPerPage, setLinesRowsPerPage] = useState(10)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [lineErrors, setLineErrors] = useState({})
  const [excelNotice, setExcelNotice] = useState(null)
  const [pendingImport, setPendingImport] = useState(null)
  const [declareRow, setDeclareRow] = useState(null)
  // Dòng thuộc lab khác bị bỏ khỏi phiếu này, chờ lập phiếu cho đúng lab: { [roomCode]: carryLine[] }
  const [carryOver, setCarryOver] = useState({})
  // Phiếu này mở từ nút "Lập phiếu cho LAB-0x" của phiếu khác: lưu xong báo về phiếu đó rồi đóng tab
  const [carryFrom, setCarryFrom] = useState(null)
  const [carryDone, setCarryDone] = useState([])
  const [carryAdd, setCarryAdd] = useState(null)

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined
    const channel = new BroadcastChannel('stock-carry')
    channel.onmessage = (event) => {
      const data = event.data || {}
      if (data.type === 'add') {
        // Tab phiếu của lab kia đang mở: nhận thêm dòng vừa chuyển sang
        if (!data.component || !Array.isArray(data.lines)) return
        setCarryAdd({ roomCode: data.roomCode, component: data.component, lines: data.lines })
        return
      }
      if (data.type !== 'saved') return
      setCarryDone((current) => [...current, `Đã lưu phiếu ${data.receiptCode || ''} cho ${data.roomCode} (${data.lineCount} dòng).`])
      // Chỉ khi phiếu lab kia đã lưu mới bỏ nút; bấm Hủy hay đóng tab thì nút vẫn còn để mở lại
      setCarryOver((current) => {
        const next = { ...current }
        delete next[data.roomCode]
        return next
      })
    }
    return () => channel.close()
  }, [])
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [initialLoading, setInitialLoading] = useState(true)

  const todayVn = getVietnamDateInputValue()

  const componentMap = useMemo(
    () => new Map(components.map((item) => [item.componentId, item])),
    [components]
  )

  const activeCabinets = useMemo(
    () => cabinets.filter((cabinet) => (cabinet.status ? cabinet.status === 'Active' : cabinet.isActive !== false)),
    [cabinets]
  )

  // Lab nhận hàng: chỉ các lab đang hoạt động và có ít nhất một tủ đang dùng
  const receivingLabs = useMemo(
    () =>
      labRooms
        .filter((room) => (room.status ? room.status === 'Active' : true))
        .filter((room) => activeCabinets.some((cabinet) => cabinet.roomId === room.roomId))
        .sort((a, b) => String(a.roomCode).localeCompare(String(b.roomCode), 'vi')),
    [labRooms, activeCabinets]
  )

  // Tủ của lab nhận hàng: ô "Tủ cất" ở mỗi dòng chỉ chọn trong danh sách này
  const roomCabinets = useMemo(
    () => activeCabinets.filter((cabinet) => cabinet.roomId === roomId),
    [activeCabinets, roomId]
  )

  // Tủ cho một linh kiện trong lab: tủ dành cho đúng loại linh kiện (tiêu hao / dùng lại / giá trị cao),
  // không có thì tủ không gắn loại, lab chỉ có 1 tủ thì lấy tủ đó
  const cabinetFor = (labCabinets, comp) => {
    if (comp) {
      const typed = labCabinets.find((cabinet) => cabinet.trackingType === comp.trackingType)
      if (typed) return typed.cabinetId
      const untyped = labCabinets.filter((cabinet) => !cabinet.trackingType)
      if (untyped.length === 1) return untyped[0].cabinetId
    }
    if (labCabinets.length === 1) return labCabinets[0].cabinetId
    return ''
  }

  // Tủ chọn được cho một dòng: chỉ tủ cùng loại với linh kiện (hoặc tủ không gắn loại)
  const cabinetOptionsFor = (comp) => {
    if (!comp) return roomCabinets
    return roomCabinets.filter((cabinet) => !cabinet.trackingType || cabinet.trackingType === comp.trackingType)
  }

  // Tủ tự điền cho dòng mới: lab chỉ có 1 tủ thì lấy tủ đó, không thì lấy tủ của dòng ngay trên
  const defaultCabinetId = (currentLines) => {
    if (roomCabinets.length === 1) return roomCabinets[0].cabinetId
    const last = [...currentLines].reverse().find((line) => line.cabinetId)
    return last ? last.cabinetId : ''
  }

  const handleRoomChange = (nextRoomId) => {
    setRoomId(nextRoomId)
    const nextCabinets = activeCabinets.filter((cabinet) => cabinet.roomId === nextRoomId)
    const nextCode = labRooms.find((room) => room.roomId === nextRoomId)?.roomCode || ''
    setLines((current) =>
      current.map((line) => {
        const component = componentMap.get(line.componentId)
        if (component && !(component.roomCodes || []).includes(nextCode)) {
          return {
            ...line,
            componentId: '',
            cabinetId: '',
            importError: `${nextCode} không nhận ${component.componentName}, chọn linh kiện khác`,
          }
        }
        return { ...line, cabinetId: cabinetFor(nextCabinets, component) }
      })
    )
  }

  // Danh mục linh kiện dùng cho bộ lọc thu hẹp danh sách chọn linh kiện
  const categoryOptions = useMemo(() => {
    const map = new Map()
    categories.forEach((c) => {
      const id = c.categoryId || c.id
      const name = c.categoryName || c.name
      if (id && name) map.set(id, name)
    })
    components.forEach((c) => {
      const id = c.categoryId || c.CategoryId
      const name = c.categoryName
      if (id && name && !map.has(id)) map.set(id, name)
    })
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
  }, [categories, components])

  // Danh sách linh kiện sau khi lọc theo danh mục (không load scroll toàn bộ hàng ngàn linh kiện)
  // Lab chỉ nhận các linh kiện trong danh sách của lab (trang Phòng lab → Linh kiện)
  const receivingLabCode = labRooms.find((room) => room.roomId === roomId)?.roomCode || ''
  const labComponents = useMemo(() => {
    if (!roomId) return components
    return components.filter((c) => (c.roomCodes || []).includes(receivingLabCode))
  }, [components, roomId, receivingLabCode])

  const filteredComponentsByCategory = useMemo(() => {
    if (!categoryFilter) return labComponents
    return labComponents.filter(
      (c) => (c.categoryId || c.CategoryId) === categoryFilter || c.categoryName === categoryFilter
    )
  }, [labComponents, categoryFilter])

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const [componentList, cabinetList, categoryList, receiptList, roomList] = await Promise.all([
          inventoryService.getComponents(),
          inventoryService.getCabinets({ size: 100 }),
          inventoryService.getCategories().catch(() => []),
          inventoryService.getStockReceipts().catch(() => []),
          inventoryService.getLabRooms().catch(() => []),
        ])
        if (!active) return
        setComponents(componentList)
        setCabinets(cabinetList)
        setLabRooms(Array.isArray(roomList) ? roomList : [])
        setCategories(Array.isArray(categoryList) ? categoryList : [])
        // Trích xuất danh sách nhà cung cấp đã có từ API phiếu nhập (không dùng mock data)
        const supplierSet = new Set()
        ;(Array.isArray(receiptList) ? receiptList : []).forEach((r) => {
          if (r?.supplierName?.trim()) supplierSet.add(r.supplierName.trim())
        })
        setApiSuppliers(Array.from(supplierSet).sort((a, b) => a.localeCompare(b, 'vi')))

        if (editId) {
          const receipt = await inventoryService.getStockReceipt(editId)
          if (!active) return
          setSupplier(receipt.supplierName || '')
          setInvoiceNumber(receipt.invoiceNumber || '')
          setReceivedAt(getVietnamDateInputValue(receipt.receivedAt) || getVietnamDateInputValue())
          setInvoiceDate(receipt.invoiceDate ? getVietnamDateInputValue(receipt.invoiceDate) : '')
          setNote(receipt.note || '')
          setLines(
            lineArray(receipt).map((line) => {
              const units = line.units || line.Units || []
              const firstUnit = units[0] || {}
              return {
                ...newLine(),
                componentId: line.componentId || '',
                componentName: line.componentName || line.componentCode || '',
                cabinetName: line.cabinetName || line.cabinetCode || '',
                quantity: String(line.quantity ?? ''),
                unitPrice: String(line.unitPrice ?? ''),
                isGift: Number(line.unitPrice ?? 0) === 0,
                cabinetId: line.cabinetId || '',
                serialsText:
                  units.length > 0
                    ? units.map((u) => u.serialNumber || u.SerialNumber || '').filter(Boolean).join('\n')
                    : serialList(line.serialNumbers || line.serials)
                        .map((serial) => (typeof serial === 'string' ? serial : serial.serialNumber))
                        .join('\n'),
                version: firstUnit.hardwareVersion || firstUnit.HardwareVersion || line.version || '1.0',
                warrantyExpiresAt: firstUnit.warrantyExpiresAt
                  ? getVietnamDateInputValue(firstUnit.warrantyExpiresAt)
                  : getDefaultWarrantyDateVn(1),
              }
            })
          )
        } else if (carryKey) {
          // Phiếu mở từ nút "Lập phiếu cho LAB-0x": điền lab và các dòng đã tách từ phiếu trước
          let carry = null
          try {
            carry = JSON.parse(localStorage.getItem(carryKey) || 'null')
            localStorage.removeItem(carryKey)
          } catch {
            carry = null
          }
          if (carry) {
            const labCabinets = cabinetList.filter(
              (cabinet) => cabinet.roomId === carry.roomId && (cabinet.status ? cabinet.status === 'Active' : true)
            )
            setCarryFrom({ fromLab: carry.fromLab || '', lineCount: (carry.lines || []).length })
            setRoomId(carry.roomId || '')
            setSupplier(carry.supplier || '')
            setReceivedAt(carry.receivedAt || getVietnamDateInputValue())
            setNote(carry.note || '')
            setLines(
              (carry.lines || []).map((line) => ({
                ...newLine(),
                ...line,
                cabinetId: cabinetFor(labCabinets, componentList.find((item) => item.componentId === line.componentId)),
              }))
            )
          }
        } else if (fromAudit) {
          // Hàng tìm thấy khi kiểm kê: không có nhà cung cấp, hóa đơn; nhập như hàng cho tặng (0₫) vào lab của tủ đã kiểm
          const component = componentList.find((item) => item.componentId === fromAudit.componentId)
          const cabinet = cabinetList.find((item) => item.cabinetId === fromAudit.cabinetId)
          const cabinetFits = cabinet && component && (!cabinet.trackingType || cabinet.trackingType === component.trackingType)
          setRoomId(fromAudit.roomId || '')
          setSupplier('Phát hiện khi kiểm kê')
          setNote(fromAudit.note || '')
          setLines([
            {
              ...newLine(),
              componentId: fromAudit.componentId || '',
              quantity: '1',
              unitPrice: '0',
              isGift: true,
              cabinetId: cabinetFits ? cabinet.cabinetId : '',
            },
          ])
        }
      } catch (loadError) {
        if (active) setError(extractErrorMessage(loadError, 'Không thể tải dữ liệu nhập kho.'))
      } finally {
        if (active) setInitialLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [editId, fromAudit, carryKey])

  const chooseInvoice = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const invalid = invoiceFileError(file)
    setInvoiceError(invalid)
    if (!invalid) setInvoiceFile(file)
  }

  const updateLine = (key, patch) => {
    setLineErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
    setLines((current) =>
      current.map((line) => {
        if (line.key !== key) return line
        if ('componentId' in patch) return { ...line, ...patch, importError: '' }
        return { ...line, ...patch }
      })
    )
  }

  const selectedComponent = (line) => componentMap.get(line.componentId)
  // Cột Thông tin máy / Serial chỉ hiện khi phiếu có dòng thiết bị giá trị cao
  const hasHighValueLine = lines.some((line) => selectedComponent(line)?.trackingType === 'HIGH_VALUE')
  const hasMachineInfo = lines.some((line) => line.serialsText || line.version)
  const lineColumns = LINE_COLUMNS.filter((column) => hasHighValueLine || !column.head.startsWith('Thông tin máy'))

  // Khi chọn linh kiện trên dòng: tự động điền giá nhập gần nhất (nếu có và không phải hàng cho tặng)
  const handleSelectComponent = (line, comp) => {
    if (!comp) {
      updateLine(line.key, { componentId: '' })
      return
    }
    if (comp.componentId === line.componentId) return
    const refPrice = getComponentLatestPrice(comp)
    const fresh = newLine()
    // Đổi sang linh kiện khác: đặt lại số lượng, giá, serial như dòng mới để không mang số liệu của linh kiện cũ
    const patch = {
      componentId: comp.componentId,
      quantity: fresh.quantity,
      unitPrice: refPrice > 0 ? String(refPrice) : '',
      isGift: false,
      serialsText: '',
      version: fresh.version,
      warrantyExpiresAt: fresh.warrantyExpiresAt,
    }
    if (roomId) {
      const autoCabinet = cabinetFor(roomCabinets, comp)
      if (autoCabinet) patch.cabinetId = autoCabinet
    }
    updateLine(line.key, patch)
  }

  // Bật/tắt chế độ hàng cho tặng (đơn giá = 0₫)
  const handleToggleGift = (line, checked) => {
    if (checked) {
      updateLine(line.key, { isGift: true, unitPrice: '0' })
    } else {
      const comp = selectedComponent(line)
      const refPrice = comp ? getComponentLatestPrice(comp) : 0
      updateLine(line.key, {
        isGift: false,
        unitPrice: refPrice > 0 ? String(refPrice) : '',
      })
    }
  }

  // Nhập nhanh danh sách dòng hàng từ file Excel template (.xlsx / .xls / .csv)
  const handleExcelUpload = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!roomId) {
      setError('Vui lòng chọn lab nhận hàng trước khi đọc file Excel.')
      return
    }

    setError('')
    setExcelNotice(null)

    try {
      const parsedRows = await parseStockReceiptExcel(file)
      if (parsedRows.length === 0) {
        setError('Tệp Excel không có dòng hàng nào. Vui lòng kiểm tra lại theo tệp mẫu.')
        return
      }

      const unmatchedWarnings = []
      const skippedOutsideLab = []
      const carried = {}
      const readLines = parsedRows.map((row) => {
        // Tìm linh kiện theo Mã hệ thống, Mã viết tắt hoặc Tên linh kiện
        const anyComp = findReceiptComponent(components, row)
        const matchedComp = anyComp && (anyComp.roomCodes || []).includes(receivingLabCode) ? anyComp : null
        const outsideLab = Boolean(anyComp && !matchedComp)
        // Lab nhận hàng không nhận linh kiện này: bỏ dòng khỏi phiếu, chỉ báo ở thông báo
        if (outsideLab) {
          const owners = anyComp.roomCodes || []
          if (owners.length > 0) {
            carried[owners[0]] = [...(carried[owners[0]] || []), carryLineOf(row, anyComp.componentId)]
          }
          skippedOutsideLab.push(
            `${anyComp.componentName} (${owners.length > 0 ? `thuộc ${owners.join(', ')}` : 'chưa thuộc lab nào'})`
          )
          return null
        }

        // Tìm tủ lưu trữ theo Mã tủ hoặc Tên tủ
        const normCab = normalizeSearchText(row.cabinetCode)
        const matchedCab = roomCabinets.find((cab) => {
          const cabCode = normalizeSearchText(cab.cabinetCode)
          const cabName = normalizeSearchText(cab.cabinetName || cab.name)
          return normCab && (cabCode === normCab || cabName === normCab)
        })

        let importError = ''
        if (!matchedComp) {
          importError = `Dòng #${row.rowNumber} trong file: không tìm thấy "${row.componentCode || row.componentName}", chọn lại linh kiện hoặc khai báo mới`
          unmatchedWarnings.push(notFoundWarning(row))
        } else if (hasDifferentName(matchedComp, row)) {
          unmatchedWarnings.push(
            `Dòng #${row.rowNumber}: file ghi tên "${row.componentName}" nhưng mã ${getDisplayCode(matchedComp)} là "${matchedComp.componentName}"`
          )
        }
        if (!matchedCab && row.cabinetCode) {
          unmatchedWarnings.push(`Dòng #${row.rowNumber}: tủ "${row.cabinetCode}" không thuộc lab nhận hàng, đã đổi sang tủ mặc định`)
        }

        const label = `Dòng #${row.rowNumber}`
        const rawQty = Number(row.quantity)
        let quantity = ''
        if (row.quantity !== '' && Number.isInteger(rawQty) && rawQty > 0) quantity = String(rawQty)
        else unmatchedWarnings.push(`${label}: số lượng "${row.quantity}" không hợp lệ, hãy nhập số nguyên ≥ 1`)

        let unitPrice = ''
        const rawPrice = Number(row.unitPrice)
        if (row.isGift) unitPrice = '0'
        else if (row.unitPrice !== '' && !Number.isNaN(rawPrice) && rawPrice > 0) unitPrice = String(rawPrice)
        else unmatchedWarnings.push(`${label}: chưa có đơn giá hợp lệ (> 0), hãy nhập lại`)

        if (matchedComp?.trackingType === 'HIGH_VALUE') unmatchedWarnings.push(...missingMachineInfo(row))

        const cabinetFits = matchedCab && (!matchedComp || !matchedCab.trackingType || matchedCab.trackingType === matchedComp.trackingType)
        if (matchedCab && matchedComp && !cabinetFits) {
          unmatchedWarnings.push(`${label}: tủ "${row.cabinetCode}" không dành cho loại ${trackingTypeLabel(matchedComp.trackingType)}, đã đổi sang tủ đúng loại`)
        }

        return {
          ...newLine(),
          componentId: matchedComp?.componentId || '',
          quantity,
          unitPrice,
          isGift: Boolean(row.isGift),
          cabinetId: cabinetFits
            ? matchedCab.cabinetId
            : cabinetFor(roomCabinets, matchedComp) || roomCabinets[0]?.cabinetId || '',
          serialsText: row.serialsText || '',
          version: row.version,
          warrantyExpiresAt: row.warrantyExpiresAt,
          importError,
          importRow: matchedComp ? null : row,
          fileRow: row.rowNumber,
        }
      })

      const merged = mergeFileDuplicates(readLines.filter(Boolean))
      const meta = {
        skipped:
          skippedOutsideLab.length > 0
            ? `Bỏ ${skippedOutsideLab.length} dòng ${receivingLabCode} không nhận: ${skippedOutsideLab.join(', ')}.`
            : '',
        warnings: [...merged.warnings, ...unmatchedWarnings],
        notes: merged.notes,
        carried,
      }

      const filledCount = filledLines().length
      if (filledCount === 0) {
        applyImportedLines(merged.lines, meta, `Đã đọc ${merged.lines.length} dòng.`, [])
        return
      }
      setPendingImport({ step: 'mode', fileName: file.name, fileLines: merged.lines, meta, filledCount })
    } catch (parseErr) {
      setError(`Không thể đọc file Excel: ${parseErr.message || 'Định dạng không hợp lệ.'}`)
    }
  }

  // Dòng đã có nội dung trên phiếu (bỏ dòng trống chưa chọn linh kiện)
  const filledLines = () => lines.filter((line) => line.componentId || line.importRow)

  const lineLabel = (line) => {
    const name = componentMap.get(line.componentId)?.componentName || 'Linh kiện'
    const cabinet = roomCabinets.find((cab) => cab.cabinetId === line.cabinetId)
    return `${name} (${cabinet?.cabinetCode || 'chưa chọn tủ'})`
  }

  const lineSummary = (line) => {
    const unit = componentMap.get(line.componentId)?.unit || ''
    let price = 'chưa có giá'
    if (line.isGift) price = 'cho tặng'
    else if (Number(line.unitPrice) > 0) price = `${Number(line.unitPrice).toLocaleString('vi-VN')} ₫`
    const serials = splitSerials(line.serialsText)
    let text = `${line.quantity || 0} ${unit}`.trim() + ` · ${price}`
    if (serials.length > 0) text += ` · serial: ${serials.join(', ')}`
    return text
  }

  // Trong cùng một file: cùng linh kiện + cùng tủ + cùng giá thì gộp số lượng; khác giá thì giữ cả hai và báo lỗi
  const mergeFileDuplicates = (fileLines) => {
    const result = []
    const firstByKey = new Map()
    const notes = []
    const warnings = []
    fileLines.forEach((line) => {
      if (!line.componentId || !line.cabinetId) {
        result.push(line)
        return
      }
      const key = lineKeyOf(line)
      const first = firstByKey.get(key)
      if (!first) {
        firstByKey.set(key, line)
        result.push(line)
        return
      }
      if (!samePrice(first, line)) {
        const message = `Dòng #${first.fileRow} và #${line.fileRow} trùng ${lineLabel(line)} nhưng khác đơn giá, hãy sửa lại`
        first.importError = message
        line.importError = message
        warnings.push(message)
        result.push(line)
        return
      }
      first.quantity = String(Number(first.quantity || 0) + Number(line.quantity || 0))
      first.serialsText = [first.serialsText, line.serialsText].filter(Boolean).join('\n')
      notes.push(`Gộp dòng #${line.fileRow} vào #${first.fileRow} (${lineLabel(first)}): ${first.quantity}.`)
    })
    return { lines: result, notes, warnings }
  }

  const applyImportedLines = (nextLines, meta, intro, extraNotes) => {
    setLines(nextLines.length > 0 ? nextLines : [newLine()])
    setCarryOver(meta.carried)
    setExcelNotice({
      intro: [intro, ...meta.notes, ...extraNotes].join(' '),
      skipped: meta.skipped,
      warnings: meta.warnings,
    })
    setPendingImport(null)
  }

  const replaceWithFile = () => {
    const pending = pendingImport
    applyImportedLines(pending.fileLines, pending.meta, `Đã thay bằng ${pending.fileLines.length} dòng từ file.`, [])
  }

  // Thêm vào phiếu: dòng mới thì thêm; trùng mà giống hệt thì bỏ qua; trùng mà khác thì hỏi giữ dòng nào
  const appendFromFile = () => {
    const pending = pendingImport
    const filled = filledLines()
    const existingByKey = new Map()
    filled.forEach((line) => {
      if (line.componentId && line.cabinetId) existingByKey.set(lineKeyOf(line), line)
    })

    const additions = []
    const identical = []
    const conflicts = []
    pending.fileLines.forEach((line) => {
      let existing = null
      if (line.componentId && line.cabinetId) existing = existingByKey.get(lineKeyOf(line))
      if (!existing) additions.push(line)
      else if (sameLineContent(existing, line)) identical.push(line)
      else conflicts.push({ existing, incoming: line })
    })

    if (conflicts.length === 0) {
      finishAppend({ ...pending, filled, additions, identical, conflicts }, 'keep')
      return
    }
    setPendingImport({ ...pending, step: 'conflict', filled, additions, identical, conflicts })
  }

  const finishAppend = (pending, choice) => {
    let base = pending.filled
    if (choice === 'file') {
      const incomingByKey = new Map(pending.conflicts.map((conflict) => [conflict.existing.key, conflict.incoming]))
      base = pending.filled.map((line) => {
        const incoming = incomingByKey.get(line.key)
        if (!incoming) return line
        return { ...incoming, key: line.key }
      })
    }

    const notes = []
    if (pending.identical.length > 0) {
      notes.push(`Bỏ qua ${pending.identical.length} dòng đã có trên phiếu: ${pending.identical.map(lineLabel).join(', ')}.`)
    }
    if (pending.conflicts.length > 0) {
      const names = pending.conflicts.map((conflict) => lineLabel(conflict.existing)).join(', ')
      if (choice === 'file') notes.push(`Lấy theo file cho ${pending.conflicts.length} dòng trùng: ${names}.`)
      else notes.push(`Giữ dòng trên phiếu cho ${pending.conflicts.length} dòng trùng: ${names}.`)
    }

    let intro = 'Không thêm dòng mới nào từ file.'
    if (pending.additions.length > 0) intro = `Đã thêm ${pending.additions.length} dòng từ file.`
    applyImportedLines([...base, ...pending.additions], pending.meta, intro, notes)
  }

  // Dòng mới gửi sang từ phiếu gốc khi tab này đang mở (chỉ tab lập cho đúng lab đó)
  useEffect(() => {
    if (!carryAdd) return undefined
    const timer = window.setTimeout(() => {
      const add = carryAdd
      setCarryAdd(null)
      if (!carryFrom || add.roomCode !== receivingLabCode) return
      setComponents((current) =>
        current.some((item) => item.componentId === add.component.componentId) ? current : [...current, add.component]
      )
      setLines((current) => {
        const filled = current.filter((line) => line.componentId || line.quantity !== '1' || line.unitPrice)
        return [
          ...filled,
          ...add.lines.map((line) => ({ ...newLine(), ...line, cabinetId: cabinetFor(roomCabinets, add.component) })),
        ]
      })
      setCarryFrom((current) => (current ? { ...current, lineCount: current.lineCount + add.lines.length } : current))
    }, 0)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carryAdd])

  // Mở phiếu mới (tab khác) cho lab đúng, điền sẵn các dòng đã tách; phiếu đang làm giữ nguyên
  const openCarryReceipt = (roomCode) => {
    const room = labRooms.find((item) => item.roomCode === roomCode)
    const carryLines = carryOver[roomCode] || []
    if (!room || carryLines.length === 0) return
    const key = `stock-carry-${roomCode}`
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          roomId: room.roomId,
          fromLab: receivingLabCode,
          supplier,
          receivedAt,
          note: `Tách từ phiếu ${receivingLabCode}`,
          lines: carryLines,
        })
      )
    } catch {
      setError('Trình duyệt không cho lưu tạm, hãy lập phiếu cho lab đó bằng tay.')
      return
    }
    window.open(`/class-setup/admin/stock-inwards?carry=${key}`, '_blank')
  }

  // Vừa khai báo linh kiện mới từ một dòng của file: điền vào mọi dòng cùng linh kiện đó, giữ nguyên phần còn lại của phiếu
  const handleDeclared = (component) => {
    const isSameRow = (line) => !line.componentId && line.importRow && sameImportRow(line.importRow, declareRow)
    const rows = lines.filter(isSameRow).map((line) => line.importRow)
    setComponents((current) => [...current, component])
    const owners = component.roomCodes || []
    if (!owners.includes(receivingLabCode)) {
      // Linh kiện thuộc lab khác: bỏ dòng khỏi phiếu này, hàng đó lập phiếu cho đúng lab
      setLines((current) => {
        const kept = current.filter((line) => !isSameRow(line))
        return kept.length > 0 ? kept : [newLine()]
      })
      const movedLines = rows.map((row) => carryLineOf(row, component.componentId))
      setCarryOver((current) => ({
        ...current,
        [owners[0]]: [...(current[owners[0]] || []), ...movedLines],
      }))
      try {
        const channel = new BroadcastChannel('stock-carry')
        channel.postMessage({ type: 'add', roomCode: owners[0], component, lines: movedLines })
        channel.close()
      } catch {
        // Không gửi được: bấm lại nút Lập phiếu để mở phiếu đủ dòng
      }
      setExcelNotice((current) => ({
        intro: `Đã tạo ${component.componentName} thuộc ${owners.join(', ')}. Dòng này chuyển sang phiếu ${owners[0]}.`,
        warnings: (current?.warnings || []).filter((warning) => !rows.some((row) => warning === notFoundWarning(row))),
      }))
      setDeclareRow(null)
      return
    }
    setLines((current) =>
      current.map((line) => {
        if (!isSameRow(line)) return line
        const cabinet = roomCabinets.find((item) => item.cabinetId === line.cabinetId)
        const keepsCabinet =
          line.importRow.cabinetCode && cabinet && (!cabinet.trackingType || cabinet.trackingType === component.trackingType)
        return {
          ...line,
          componentId: component.componentId,
          cabinetId: keepsCabinet ? line.cabinetId : cabinetFor(roomCabinets, component),
          importError: '',
        }
      })
    )
    setExcelNotice((current) => ({
      intro: `Đã khai báo ${getDisplayCode(component)} – ${component.componentName}.`,
      warnings: [
        ...(current?.warnings || []).filter((warning) => !rows.some((row) => warning === notFoundWarning(row))),
        ...(component.trackingType === 'HIGH_VALUE' ? rows.flatMap(missingMachineInfo) : []),
      ],
    }))
    setDeclareRow(null)
  }

  // Tổng số lượng và tổng tiền dự kiến của phiếu nhập
  const summary = useMemo(() => {
    let totalQty = 0
    let totalAmount = 0
    let giftLines = 0
    lines.forEach((line) => {
      if (!line.componentId) return
      const q = Number(line.quantity)
      const p = Number(line.unitPrice)
      if (Number.isInteger(q) && q > 0) {
        totalQty += q
        if (!Number.isNaN(p) && p >= 0) {
          totalAmount += q * p
        }
      }
      if (line.isGift) giftLines += 1
    })
    return { totalQty, totalAmount, giftLines }
  }, [lines])

  // Hủy phiếu hiện tại và tạo phiếu mới khi có sai sót về mặt hàng
  const handleCancelAndRecreate = () => {
    if (!editId) return
    setConfirmRequest({
      title: 'Hủy phiếu nhập?',
      message: 'Số hàng của phiếu sẽ bị trừ khỏi tồn kho. Sau khi hủy, hệ thống mở form tạo phiếu mới.',
      confirmText: 'Hủy phiếu',
      reasonLabel: 'Lý do hủy phiếu',
      onConfirm: doCancelAndRecreate,
    })
  }

  const doCancelAndRecreate = async (reason) => {
    setLoading(true)
    try {
      await inventoryService.cancelStockReceipt(editId, reason)
      navigate('/class-setup/admin/stock-inwards')
    } catch (cancelError) {
      setError(extractErrorMessage(cancelError, 'Không thể hủy phiếu nhập.'))
      setLoading(false)
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setLineErrors({})
    setSubmitAttempted(true)
    const currentTodayVn = getVietnamDateInputValue()

    if (!editId && !roomId) return setError('Vui lòng chọn lab nhận hàng.')
    if (!supplier.trim()) return setError('Vui lòng nhập hoặc chọn nhà cung cấp (VD: HShop.vn).')
    if (supplier.trim().length > 150) return setError('Tên nhà cung cấp tối đa 150 ký tự.')
    if (invoiceNumber.trim().length > 50) return setError('Số hóa đơn tối đa 50 ký tự.')
    if (note.trim().length > 1000) return setError('Ghi chú tối đa 1000 ký tự.')
    if (!receivedAt || !isValidYmdDate(receivedAt)) {
      return setError('Ngày nhập kho không hợp lệ. Vui lòng chọn ngày đúng định dạng.')
    }
    if (receivedAt > currentTodayVn) {
      return setError('Ngày nhập kho không được lớn hơn ngày hiện tại.')
    }
    if (invoiceDate) {
      if (!isValidYmdDate(invoiceDate)) {
        return setError('Ngày xuất hóa đơn không hợp lệ.')
      }
      if (invoiceDate > currentTodayVn) {
        return setError('Ngày xuất hóa đơn không được ở tương lai.')
      }
      if (invoiceDate > receivedAt) {
        return setError('Ngày xuất hóa đơn không được sau ngày nhập kho thực tế.')
      }
    }

    const noteVal = note.trim() || null
    const isoReceivedAt = toReceiptReceivedAtIso(receivedAt)
    const isoInvoiceDate = toSafeInvoiceDateIso(invoiceDate)

    // TRƯỜNG HỢP SỬA PHIẾU: Chỉ được sửa Nhà cung cấp, Số hóa đơn, Ngày nhập kho, Ngày xuất hóa đơn, Ghi chú
    if (editId) {
      setLoading(true)
      try {
        const payload = {
          supplierName: supplier.trim(),
          invoiceNumber: invoiceNumber.trim() || null,
          receivedAt: isoReceivedAt,
          invoiceDate: isoInvoiceDate,
          note: noteVal,
        }

        await inventoryService.updateStockReceipt(editId, payload)
        navigate(`/class-setup/admin/stock-receipts/${editId}`)
      } catch (saveError) {
        setError(extractErrorMessage(saveError, 'Không thể cập nhật phiếu nhập.'))
      } finally {
        setLoading(false)
      }
      return
    }

    // TRƯỜNG HỢP TẠO MỚI PHIẾU NHẬP
    if (!roomId) return setError('Vui lòng chọn lab nhận hàng.')
    if (lines.length === 0) return setError('Cần ít nhất một dòng hàng.')
    const seenPairs = new Set()
    // Số sê-ri đã gặp trong phiếu (không phân biệt hoa/thường, theo từng linh kiện) -> số dòng chứa nó, giống cách BE kiểm tra
    const seenSerials = new Map()
    for (const [index, line] of lines.entries()) {
      const comp = selectedComponent(line)
      const compName = comp ? `${getDisplayCode(comp)} - ${comp.componentName}` : `Dòng #${index + 1}`
      if (!line.componentId) return setError(`Vui lòng chọn linh kiện ở dòng #${index + 1}.`)
      if (!line.cabinetId) return setError(`Vui lòng chọn tủ cất cho ${compName}.`)
      const pairKey = `${line.componentId}:${line.cabinetId}`
      if (seenPairs.has(pairKey)) {
        return setError(`${compName} bị trùng trong cùng một tủ. Vui lòng gộp số lượng vào cùng một dòng.`)
      }
      seenPairs.add(pairKey)

      const q = Number(line.quantity)
      if (line.quantity === '' || !Number.isInteger(q) || q <= 0 || q > 10000) {
        return setError(`Số lượng của ${compName} phải là số nguyên từ 1 đến 10.000.`)
      }

      const priceRaw = String(line.unitPrice ?? '').trim()
      const p = line.isGift ? 0 : Number(priceRaw)
      if (!line.isGift) {
        if (!priceRaw || !Number.isFinite(p) || p <= 0) {
          return setError(
            `Đơn giá của ${compName} bắt buộc phải > 0 ₫. Nếu đây là hàng cho tặng/tài trợ, hãy tích chọn "Cho tặng (0₫)".`
          )
        }
        if (!/^\d+(\.\d{1,2})?$/.test(priceRaw) || p >= 1e16) {
          return setError(`Đơn giá của ${compName} chỉ được tối đa 2 chữ số thập phân và nhỏ hơn 10^16.`)
        }
      } else if (Number.isNaN(p) || p !== 0) {
        return setError(`Hàng cho tặng ${compName} phải có đơn giá bằng 0 ₫.`)
      }

      if (comp?.trackingType === 'HIGH_VALUE') {
        const serials = line.serialsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
        if (serials.length !== q) {
          setLineErrors({ [line.key]: { serials: `Yêu cầu đúng ${q} số sê-ri (hiện có ${serials.length}).` } })
          return
        }
        for (const serial of serials) {
          const serialKey = `${line.componentId}:${serial.toUpperCase()}`
          if (seenSerials.has(serialKey)) {
            const firstLine = seenSerials.get(serialKey)
            const where = firstLine === index + 1 ? `trong dòng #${index + 1}` : `ở dòng #${firstLine} và dòng #${index + 1}`
            setLineErrors({ [line.key]: { serials: `Số sê-ri "${serial}" bị trùng ${where}.` } })
            return
          }
          seenSerials.set(serialKey, index + 1)
        }
        if (!line.warrantyExpiresAt || !isValidYmdDate(line.warrantyExpiresAt)) {
          setLineErrors({ [line.key]: { warranty: 'Chọn ngày hợp lệ' } })
          return
        }
        if (line.warrantyExpiresAt < receivedAt) {
          setLineErrors({ [line.key]: { warranty: 'Phải ≥ ngày nhập' } })
          return
        }
        if (!String(line.version || '').trim()) {
          setLineErrors({ [line.key]: { version: 'Nhập phiên bản' } })
          return
        }
      }
    }

    const payload = {
      supplierName: supplier.trim(),
      invoiceNumber: invoiceNumber.trim() || null,
      receivedAt: isoReceivedAt,
      invoiceDate: isoInvoiceDate,
      note: noteVal,
      ...(fromAudit?.extraId ? { auditExtraId: fromAudit.extraId } : {}),
      items: lines.map((line) => {
        const comp = selectedComponent(line)
        const isHighValue = comp?.trackingType === 'HIGH_VALUE'
        const finalUnitPrice = line.isGift ? 0 : Number(line.unitPrice)
        let units = []
        if (isHighValue) {
          const warrantyIso = toSafeWarrantyDateIso(line.warrantyExpiresAt)
          const hardwareVersion = String(line.version || '').trim()
          units = line.serialsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean)
            .map((serialNumber) => ({ serialNumber, hardwareVersion, warrantyExpiresAt: warrantyIso }))
        }
        return {
          componentId: line.componentId,
          cabinetId: line.cabinetId,
          quantity: Number(line.quantity),
          unitPrice: finalUnitPrice,
          isGift: Boolean(line.isGift),
          units,
        }
      }),
    }

    setLoading(true)
    try {
      const receipt = await inventoryService.createStockReceipt(payload)
      const id = receipt?.receiptId || receipt?.id
      if (!id) throw new Error('Phiếu đã gửi nhưng API không trả receiptId.')
      // Phiếu đã lưu: tải tệp hóa đơn lỗi thì vẫn sang chi tiết phiếu, ở đó báo lỗi để tải lại
      let uploadMessage = ''
      if (invoiceFile) {
        try {
          await inventoryService.uploadReceiptInvoice(id, invoiceFile)
        } catch (uploadError) {
          uploadMessage = extractErrorMessage(uploadError, 'Không thể tải lên hóa đơn.')
        }
      }
      if (fromAudit?.auditId) {
        // Lập từ kiểm kê: quay về phiếu kiểm kê để duyệt tiếp
        navigate(`/class-setup/admin/inventory-audits/${fromAudit.auditId}`, {
          state: { receiptDone: { extraId: fromAudit.extraId, receiptId: id, receiptCode: receipt?.receiptCode || '' } },
        })
        return
      }
      if (carryFrom) {
        // Lập từ phiếu của lab khác: báo về phiếu đó rồi đóng tab này, quay lại phiếu đang làm
        try {
          const channel = new BroadcastChannel('stock-carry')
          channel.postMessage({
            type: 'saved',
            roomCode: receivingLabCode,
            receiptCode: receipt?.receiptCode || '',
            lineCount: carryFrom.lineCount,
          })
          channel.close()
        } catch {
          // Trình duyệt không hỗ trợ: vẫn sang chi tiết phiếu bên dưới
        }
        window.close()
      }
      navigate(`/class-setup/admin/stock-receipts/${id}`, { state: { invoiceError: uploadMessage } })
    } catch (saveError) {
      setError(extractErrorMessage(saveError, 'Không thể lưu phiếu nhập.'))
    } finally {
      setLoading(false)
    }
  }

  // Rời trang: về phiếu kiểm kê nếu mở từ đó, không thì về chi tiết / danh sách phiếu nhập
  const leavePage = () => {
    if (carryFrom) window.close()
    if (fromAudit?.auditId) return navigate(`/class-setup/admin/inventory-audits/${fromAudit.auditId}`)
    if (editId) return navigate(`/class-setup/admin/stock-receipts/${editId}`)
    return navigate('/class-setup/admin/stock-receipts')
  }
  let backLabel = 'Nhập kho'
  if (editId) backLabel = 'Chi tiết phiếu nhập'
  if (fromAudit?.auditId) backLabel = 'Phiếu kiểm kê'

  // Filter nhanh danh sách linh kiện trong Autocomplete (không dấu, giới hạn 50 dòng để không lag với hàng ngàn linh kiện)
  const filterComponentOptions = (options, { inputValue }) => {
    const q = normalizeSearchText(inputValue)
    const matched = !q
      ? options
      : options.filter((item) => {
          const target = normalizeSearchText(
            `${item.componentCode || ''} ${getComponentShortCode(item)} ${item.componentName || ''} ${item.categoryName || ''} ${item.manufacturer || ''}`
          )
          return target.includes(q)
        })
    return matched.slice(0, MAX_DROPDOWN_OPTIONS)
  }

  return (
    <PortalLayout
      headerTitle={editId ? 'Sửa thông tin phiếu nhập' : 'Nhập hàng mới'}
      headerSubtitle={
        editId
          ? 'Chỉ được sửa Nhà cung cấp, Số hóa đơn, Ngày nhập kho, Ngày xuất hóa đơn và Ghi chú. Không được sửa mặt hàng.'
          : 'Nhập hàng từ tệp mẫu Excel hoặc chọn linh kiện theo danh mục; lưu phiếu là hàng vào kho ngay'
      }
    >
      <>
        <Box sx={{ mb: 2 }}>
          <Button
            startIcon={<BackIcon />}
            onClick={leavePage}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          >
            {backLabel}
          </Button>
        </Box>

        <Card
          component="form"
          noValidate
          onSubmit={handleSubmit}
          variant="outlined"
          sx={{ borderColor: '#d8dced', boxShadow: 'none' }}
        >
          <CardContent sx={{ p: 2.5 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 1, mb: 2 }}>
              <Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                  <Typography sx={{ fontWeight: 800, color: 'text.primary' }}>Thông tin chứng từ &amp; nhập kho</Typography>
                  <FieldGuideToggle show={showFieldHints} onToggle={() => setShowFieldHints((v) => !v)} />
                </Box>
                {showFieldHints && (
                  <Typography sx={{ color: 'text.secondary', fontSize: 12, mt: 0.5 }}>
                    {editId
                      ? 'Chỉ chỉnh sửa thông tin chứng từ. Hàng hóa đã vào kho không thể sửa trực tiếp.'
                      : 'Phân biệt rõ Ngày xuất hóa đơn (ngày trên chứng từ mua hàng từ nhà cung cấp) và Ngày nhập kho (ngày thực tế hàng vào Lab).'}
                  </Typography>
                )}
              </Box>
              {!editId && (
                <Chip
                  size="small"
                  icon={<InfoIcon />}
                  label={`Ngày tạo phiếu (hệ thống): ${formatVietnamDate(todayVn)}`}
                  sx={{ bgcolor: 'action.hover', color: 'text.primary', fontWeight: 600, fontSize: 12, border: '1px solid', borderColor: 'divider' }}
                />
              )}
            </Box>

            {editId && (
              <Alert severity="warning" sx={{ mb: 2.5 }}>
                <strong>Quy định:</strong> Không sửa được mặt hàng. Nếu sai sót về hàng hóa, vui lòng{' '}
                <strong>Hủy phiếu</strong> và tạo phiếu mới.
              </Alert>
            )}

            {fromAudit && (
              <Alert severity="info" sx={{ mb: 2 }}>
                Phiếu nhập cho thiết bị tìm thấy khi kiểm kê: không cần hóa đơn, đã ghi là hàng cho tặng (0₫). Kiểm tra lại linh kiện
                và tủ rồi lưu. Sau khi nhập, dán nhãn mã mới lên thiết bị.
              </Alert>
            )}
            {error && (
              <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
                {error}
              </Alert>
            )}

            {carryDone.length > 0 && (
              <Alert severity="success" sx={{ mb: 2 }} onClose={() => setCarryDone([])}>
                {carryDone.join(' ')}
              </Alert>
            )}

            {carryFrom && (
              <Alert severity="info" sx={{ mb: 2 }}>
                Phiếu tách từ phiếu {carryFrom.fromLab}. Lưu xong sẽ quay lại phiếu {carryFrom.fromLab}.
              </Alert>
            )}

            {excelNotice && (
              <Alert
                severity={excelNotice.warnings.length > 0 || excelNotice.skipped ? 'warning' : 'success'}
                sx={{ mb: 2 }}
                onClose={() => setExcelNotice(null)}
              >
                {excelNotice.intro}
                {excelNotice.skipped ? ` ${excelNotice.skipped}` : ''}
                {Object.keys(carryOver).length > 0 && (
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
                    {Object.entries(carryOver).map(([code, carryLines]) => (
                      <Button
                        key={code}
                        size="small"
                        variant="outlined"
                        onClick={() => openCarryReceipt(code)}
                        sx={{ textTransform: 'none', fontWeight: 700 }}
                      >
                        Lập phiếu cho {code} ({carryLines.length} dòng)
                      </Button>
                    ))}
                  </Box>
                )}
                {excelNotice.warnings.length > 0
                  ? ` Cần sửa trước khi lưu: ${excelNotice.warnings.slice(0, 6).join('; ')}${excelNotice.warnings.length > 6 ? ` (+${excelNotice.warnings.length - 6} lỗi khác)` : ''}.`
                  : ''}
              </Alert>
            )}

            {/* Các trường thông tin phiếu: Nhà cung cấp (gợi ý NCC thực tế), Số hóa đơn, Ngày nhập kho, Ngày xuất hóa đơn, Ghi chú */}
            <Grid container spacing={2} sx={{ mb: 2 }}>
              {!editId && (
                <Grid size={{ xs: 12, md: 6 }}>
                  <TextField
                    fullWidth
                    required
                    select
                    label="Lab nhận hàng"
                    value={roomId}
                    disabled={Boolean(fromAudit) || Boolean(carryFrom)}
                    onChange={(event) => handleRoomChange(event.target.value)}
                    helperText={
                      showFieldHints
                        ? roomId
                          ? `Hàng của phiếu này cất vào ${roomCabinets.length} tủ của lab này. Nhập cho lab khác thì lập phiếu khác.`
                          : 'Hàng về lab nào thì chọn lab đó, ô Tủ cất bên dưới chỉ hiện tủ của lab này.'
                        : undefined
                    }
                  >
                    {receivingLabs.map((room) => (
                      <MenuItem key={room.roomId} value={room.roomId}>
                        {labLabel(room)}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
              )}
              <Grid size={{ xs: 12, md: 6 }}>
                <Autocomplete
                  freeSolo
                  options={apiSuppliers}
                  inputValue={supplier}
                  onInputChange={(_, newValue) => setSupplier(newValue)}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      fullWidth
                      required
                      label="Nhà cung cấp"
                      placeholder="Nhập tên nhà cung cấp thực tế..."
                      helperText={
                        showFieldHints
                          ? apiSuppliers.length > 0
                            ? `Gợi ý từ ${apiSuppliers.length} nhà cung cấp đã có trong hệ thống, hoặc nhập tên mới.`
                            : 'Nhập tên nhà cung cấp thực tế trên chứng từ mua hàng.'
                          : undefined
                      }
                    />
                  )}
                />
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                <TextField
                  fullWidth
                  label="Số hóa đơn / Chứng từ"
                  placeholder="VD: HD-HSHOP-20261118"
                  value={invoiceNumber}
                  onChange={(event) => setInvoiceNumber(event.target.value)}
                  helperText={showFieldHints ? 'Số hóa đơn VAT hoặc mã đơn hàng từ nhà cung cấp (nếu có).' : undefined}
                />
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                <VietnameseDateField
                  fullWidth
                  required
                  label="Ngày nhập kho (thực tế)"
                  value={receivedAt}
                  onChange={(event) => setReceivedAt(event.target.value)}
                  helperText={showFieldHints ? 'Ngày thực tế hàng về kho Lab và được cộng vào tồn kho (≤ hôm nay).' : undefined}
                  slotProps={{
                    htmlInput: { max: todayVn },
                  }}
                />
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                <VietnameseDateField
                  fullWidth
                  label="Ngày xuất hóa đơn"
                  value={invoiceDate}
                  onChange={(event) => setInvoiceDate(event.target.value)}
                  error={Boolean(invoiceDate && receivedAt && invoiceDate > receivedAt)}
                  helperText={
                    invoiceDate && receivedAt && invoiceDate > receivedAt
                      ? 'Lỗi: Ngày xuất hóa đơn không được sau ngày nhập kho!'
                      : showFieldHints
                        ? 'Ngày phát hành ghi trên hóa đơn thực tế (phải ≤ ngày nhập kho).'
                        : undefined
                  }
                  slotProps={{
                    htmlInput: { max: receivedAt || todayVn },
                  }}
                />
              </Grid>
              {!editId && (
                <Grid size={{ xs: 12, md: 6 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minHeight: 56 }}>
                    <Button
                      type="button"
                      variant="outlined"
                      startIcon={<UploadIcon />}
                      onClick={() => invoiceInputRef.current?.click()}
                      sx={{ textTransform: 'none', fontWeight: 700, flexShrink: 0 }}
                    >
                      {invoiceFile ? 'Đổi tệp hóa đơn' : 'Ảnh / PDF hóa đơn NCC'}
                    </Button>
                    <input ref={invoiceInputRef} hidden type="file" accept={INVOICE_ACCEPT} onChange={chooseInvoice} />
                    {invoiceFile && (
                      <Chip
                        label={invoiceFile.name}
                        title={invoiceFile.name}
                        onDelete={() => setInvoiceFile(null)}
                        sx={{ minWidth: 0 }}
                      />
                    )}
                  </Box>
                  {(invoiceError || showFieldHints) && (
                    <Typography sx={{ mt: 0.5, ml: 1.75, fontSize: 12, color: invoiceError ? 'error.main' : 'text.secondary' }}>
                      {invoiceError || 'Không bắt buộc. JPG, PNG, WEBP hoặc PDF, tối đa 10 MB; tải lên khi lưu phiếu.'}
                    </Typography>
                  )}
                </Grid>
              )}
              <Grid size={{ xs: 12 }}>
                <TextField
                  fullWidth
                  multiline
                  minRows={2}
                  label="Ghi chú phiếu nhập"
                  placeholder="VD: Nhập bổ sung kit thực hành IoT học kỳ Fall 2026 từ HShop.vn (không bắt buộc)"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
              </Grid>
            </Grid>

            {/* DÒNG HÀNG */}
            {editId ? (
              <Box sx={{ mt: 3 }}>
                <Box sx={{ mb: 1.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Typography sx={{ fontWeight: 800 }}>
                    Mặt hàng đã nhập ({lines.length} dòng hàng — Chỉ xem, không thể sửa)
                  </Typography>
                </Box>
                <TableContainer sx={{ border: '1px solid #d8dced', borderRadius: 1 }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow sx={{ bgcolor: 'action.hover' }}>
                        {['Linh kiện', 'Số lượng', 'Đơn giá', 'Tủ lưu trữ', ...(hasMachineInfo ? ['Thông tin máy / Serial'] : [])].map((head) => (
                          <TableCell key={head} sx={{ fontWeight: 600 }}>{head}</TableCell>
                        ))}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {lines
                        .slice(
                          Math.min(linesPage, Math.max(0, Math.ceil(lines.length / linesRowsPerPage) - 1)) * linesRowsPerPage,
                          Math.min(linesPage, Math.max(0, Math.ceil(lines.length / linesRowsPerPage) - 1)) * linesRowsPerPage + linesRowsPerPage,
                        )
                        .map((line) => {
                        const comp = selectedComponent(line)
                        return (
                          <TableRow key={line.key}>
                            <TableCell sx={{ fontWeight: 600 }}>
                              {comp ? `${getDisplayCode(comp)} — ${comp.componentName}` : line.componentName || '—'}
                            </TableCell>
                            <TableCell>{line.quantity}</TableCell>
                            <TableCell>
                              {Number(line.unitPrice || 0) === 0 ? (
                                <Chip size="small" label="0 ₫ (Cho tặng)" color="info" variant="outlined" />
                              ) : (
                                `${Number(line.unitPrice || 0).toLocaleString('vi-VN')} ₫`
                              )}
                            </TableCell>
                            <TableCell>
                              {cabinets.find((c) => c.cabinetId === line.cabinetId)?.cabinetName || line.cabinetName || '—'}
                            </TableCell>
                            {hasMachineInfo && (
                            <TableCell>
                              {line.serialsText ? (
                                <Typography sx={{ fontSize: 12, whiteSpace: 'pre-line' }}>{line.serialsText}</Typography>
                              ) : (
                                line.version ? `Version: ${line.version}` : '—'
                              )}
                            </TableCell>
                            )}
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
                {lines.length > linesRowsPerPage && (
                  <TablePagination
                    component="div"
                    count={lines.length}
                    page={Math.min(linesPage, Math.max(0, Math.ceil(lines.length / linesRowsPerPage) - 1))}
                    onPageChange={(_, nextPage) => setLinesPage(nextPage)}
                    rowsPerPage={linesRowsPerPage}
                    onRowsPerPageChange={(e) => {
                      setLinesRowsPerPage(parseInt(e.target.value, 10))
                      setLinesPage(0)
                    }}
                    rowsPerPageOptions={[10, 25, 50]}
                    labelRowsPerPage="Số dòng/trang"
                    labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
                    sx={{ border: '1px solid #d8dced', borderTop: 0, borderRadius: '0 0 4px 4px', bgcolor: 'background.paper' }}
                  />
                )}
                <Typography sx={{ color: '#94a3b8', fontSize: 13, mt: 1.5 }}>
                  Không sửa được mặt hàng. Hãy hủy phiếu và tạo phiếu mới nếu thông tin hàng hóa bị sai.
                </Typography>
              </Box>
            ) : (
              <Box sx={{ mt: 3 }}>
                {/* Thanh công cụ Template Excel & Bộ lọc phân loại danh mục linh kiện */}
                {!fromAudit && (
                  <Box
                    sx={{
                      mb: 2,
                      p: 2,
                      bgcolor: 'action.hover',
                      borderRadius: 2,
                      border: '1px solid',
                      borderColor: 'divider',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 1.5,
                    }}
                  >
                    <Box>
                      <Typography sx={{ fontWeight: 800, color: 'text.primary', fontSize: 14 }}>
                        Nhập nhanh danh sách hàng từ tệp mẫu Excel
                      </Typography>
                      {showFieldHints && (
                        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                          Tải file mẫu (đã kèm sẵn mã linh kiện &amp; mã tủ trong hệ thống), điền số lượng/đơn giá rồi tải lên thay vì nhập thủ công từng dòng.
                        </Typography>
                      )}
                    </Box>
                    <Stack direction="row" spacing={1} flexWrap="wrap">
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<DownloadIcon />}
                        disabled={initialLoading}
                        onClick={() => downloadStockReceiptTemplate(labComponents, roomId ? roomCabinets : activeCabinets)}
                        sx={{
                          textTransform: 'none',
                          fontWeight: 700,
                          borderColor: '#16a34a',
                          color: '#15803d',
                          '&:hover': { bgcolor: 'action.hover', borderColor: '#15803d' },
                        }}
                      >
                        Tải tệp mẫu Phiếu Nhập (.xlsx)
                      </Button>
                      <Button
                        type="button"
                        size="small"
                        variant="contained"
                        startIcon={<UploadIcon />}
                        disabled={initialLoading}
                        onClick={() => excelInputRef.current?.click()}
                        sx={{ textTransform: 'none', fontWeight: 700, bgcolor: '#1F3A5F' }}
                      >
                        Đọc từ Excel
                      </Button>
                      <input ref={excelInputRef} hidden type="file" accept=".xlsx,.xls,.csv" onChange={handleExcelUpload} />
                    </Stack>
                  </Box>
                )}

                {/* Header bảng dòng hàng + Filter phân loại danh mục linh kiện */}
                <Box sx={{ mb: 1.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1.5 }}>
                  <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
                    <Typography sx={{ fontWeight: 800 }}>Dòng hàng ({lines.length})</Typography>
                    {!fromAudit?.componentId && (
                      <TextField
                        select
                        size="small"
                        label="Lọc linh kiện theo danh mục"
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        sx={{ minWidth: 230, bgcolor: 'background.paper' }}
                        slotProps={{
                          input: {
                            startAdornment: <FilterIcon sx={{ fontSize: 16, color: '#64748b', mr: 0.5 }} />,
                          },
                        }}
                      >
                        <MenuItem value="">
                          Tất cả danh mục ({components.length} linh kiện)
                        </MenuItem>
                        {categoryOptions.map((cat) => (
                          <MenuItem key={cat.id} value={cat.id}>
                            {cat.name}
                          </MenuItem>
                        ))}
                      </TextField>
                    )}
                  </Stack>
                  {!fromAudit && (
                    <Button
                      variant="outlined"
                      size="small"
                      startIcon={<AddIcon />}
                      onClick={() => {
                        setLines((current) => {
                          const next = [...current, { ...newLine(), cabinetId: defaultCabinetId(current) }]
                          setLinesPage(Math.max(0, Math.ceil(next.length / linesRowsPerPage) - 1))
                          return next
                        })
                      }}
                      sx={{ textTransform: 'none', fontWeight: 700 }}
                    >
                      Thêm dòng
                    </Button>
                  )}
                </Box>

                <TableContainer sx={{ border: '1px solid #d8dced', borderRadius: 1 }}>
                  <Table
                    size="small"
                    sx={{
                      tableLayout: { xs: 'auto', lg: hasHighValueLine ? 'fixed' : 'auto' },
                      minWidth: { xs: 720, lg: 0 },
                      '& .MuiTableCell-root': { px: 0.75 },
                      '& .MuiInputBase-input': { fontSize: 14 },
                      '& .MuiFormHelperText-root': { mx: 0.5 },
                      '& input[type="number"], & input[type="date"]': { px: 1 },
                    }}
                  >
                    <TableHead>
                      <TableRow sx={{ bgcolor: 'action.hover' }}>
                        {lineColumns.map((column) => (
                          <TableCell key={column.head} sx={{ fontWeight: 700, color: 'text.primary', width: column.width }}>
                            {column.head}
                          </TableCell>
                        ))}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {lines
                        .slice(
                          Math.min(linesPage, Math.max(0, Math.ceil(lines.length / linesRowsPerPage) - 1)) * linesRowsPerPage,
                          Math.min(linesPage, Math.max(0, Math.ceil(lines.length / linesRowsPerPage) - 1)) * linesRowsPerPage + linesRowsPerPage,
                        )
                        .map((line) => {
                        const component = selectedComponent(line)
                        const isHighValue = component?.trackingType === 'HIGH_VALUE'
                        const qtyNum = Number(line.quantity)
                        const qtyInvalid = line.quantity === '' || !Number.isInteger(qtyNum) || qtyNum <= 0
                        const priceNum = line.isGift ? 0 : Number(line.unitPrice)
                        const priceInvalid = !line.isGift && (line.unitPrice === '' || Number.isNaN(priceNum) || priceNum <= 0)
                        const showPriceError = priceInvalid && (submitAttempted || line.unitPrice !== '')
                        const lineTotal = line.componentId && !qtyInvalid && !Number.isNaN(priceNum) && priceNum >= 0 ? qtyNum * priceNum : 0
                        const warrantyInvalid =
                          isHighValue &&
                          (!line.warrantyExpiresAt || !isValidYmdDate(line.warrantyExpiresAt) || line.warrantyExpiresAt < receivedAt)

                        // Đảm bảo linh kiện đang chọn vẫn hiển thị kể cả khi người dùng đổi bộ lọc danh mục
                        const optionsForRow =
                          component && !filteredComponentsByCategory.some((c) => c.componentId === component.componentId)
                            ? [component, ...filteredComponentsByCategory]
                            : filteredComponentsByCategory

                        return (
                          <TableRow key={line.key} sx={{ verticalAlign: 'top' }}>
                            <TableCell>
                              <Autocomplete
                                size="small"
                                slotProps={{ popper: { placement: 'bottom-start', sx: { minWidth: 340 } } }}
                                options={optionsForRow}
                                value={component || null}
                                onChange={(_, newValue) => handleSelectComponent(line, newValue)}
                                filterOptions={filterComponentOptions}
                                isOptionEqualToValue={(option, value) => option.componentId === value?.componentId}
                                getOptionKey={(option) => option.componentId}
                                getOptionLabel={(option) => option?.componentName || ''}
                                disabled={!roomId || Boolean(fromAudit?.componentId)}
                                noOptionsText={`Không tìm thấy linh kiện phù hợp trong danh sách của ${receivingLabCode || 'lab'} — thử đổi danh mục hoặc từ khóa`}
                                renderOption={(props, option) => {
                                  const { key, ...rest } = props
                                  const refP = getComponentLatestPrice(option)
                                  return (
                                    <Box component="li" key={key} {...rest} sx={{ display: 'block !important', py: 0.75 }}>
                                      <Typography sx={{ fontSize: 13, fontWeight: 700, color: 'text.primary' }}>
                                        {option.componentName}
                                      </Typography>
                                      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                                        {getDisplayCode(option)} · {option.categoryName || 'Chưa phân loại'} ·{' '}
                                        {trackingTypeLabel(option.trackingType)}
                                        {refP > 0 ? ` · Giá chuẩn: ${refP.toLocaleString('vi-VN')} ₫` : ''}
                                      </Typography>
                                    </Box>
                                  )
                                }}
                                renderInput={(params) => (
                                  <TextField
                                    {...params}
                                    required
                                    label="Linh kiện"
                                    placeholder="Gõ tên hoặc mã viết tắt..."
                                    title={component?.componentName}
                                    error={Boolean(line.importError)}
                                    helperText={
                                      !roomId
                                        ? 'Chọn lab nhận hàng trước'
                                        : line.importError
                                        ? line.importError
                                        : !component && filteredComponentsByCategory.length > MAX_DROPDOWN_OPTIONS
                                        ? `Gõ tên hoặc mã để tìm (${filteredComponentsByCategory.length} linh kiện)`
                                        : undefined
                                    }
                                  />
                                )}
                              />
                              {!component && line.importRow && (
                                <Button
                                  size="small"
                                  variant="outlined"
                                  startIcon={<AddIcon />}
                                  onClick={() => setDeclareRow(line.importRow)}
                                  sx={{ mt: 0.75, textTransform: 'none', fontWeight: 700, fontSize: 12 }}
                                >
                                  Khai báo linh kiện này
                                </Button>
                              )}
                            </TableCell>
                            <TableCell sx={{ minWidth: 96 }}>
                              <TextField
                                required
                                fullWidth
                                type="text"
                                inputMode="numeric"
                                size="small"
                                label="SL"
                                disabled={Boolean(fromAudit)}
                                value={line.quantity}
                                error={qtyInvalid}
                                helperText={qtyInvalid ? 'Số nguyên ≥ 1' : ''}
                                onChange={(event) => {
                                  updateLine(line.key, { quantity: event.target.value })
                                }}
                              />
                            </TableCell>
                            <TableCell>
                              <TextField
                                required={!line.isGift}
                                disabled={line.isGift}
                                type="number"
                                size="small"
                                fullWidth
                                label={line.isGift ? 'Đơn giá (Cho tặng)' : 'Đơn giá (VNĐ)'}
                                placeholder="VD: 115000"
                                value={line.isGift ? '0' : line.unitPrice}
                                error={showPriceError}
                                helperText={showPriceError ? 'Bắt buộc > 0 (hoặc tích Cho tặng)' : ''}
                                onKeyDown={blockNonIntegerKey}
                                onChange={(event) => {
                                  const raw = event.target.value
                                  if (raw === '' || /^\d+$/.test(raw)) {
                                    updateLine(line.key, { unitPrice: raw })
                                  }
                                }}
                                slotProps={{ htmlInput: { min: 0, step: 1 } }}
                              />
                              <FormControlLabel
                                sx={{ mt: 0.25, ml: -0.5 }}
                                control={
                                  <Checkbox
                                    size="small"
                                    disabled={Boolean(fromAudit)}
                                    checked={Boolean(line.isGift)}
                                    onChange={(e) => handleToggleGift(line, e.target.checked)}
                                  />
                                }
                                label={
                                  <Typography sx={{ fontSize: 12, color: line.isGift ? '#0284c7' : '#64748b', fontWeight: line.isGift ? 700 : 500, display: 'flex', alignItems: 'center', gap: 0.4 }}>
                                    <GiftIcon sx={{ fontSize: 13 }} /> Cho tặng / Tài trợ (0₫)
                                  </Typography>
                                }
                              />
                            </TableCell>
                            <TableCell sx={{ pt: 1.5 }}>
                              <Typography sx={{ fontWeight: 700, fontSize: 13, color: line.isGift ? '#0284c7' : '#0f172a' }}>
                                {line.isGift ? '0 ₫ (Tặng)' : `${lineTotal.toLocaleString('vi-VN')} ₫`}
                              </Typography>
                            </TableCell>
                            <TableCell>
                              <TextField
                                fullWidth
                                required
                                select
                                size="small"
                                label="Tủ cất"
                                value={line.cabinetId}
                                disabled={!roomId}
                                onChange={(event) => updateLine(line.key, { cabinetId: event.target.value })}
                                slotProps={{
                                  select: { renderValue: (id) => roomCabinets.find((cab) => cab.cabinetId === id)?.cabinetCode || '' },
                                }}
                                helperText={
                                  !roomId
                                    ? 'Chọn lab nhận hàng trước'
                                    : showFieldHints && line.cabinetId && line.cabinetId === cabinetFor(roomCabinets, selectedComponent(line))
                                      ? 'Tự chọn theo loại linh kiện'
                                      : ''
                                }
                              >
                                {cabinetOptionsFor(selectedComponent(line)).map((cabinet) => (
                                  <MenuItem key={cabinet.cabinetId} value={cabinet.cabinetId}>
                                    {cabinet.cabinetCode} — {cabinet.cabinetName || cabinet.name}
                                  </MenuItem>
                                ))}
                              </TextField>
                            </TableCell>
                            {hasHighValueLine && (
                            <TableCell>
                              {isHighValue ? (
                                <Box sx={{ display: 'grid', gap: 1 }}>
                                  <TextField
                                    required
                                    size="small"
                                    label={
                                      Number(line.quantity) > 1
                                        ? `Số sê-ri (${line.quantity} thiết bị, mỗi dòng 1 mã)`
                                        : 'Số sê-ri'
                                    }
                                    placeholder={
                                      Number(line.quantity) > 1
                                        ? 'RIGOL-DS1054Z-001\nRIGOL-DS1054Z-002'
                                        : 'VD: RIGOL-DS1054Z-001'
                                    }
                                    multiline={Number(line.quantity) > 1}
                                    minRows={Number(line.quantity) > 1 ? 2 : 1}
                                    value={line.serialsText}
                                    error={Boolean(lineErrors[line.key]?.serials)}
                                    helperText={lineErrors[line.key]?.serials || ''}
                                    onChange={(event) => updateLine(line.key, { serialsText: event.target.value })}
                                  />
                                  <Box sx={{ display: 'grid', gridTemplateColumns: '92px 1fr', gap: 0.5 }}>
                                    <TextField
                                      required
                                      size="small"
                                      label="Phiên bản"
                                      value={line.version}
                                      error={Boolean(lineErrors[line.key]?.version)}
                                      helperText={lineErrors[line.key]?.version || ''}
                                      onChange={(event) => updateLine(line.key, { version: event.target.value })}
                                    />
                                    <VietnameseDateField
                                      required
                                      size="small"
                                      label="Bảo hành đến"
                                      value={line.warrantyExpiresAt}
                                      error={warrantyInvalid || Boolean(lineErrors[line.key]?.warranty)}
                                      helperText={warrantyInvalid ? 'Phải ≥ ngày nhập' : (lineErrors[line.key]?.warranty || '')}
                                      onChange={(event) =>
                                        updateLine(line.key, { warrantyExpiresAt: event.target.value })
                                      }
                                      slotProps={{
                                        htmlInput: { min: receivedAt || undefined },
                                      }}
                                    />
                                  </Box>
                                </Box>
                              ) : (
                                <Typography sx={{ pt: 1, fontSize: 12, color: 'text.secondary' }}>—</Typography>
                              )}
                            </TableCell>
                            )}
                            <TableCell>
                              <Button
                                aria-label="Xóa dòng"
                                color="error"
                                disabled={Boolean(fromAudit) || lines.length <= 1}
                                onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}
                                sx={{ minWidth: 36 }}
                              >
                                <DeleteIcon />
                              </Button>
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
                {lines.length > linesRowsPerPage && (
                  <TablePagination
                    component="div"
                    count={lines.length}
                    page={Math.min(linesPage, Math.max(0, Math.ceil(lines.length / linesRowsPerPage) - 1))}
                    onPageChange={(_, nextPage) => setLinesPage(nextPage)}
                    rowsPerPage={linesRowsPerPage}
                    onRowsPerPageChange={(e) => {
                      setLinesRowsPerPage(parseInt(e.target.value, 10))
                      setLinesPage(0)
                    }}
                    rowsPerPageOptions={[10, 25, 50]}
                    labelRowsPerPage="Số dòng/trang"
                    labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
                    sx={{ border: '1px solid #d8dced', borderTop: 0, borderRadius: '0 0 4px 4px', bgcolor: 'background.paper' }}
                  />
                )}

                {/* Tóm tắt tổng số lượng & tổng giá trị phiếu nhập */}
                <Box
                  sx={{
                    mt: 1.5,
                    p: 1.5,
                    bgcolor: 'action.hover',
                    border: '1px solid',
                    borderColor: 'divider',
                    borderRadius: 1,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 2,
                  }}
                >
                  <Stack direction="row" spacing={1.5} flexWrap="wrap">
                    <Chip size="small" label={`Số dòng hàng: ${lines.length}`} sx={{ fontWeight: 600 }} />
                    <Chip size="small" label={`Tổng số lượng: ${summary.totalQty.toLocaleString('vi-VN')}`} sx={{ fontWeight: 600 }} />
                    {summary.giftLines > 0 && (
                      <Chip
                        size="small"
                        color="info"
                        variant="outlined"
                        label={`Hàng cho tặng (0₫): ${summary.giftLines} dòng`}
                        sx={{ fontWeight: 600 }}
                      />
                    )}
                  </Stack>
                  <Typography sx={{ fontWeight: 800, fontSize: 16, color: '#1F3A5F' }}>
                    Tổng giá trị phiếu: {summary.totalAmount.toLocaleString('vi-VN')} ₫
                  </Typography>
                </Box>
              </Box>
            )}

            {initialLoading && (
              <Typography sx={{ mt: 1 }} color="text.secondary">
                Đang tải dữ liệu…
              </Typography>
            )}

            {/* Các nút bấm hành động */}
            <Box sx={{ mt: 3, display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
              <Button
                onClick={leavePage}
                sx={{ textTransform: 'none' }}
              >
                Hủy
              </Button>

              {editId && (
                <Button
                  color="error"
                  variant="outlined"
                  startIcon={<CancelIcon />}
                  disabled={loading}
                  onClick={handleCancelAndRecreate}
                  sx={{ textTransform: 'none' }}
                >
                  Hủy phiếu và tạo phiếu mới
                </Button>
              )}

              <Button
                type="submit"
                variant="contained"
                disabled={loading || initialLoading}
                sx={{ textTransform: 'none', fontWeight: 600, bgcolor: '#1F3A5F' }}
              >
                {loading ? 'Đang lưu…' : editId ? 'Lưu thay đổi' : 'Lưu và nhập kho'}
              </Button>
            </Box>
          </CardContent>
        </Card>
      </>
      {declareRow && (
        <DeclareComponentDialog
          row={declareRow}
          categories={categoryOptions}
          roomId={roomId}
          labRooms={receivingLabs}
          catalog={components}
          onClose={() => setDeclareRow(null)}
          onDeclared={handleDeclared}
        />
      )}
      <ConfirmDialog request={confirmRequest} onClose={() => setConfirmRequest(null)} />

      <Dialog
        open={Boolean(pendingImport)}
        onClose={() => setPendingImport(null)}
        maxWidth={pendingImport?.step === 'conflict' ? 'md' : 'xs'}
        fullWidth
      >
        {pendingImport?.step === 'mode' && (
          <>
            <DialogTitle sx={{ fontWeight: 800, fontSize: 16 }}>Đọc file Excel</DialogTitle>
            <DialogContent>
              <Typography sx={{ fontSize: 14, color: '#3d4556', lineHeight: 1.6 }}>
                Phiếu đang có {pendingImport.filledCount} dòng hàng. Bạn muốn làm gì với {pendingImport.fileLines.length} dòng
                từ file "{pendingImport.fileName}"?
              </Typography>
              <Typography sx={{ fontSize: 13, color: '#64748b', mt: 1.5, lineHeight: 1.6 }}>
                <strong>Thêm vào phiếu:</strong> giữ các dòng đang có, thêm dòng mới từ file. Linh kiện nào có ở cả hai (cùng tủ) mà khác số lượng, giá hoặc serial thì sẽ hỏi bạn giữ bên nào.
                <br />
                <strong>Thay toàn bộ:</strong> xóa các dòng đang có, chỉ giữ dòng trong file.
              </Typography>
            </DialogContent>
            <DialogActions sx={{ px: 3, py: 1.5 }}>
              <Button onClick={() => setPendingImport(null)} sx={{ textTransform: 'none' }}>
                Hủy
              </Button>
              <Button variant="outlined" color="warning" onClick={replaceWithFile} sx={{ textTransform: 'none', fontWeight: 700 }}>
                Thay toàn bộ
              </Button>
              <Button variant="contained" onClick={appendFromFile} sx={{ textTransform: 'none', fontWeight: 700 }}>
                Thêm vào phiếu
              </Button>
            </DialogActions>
          </>
        )}

        {pendingImport?.step === 'conflict' && (
          <>
            <DialogTitle sx={{ fontWeight: 800, fontSize: 16 }}>
              Có {pendingImport.conflicts.length} linh kiện đã có trên phiếu
            </DialogTitle>
            <DialogContent>
              <Typography sx={{ fontSize: 14, color: '#3d4556', mb: 1.5 }}>
                Các dòng dưới đây trùng linh kiện và tủ nhưng khác nội dung. Chọn giữ dòng đang có trên phiếu hay lấy theo file.
              </Typography>
              <TableContainer sx={{ border: '1px solid #e2e8f0', borderRadius: 1 }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700 }}>Linh kiện</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Trên phiếu</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Trong file</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {pendingImport.conflicts.map((conflict) => (
                      <TableRow key={conflict.existing.key}>
                        <TableCell>{lineLabel(conflict.existing)}</TableCell>
                        <TableCell>{lineSummary(conflict.existing)}</TableCell>
                        <TableCell>{lineSummary(conflict.incoming)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              {(pendingImport.additions.length > 0 || pendingImport.identical.length > 0) && (
                <Typography sx={{ fontSize: 13, color: '#64748b', mt: 1.5 }}>
                  Ngoài ra: thêm {pendingImport.additions.length} dòng mới, bỏ qua {pendingImport.identical.length} dòng giống hệt.
                </Typography>
              )}
            </DialogContent>
            <DialogActions sx={{ px: 3, py: 1.5 }}>
              <Button onClick={() => setPendingImport(null)} sx={{ textTransform: 'none' }}>
                Hủy
              </Button>
              <Button
                variant="outlined"
                onClick={() => finishAppend(pendingImport, 'file')}
                sx={{ textTransform: 'none', fontWeight: 700 }}
              >
                Lấy theo file
              </Button>
              <Button
                variant="contained"
                onClick={() => finishAppend(pendingImport, 'keep')}
                sx={{ textTransform: 'none', fontWeight: 700 }}
              >
                Giữ dòng trên phiếu
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </PortalLayout>
  )
}
