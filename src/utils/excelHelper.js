import * as XLSX from 'xlsx'
import ExcelJS from 'exceljs'
import {
  generateComponentShortCode,
  getDisplayCode,
  getComponentLatestPrice,
  normalizeSearchText,
} from '../pages/Components/componentHelpers'
import { parseFlexibleDateToYmd } from './dateFormatting'
import { trackingTypeLabel } from './trackingTypeLabel'

/**
 * Chuẩn hóa tên cột để đọc linh hoạt cả tiêu đề tiếng Việt có dấu, không dấu và tiếng Anh.
 */
function pickCell(row, aliases = []) {
  const keys = Object.keys(row || {})
  for (const alias of aliases) {
    const normAlias = normalizeSearchText(alias)
    const matchedKey = keys.find((k) => normalizeSearchText(k) === normAlias)
    if (matchedKey !== undefined && row[matchedKey] !== undefined && row[matchedKey] !== null) {
      return row[matchedKey]
    }
  }
  for (const alias of aliases) {
    const normAlias = normalizeSearchText(alias)
    const matchedKey = keys.find((k) => normalizeSearchText(k).includes(normAlias))
    if (matchedKey !== undefined && row[matchedKey] !== undefined && row[matchedKey] !== null) {
      return row[matchedKey]
    }
  }
  return ''
}

function parseBoolFlag(value) {
  if (typeof value === 'boolean') return value
  const raw = String(value || '').trim()
  if (['✓', '✔', '☑', '✅'].includes(raw)) return true
  const text = normalizeSearchText(raw)
  return ['co', 'yes', 'true', '1', 'x', 'tang', 'cho tang', 'mien phi', 'gift'].includes(text)
}

/**
 * Đọc số từ ô Excel, chấp nhận cách viết Việt Nam: "1.500.000", "1.500.000 đ", "1,500,000", "2,5", "10 cái".
 * Không đọc được thì trả fallback (không tự đoán).
 */
function parseNumberStrict(value, fallback = '') {
  if (value === '' || value === null || value === undefined) return fallback
  if (typeof value === 'number') return value
  let text = String(value).trim().replace(/\s+/g, '').replace(/[^\d.,-]+$/u, '')
  if (!text) return fallback
  if (/^-?\d{1,3}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, '')
  else if (/^-?\d{1,3}(,\d{3})+$/.test(text)) text = text.replace(/,/g, '')
  else if (/^-?\d+,\d+$/.test(text)) text = text.replace(',', '.')
  if (!/^-?\d+(\.\d+)?$/.test(text)) return fallback
  const num = Number(text)
  return Number.isFinite(num) ? num : fallback
}

/**
 * Loại quản lý ghi trong Excel (mã hoặc tiếng Việt). Không nhận ra thì trả '' để dòng báo lỗi, không tự đoán.
 */
export function parseTrackingType(value) {
  const text = normalizeSearchText(value)
  if (text.includes('high') || text.includes('gia thanh cao') || text.includes('gia tri cao')) return 'HIGH_VALUE'
  if (text.includes('reus') || text.includes('tai su dung')) return 'REUSABLE'
  if (text.includes('consum') || text.includes('tieu hao')) return 'CONSUMABLE'
  return ''
}

// ============================================================================
// 1. TEMPLATE & PARSER: NHẬP HÀNG LOẠT LINH KIỆN KHO (100% DỮ LIỆU THAM CHIẾU TỪ API)
// ============================================================================

const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0058BE' } }
const ZEBRA_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } }
const HEADER_FONT = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } }
const BODY_FONT = { name: 'Calibri', size: 11, color: { argb: 'FF0F172A' } }
const HEADER_BORDER = {
  top: { style: 'thin', color: { argb: 'FF1E3A8A' } },
  left: { style: 'thin', color: { argb: 'FF93C5FD' } },
  bottom: { style: 'medium', color: { argb: 'FF1E3A8A' } },
  right: { style: 'thin', color: { argb: 'FF93C5FD' } },
}
const CELL_BORDER = {
  top: { style: 'thin', color: { argb: 'FF000000' } },
  left: { style: 'thin', color: { argb: 'FF000000' } },
  bottom: { style: 'thin', color: { argb: 'FF000000' } },
  right: { style: 'thin', color: { argb: 'FF000000' } },
}

/** Tạo sheet với tiêu đề in đậm, nền xanh, kẻ viền bảng và cố định dòng đầu. */
function addStyledSheet(workbook, name, columns, rows = [], { blankRows = 0, zebra = true } = {}) {
  const sheet = workbook.addWorksheet(name, {
    views: [{ state: 'frozen', ySplit: 1 }],
  })
  sheet.columns = columns.map((col) => ({
    header: col.header,
    key: col.key,
    width: col.width || 20,
  }))

  const headerRow = sheet.getRow(1)
  headerRow.height = 30
  headerRow.eachCell((cell) => {
    cell.font = HEADER_FONT
    cell.fill = HEADER_FILL
    cell.border = HEADER_BORDER
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
  })

  rows.forEach((rowData, idx) => {
    const row = sheet.addRow(rowData)
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colDef = columns[colNumber - 1]
      cell.font = BODY_FONT
      cell.border = CELL_BORDER
      if (zebra && idx % 2 === 1) cell.fill = ZEBRA_FILL
      cell.alignment = {
        vertical: 'middle',
        horizontal: colDef?.align || 'left',
        wrapText: true,
      }
      if (colDef?.numFmt && typeof cell.value === 'number') {
        cell.numFmt = colDef.numFmt
      }
    })
  })

  for (let i = 0; i < blankRows; i += 1) {
    const row = sheet.addRow(columns.map(() => ''))
    row.height = 22
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colDef = columns[colNumber - 1]
      cell.font = BODY_FONT
      cell.border = CELL_BORDER
      cell.alignment = { vertical: 'middle', horizontal: colDef?.align || 'left' }
    })
  }

  return sheet
}

async function downloadWorkbook(workbook, filename) {
  const buffer = await workbook.xlsx.writeBuffer()
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/**
 * Tải file Excel mẫu (.xlsx) khai báo linh kiện kho:
 * - Sheet DanhSachLinhKien: bảng trống chuẩn cột để người dùng điền dữ liệu thật (không chèn mock data).
 * - Sheet DanhMucHeThong & LinhKienHienCo: trích xuất 100% từ API backend hiện tại để đối chiếu.
 */
export async function downloadComponentsTemplate(categories = [], existingComponents = []) {
  const columns = [
    { header: 'Tên linh kiện (*)', key: 'name', width: 34 },
    { header: 'Mã viết tắt (tự sinh nếu trống)', key: 'shortCode', width: 24 },
    { header: 'Danh mục (*)', key: 'category', width: 22 },
    { header: 'Đơn vị (*)', key: 'unit', width: 14, align: 'center' },
    { header: 'Loại quản lý (*)', key: 'trackingType', width: 20 },
    { header: 'Tồn tối thiểu (*)', key: 'minStock', width: 18, align: 'right' },
    { header: 'Thuộc lab (*)', key: 'labs', width: 20 },
    { header: 'Hãng sản xuất', key: 'manufacturer', width: 20 },
    { header: 'Mô tả', key: 'description', width: 34 },
    { header: 'Thông số kỹ thuật', key: 'specs', width: 34 },
    { header: 'Link Datasheet (NSX)', key: 'datasheetUrl', width: 30 },
    { header: 'Link YouTube hướng dẫn', key: 'youtubeUrl', width: 30 },
    { header: 'Link PDF hướng dẫn', key: 'pdfUrl', width: 30 },
  ]

  const guideRows = [
    {
      'Cột dữ liệu': 'Tên linh kiện (*)',
      'Bắt buộc': 'Có',
      'Ghi chú / Quy định': 'Tên đầy đủ của linh kiện thực tế cần khai báo vào kho.',
    },
    {
      'Cột dữ liệu': 'Mã viết tắt (tự sinh nếu trống)',
      'Bắt buộc': 'Không',
      'Ghi chú / Quy định': 'Mã viết tắt để tìm kiếm nhanh. Nếu để trống hệ thống sẽ tự sinh từ tên linh kiện.',
    },
    {
      'Cột dữ liệu': 'Danh mục (*)',
      'Bắt buộc': 'Có',
      'Ghi chú / Quy định':
        categories.length > 0
          ? `Chọn đúng tên từ sheet DanhMucHeThong: ${categories.map((c) => c.categoryName).join(', ')}`
          : 'Nhập tên danh mục đang có trong hệ thống.',
    },
    {
      'Cột dữ liệu': 'Đơn vị (*)',
      'Bắt buộc': 'Có',
      'Ghi chú / Quy định': 'Đơn vị tính của linh kiện (cái, chiếc, bộ, gói, cuộn, hộp...).',
    },
    {
      'Cột dữ liệu': 'Loại quản lý (*)',
      'Bắt buộc': 'Có',
      'Ghi chú / Quy định': 'Một trong 3 giá trị: Tiêu hao, Tái sử dụng, Giá trị cao (có Serial).',
    },
    {
      'Cột dữ liệu': 'Tồn tối thiểu (*)',
      'Bắt buộc': 'Có',
      'Ghi chú / Quy định':
        'Số nguyên >= 0. Tồn kho dưới mức này sẽ báo "Sắp hết", nhập 0 nếu không cần giữ sẵn. Đơn giá không khai báo ở đây: giá lấy theo phiếu nhập kho.',
    },
    {
      'Cột dữ liệu': 'Thuộc lab (*)',
      'Bắt buộc': 'Có',
      'Ghi chú / Quy định':
        'Mã lab nhận linh kiện này, nhiều lab thì cách nhau dấu phẩy. VD: LAB-01 hoặc LAB-01, LAB-03. Linh kiện chưa thuộc lab nào thì chưa nhập kho được.',
    },
    {
      'Cột dữ liệu': 'Thông số kỹ thuật',
      'Bắt buộc': 'Không',
      'Ghi chú / Quy định':
        'Ghi dạng "Tên: giá trị", các thông số cách nhau bằng dấu chấm phẩy. VD: Điện áp: 3.3V; Giao tiếp: I2C',
    },
    {
      'Cột dữ liệu': 'Link Datasheet (NSX)',
      'Bắt buộc': 'Không',
      'Ghi chú / Quy định': 'Tài liệu kỹ thuật từ nhà sản xuất (pinout, điện áp, kích thước).',
    },
    {
      'Cột dữ liệu': 'Link YouTube hướng dẫn',
      'Bắt buộc': 'Không',
      'Ghi chú / Quy định': 'Video YouTube hướng dẫn sử dụng / đấu nối.',
    },
    {
      'Cột dữ liệu': 'Link PDF hướng dẫn',
      'Bắt buộc': 'Không',
      'Ghi chú / Quy định': 'Đường dẫn tài liệu PDF bài thực hành / hướng dẫn sử dụng.',
    },
  ]

  const wb = new ExcelJS.Workbook()
  addStyledSheet(wb, 'DanhSachLinhKien', columns, [], { blankRows: 25 })
  addStyledSheet(
    wb,
    'HuongDan',
    [
      { header: 'Cột dữ liệu', key: 'col', width: 30 },
      { header: 'Bắt buộc', key: 'req', width: 14, align: 'center' },
      { header: 'Ghi chú / Quy định', key: 'note', width: 80 },
    ],
    guideRows.map((g) => ({ col: g['Cột dữ liệu'], req: g['Bắt buộc'], note: g['Ghi chú / Quy định'] })),
  )

  if (categories.length > 0) {
    addStyledSheet(
      wb,
      'DanhMucHeThong',
      [
        { header: 'STT', key: 'stt', width: 8, align: 'center' },
        { header: 'Tên danh mục', key: 'name', width: 34 },
        { header: 'Số linh kiện hiện có', key: 'count', width: 22, align: 'right' },
      ],
      categories.map((c, idx) => ({ stt: idx + 1, name: c.categoryName, count: c.componentCount ?? 0 })),
    )
  }

  if (existingComponents.length > 0) {
    addStyledSheet(
      wb,
      'LinhKienHienCo',
      [
        { header: 'Mã linh kiện', key: 'code', width: 20 },
        { header: 'Tên linh kiện', key: 'name', width: 38 },
        { header: 'Danh mục', key: 'cat', width: 22 },
        { header: 'Đơn vị', key: 'unit', width: 12, align: 'center' },
        { header: 'Loại quản lý', key: 'type', width: 18 },
        { header: 'Thuộc lab', key: 'labs', width: 20 },
        { header: 'Giá nhập gần nhất (VNĐ)', key: 'price', width: 24, align: 'right', numFmt: '#,##0' },
      ],
      existingComponents.map((c) => ({
        code: getDisplayCode(c),
        name: c.componentName || '',
        cat: c.categoryName || '',
        unit: c.unit || '',
        type: trackingTypeLabel(c.trackingType),
        labs: (c.roomCodes || []).join(', '),
        price: c.latestUnitPrice ?? '',
      })),
    )
  }

  await downloadWorkbook(wb, 'SmartLabKit_Template_LinhKien.xlsx')
}

/**
 * Đọc file Excel (.xlsx, .xls, .csv) danh sách linh kiện cần tạo hàng loạt.
 */
export async function parseComponentsExcel(file) {
  const buffer = await file.arrayBuffer()
  const wb = XLSX.read(buffer, { type: 'array' })
  const sheetName = wb.SheetNames.find((n) => normalizeSearchText(n).includes('linhkien')) || wb.SheetNames[0]
  const ws = wb.Sheets[sheetName]
  const rawRows = XLSX.utils.sheet_to_json(ws, { defval: '' })

  return rawRows
    .map((row, idx) => {
      const componentName = String(
        pickCell(row, ['Tên linh kiện', 'componentName', 'ten linh kien', 'name'])
      ).trim()
      const categoryName = String(
        pickCell(row, ['Danh mục', 'categoryName', 'category', 'danh muc'])
      ).trim()
      const rawShortCode = String(
        pickCell(row, ['Mã viết tắt', 'shortCode', 'componentCode', 'ma viet tat', 'ma linh kien', 'code'])
      )
        .trim()
        .toUpperCase()
      const unit = String(pickCell(row, ['Đơn vị', 'unit', 'don vi'])).trim() || 'cái'
      const rawTracking = String(
        pickCell(row, ['Loại quản lý', 'trackingType', 'loai quan ly', 'type'])
      )
      const trackingType = parseTrackingType(rawTracking)

      const minStockRaw = pickCell(row, ['Tồn tối thiểu', 'minStock', 'ton toi thieu'])
      const minStock = parseNumberStrict(minStockRaw, '')
      const labCodes = String(pickCell(row, ['Thuộc lab', 'roomCodes', 'thuoc lab', 'lab']))
        .split(/[,;]/)
        .map((code) => code.trim().toUpperCase())
        .filter(Boolean)
      const manufacturer = String(pickCell(row, ['Hãng sản xuất', 'manufacturer', 'hang san xuat'])).trim()
      const description = String(pickCell(row, ['Mô tả', 'description', 'mo ta'])).trim()
      const specifications = String(pickCell(row, ['Thông số kỹ thuật', 'specifications', 'thong so'])).trim()
      const datasheetUrl = String(pickCell(row, ['Link Datasheet', 'datasheetUrl', 'datasheet'])).trim()
      const youtubeUrl = String(pickCell(row, ['Link YouTube', 'youtubeUrl', 'youtube', 'video'])).trim()
      const pdfGuideUrl = String(pickCell(row, ['Link PDF hướng dẫn', 'pdfGuideUrl', 'pdf huong dan', 'tutorial pdf'])).trim()

      return {
        rowNumber: idx + 2,
        componentName,
        shortCode: rawShortCode || generateComponentShortCode(componentName, categoryName),
        categoryName,
        unit,
        trackingType,
        rawTracking: rawTracking.trim(),
        minStock: minStock === '' ? '' : String(minStock),
        labCodes,
        manufacturer,
        description,
        specifications,
        datasheetUrl,
        youtubeUrl,
        pdfGuideUrl,
      }
    })
    .filter((r) => r.componentName || r.categoryName || r.shortCode)
}

// ============================================================================
// 2. TEMPLATE & PARSER: LẬP PHIẾU NHẬP KHO TỪ EXCEL (100% TỪ API)
// ============================================================================

/**
 * Tải file Excel mẫu (.xlsx) lập phiếu nhập kho:
 * - Sheet PhieuNhapKho: bảng trống chuẩn cột để nhập dòng hàng thực tế (không chèn giá/linh kiện giả).
 * - Sheet DanhSachLinhKien & DanhSachTu: lấy trực tiếp từ API để người dùng copy đúng mã.
 */
export async function downloadStockReceiptTemplate(components = [], cabinets = []) {
  const activeCabinets = cabinets.filter((c) => c.isActive !== false)
  const columns = [
    { header: 'Mã linh kiện (*)', key: 'code', width: 22 },
    { header: 'Tên linh kiện (tham khảo)', key: 'name', width: 34 },
    { header: 'Số lượng (*)', key: 'qty', width: 14, align: 'right' },
    { header: 'Đơn giá (VNĐ) (*)', key: 'price', width: 20, align: 'right' },
    { header: 'Hàng cho tặng (✓)', key: 'gift', width: 20, align: 'center' },
    { header: 'Mã tủ lưu trữ (không bắt buộc)', key: 'cabinet', width: 26 },
    { header: 'Serial (Giá trị cao, ngăn cách dấu phẩy)', key: 'serial', width: 36 },
    { header: 'Version (Giá trị cao)', key: 'version', width: 20 },
    { header: 'Bảo hành đến (YYYY-MM-DD)', key: 'warranty', width: 24, align: 'center' },
  ]

  const guideRows = [
    { 'Cột dữ liệu': 'Mã linh kiện (*)', 'Bắt buộc': 'Có', 'Ghi chú': 'Lấy đúng Mã linh kiện từ sheet DanhSachLinhKien (dữ liệu trực tiếp từ API hệ thống).' },
    { 'Cột dữ liệu': 'Số lượng (*)', 'Bắt buộc': 'Có', 'Ghi chú': 'Số nguyên dương >= 1.' },
    { 'Cột dữ liệu': 'Đơn giá (VNĐ) (*)', 'Bắt buộc': 'Có', 'Ghi chú': 'Linh kiện mua thường bắt buộc > 0. Nếu là hàng cho tặng/tài trợ, nhập 0 và chọn ✓ ở cột Hàng cho tặng.' },
    { 'Cột dữ liệu': 'Hàng cho tặng (✓)', 'Bắt buộc': 'Không', 'Ghi chú': 'Chọn ✓ (hoặc gõ x / Có) nếu là hàng tài trợ/cho tặng (đơn giá = 0₫); để trống nếu là hàng mua.' },
    { 'Cột dữ liệu': 'Mã tủ lưu trữ (không bắt buộc)', 'Bắt buộc': 'Không', 'Ghi chú': 'Để trống: hệ thống tự chọn tủ của lab nhận hàng theo loại linh kiện. Nếu điền, lấy đúng Mã tủ từ sheet DanhSachTu.' },
    { 'Cột dữ liệu': 'Serial (Giá trị cao, ngăn cách dấu phẩy)', 'Bắt buộc': 'Nếu Giá trị cao', 'Ghi chú': 'Nhập đủ số lượng serial tương ứng số lượng máy, ngăn cách bằng dấu phẩy.' },
    { 'Cột dữ liệu': 'Version (Giá trị cao)', 'Bắt buộc': 'Nếu Giá trị cao', 'Ghi chú': 'Phiên bản phần cứng của thiết bị (VD: 1.0).' },
    { 'Cột dữ liệu': 'Bảo hành đến (YYYY-MM-DD)', 'Bắt buộc': 'Nếu Giá trị cao', 'Ghi chú': 'Định dạng YYYY-MM-DD hoặc DD/MM/YYYY, phải >= ngày nhập kho.' },
  ]

  const wb = new ExcelJS.Workbook()
  const entryRows = 25
  const wsMain = addStyledSheet(wb, 'PhieuNhapKho', columns, [], { blankRows: entryRows })

  for (let r = 2; r <= entryRows + 1; r += 1) {
    if (components.length > 0) {
      const compLastRow = components.length + 1
      wsMain.getCell(`A${r}`).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: [`DanhSachLinhKien!$A$2:$A$${compLastRow}`],
      }
      wsMain.getCell(`B${r}`).value = {
        formula: `IF(A${r}="","",IFERROR(VLOOKUP(A${r},DanhSachLinhKien!$A$2:$B$${compLastRow},2,FALSE),""))`,
      }
    }
    wsMain.getCell(`E${r}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"✓"'],
    }
    if (activeCabinets.length > 0) {
      wsMain.getCell(`F${r}`).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: [`DanhSachTu!$A$2:$A$${activeCabinets.length + 1}`],
      }
    }
  }
  addStyledSheet(
    wb,
    'HuongDan',
    [
      { header: 'Cột dữ liệu', key: 'col', width: 34 },
      { header: 'Bắt buộc', key: 'req', width: 18, align: 'center' },
      { header: 'Ghi chú', key: 'note', width: 76 },
    ],
    guideRows.map((g) => ({ col: g['Cột dữ liệu'], req: g['Bắt buộc'], note: g['Ghi chú'] })),
  )

  if (components.length > 0) {
    addStyledSheet(
      wb,
      'DanhSachLinhKien',
      [
        { header: 'Mã linh kiện', key: 'code', width: 22 },
        { header: 'Tên linh kiện', key: 'name', width: 40 },
        { header: 'Danh mục', key: 'cat', width: 22 },
        { header: 'Loại quản lý', key: 'type', width: 18 },
        { header: 'Giá nhập gần nhất (VNĐ)', key: 'price', width: 24, align: 'right', numFmt: '#,##0' },
      ],
      components.map((c) => ({
        code: getDisplayCode(c),
        name: c.componentName || '',
        cat: c.categoryName || '',
        type: trackingTypeLabel(c.trackingType),
        price: getComponentLatestPrice(c) || '',
      })),
    )
  }

  if (activeCabinets.length > 0) {
    addStyledSheet(
      wb,
      'DanhSachTu',
      [
        { header: 'Mã tủ', key: 'code', width: 18 },
        { header: 'Tên tủ', key: 'name', width: 30 },
        { header: 'Phòng Lab', key: 'room', width: 24 },
      ],
      activeCabinets.map((cab) => ({
        code: cab.cabinetCode || '',
        name: cab.cabinetName || cab.name || '',
        room: cab.labRoomName || cab.roomName || cab.roomCode || '',
      })),
    )
  }

  await downloadWorkbook(wb, 'SmartLabKit_Template_PhieuNhapKho.xlsx')
}

/**
 * Đọc file Excel (.xlsx, .xls, .csv) danh sách dòng hàng phiếu nhập kho.
 */
export async function parseStockReceiptExcel(file) {
  const buffer = await file.arrayBuffer()
  const wb = XLSX.read(buffer, { type: 'array' })
  const sheetName = wb.SheetNames.find((n) => normalizeSearchText(n).includes('phieunhap')) || wb.SheetNames[0]
  const ws = wb.Sheets[sheetName]
  const rawRows = XLSX.utils.sheet_to_json(ws, { defval: '' })

  return rawRows
    .map((row, idx) => {
      const componentCode = String(
        pickCell(row, ['Mã linh kiện', 'componentCode', 'ma linh kien', 'code'])
      ).trim()
      const componentName = String(
        pickCell(row, ['Tên linh kiện', 'componentName', 'ten linh kien', 'name'])
      ).trim()
      const quantity = parseNumberStrict(pickCell(row, ['Số lượng', 'quantity', 'so luong', 'sl']), '')
      const unitPrice = parseNumberStrict(pickCell(row, ['Đơn giá', 'unitPrice', 'don gia', 'price']), '')
      const isGift = parseBoolFlag(pickCell(row, ['Hàng cho tặng', 'Cho tặng', 'isGift', 'gift', 'cho tang']))
      const cabinetCode = String(
        pickCell(row, ['Mã tủ lưu trữ', 'Mã tủ', 'Tủ lưu trữ', 'cabinetCode', 'cabinet', 'ma tu'])
      ).trim()
      const serialRaw = String(pickCell(row, ['Serial', 'serialNumbers', 'so serial'])).trim()
      const serialsText = serialRaw
        ? serialRaw
            .split(/[,;\n]+/)
            .map((s) => s.trim())
            .filter(Boolean)
            .join('\n')
        : ''
      const version = String(pickCell(row, ['Version', 'Phiên bản', 'hardwareVersion'])).trim()
      const rawWarranty = pickCell(row, ['Bảo hành đến', 'warrantyExpiresAt', 'bao hanh'])
      const warrantyExpiresAt = parseFlexibleDateToYmd(rawWarranty) || ''

      return {
        rowNumber: idx + 2,
        componentCode,
        componentName,
        quantity: quantity === '' ? '' : String(quantity),
        unitPrice: isGift ? '0' : unitPrice === '' ? '' : String(unitPrice),
        isGift,
        cabinetCode,
        serialsText,
        version,
        warrantyExpiresAt,
      }
    })
    .filter((r) => r.componentCode || r.componentName || r.quantity !== '')
}
