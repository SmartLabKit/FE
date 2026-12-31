import { inventoryService } from '../../services/inventoryService'
import { reportService } from '../../services/reportService'
import { isLabRoomActive, labLabel } from '../../utils/labLabel'
import { getAllPages } from '../../utils/pagination'
import { groupIssueTypeCounts, issueTypeLabel } from '../IssueReports/issueReportLabels'
import { calcTurnover, filterBorrowedComponents, loadInOutBalance, loadInventoryStock, loadPeriodActivity, loadPeriodStock, STOCK_FILTERS, summarizePeriodReport } from './reportData'
import { formatDate, formatDayString, formatMonth, getRows, toLabel } from './reportFormat'

const TRACKING_TYPE_LABELS = {
  CONSUMABLE: 'Tiêu hao',
  REUSABLE: 'Tái sử dụng',
  HIGH_VALUE: 'Giá trị cao',
}
const trackingLabel = (type) => TRACKING_TYPE_LABELS[String(type || '').toUpperCase()] || toLabel(type)

const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3A5F' } }
const ZEBRA_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } }
const THIN_BORDER = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
}
const HEADER_BORDER = {
  top: { style: 'thin', color: { argb: 'FF1F3A5F' } },
  left: { style: 'thin', color: { argb: 'FF334E73' } },
  bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
  right: { style: 'thin', color: { argb: 'FF334E73' } },
}

const TOTAL_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } }
const TOTAL_BORDER = {
  top: { style: 'medium', color: { argb: 'FF1F3A5F' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'medium', color: { argb: 'FF1F3A5F' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
}

function colLetter(colNumber) {
  let n = colNumber
  let s = ''
  while (n > 0) {
    const r = (n - 1) % 26
    s = String.fromCharCode(65 + r) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

function addStyledSheet(wb, sheetName, title, periodLabel, columns, rows, { includeTotal = true, totals = {} } = {}) {
  const ws = wb.addWorksheet(sheetName.slice(0, 31), {
    views: [{ state: 'frozen', ySplit: 4 }],
  })

  const colCount = columns.length
  ws.columns = columns.map((col) => ({ key: col.key, width: col.width || 16 }))

  // Hàng 1: Tiêu đề báo cáo
  ws.mergeCells(1, 1, 1, colCount)
  const titleCell = ws.getCell(1, 1)
  titleCell.value = title
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF0F172A' } }
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' }
  ws.getRow(1).height = 26

  // Hàng 2: Khoảng thời gian / ghi chú
  ws.mergeCells(2, 1, 2, colCount)
  const subCell = ws.getCell(2, 1)
  subCell.value = periodLabel
  subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF64748B' } }
  subCell.alignment = { vertical: 'middle', horizontal: 'left' }
  ws.getRow(2).height = 18

  // Hàng 3: Khoảng trống nhỏ
  ws.getRow(3).height = 8

  // Hàng 4: Header bảng
  const headerRow = ws.getRow(4)
  headerRow.height = 26
  columns.forEach((col, i) => {
    const cell = headerRow.getCell(i + 1)
    cell.value = col.header
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = HEADER_FILL
    cell.border = HEADER_BORDER
    cell.alignment = { vertical: 'middle', horizontal: col.align || 'left', wrapText: true }
  })

  // Dữ liệu
  if (rows.length === 0) {
    ws.mergeCells(5, 1, 5, colCount)
    const emptyCell = ws.getCell(5, 1)
    emptyCell.value = 'Không có dữ liệu trong khoảng thời gian này.'
    emptyCell.font = { name: 'Calibri', size: 11, italic: true, color: { argb: 'FF64748B' } }
    emptyCell.alignment = { vertical: 'middle', horizontal: 'center' }
    emptyCell.border = THIN_BORDER
    ws.getRow(5).height = 24
    return
  }

  rows.forEach((rowData, rowIdx) => {
    const excelRow = ws.getRow(5 + rowIdx)
    let maxLines = 1
    const isZebra = rowIdx % 2 === 1
    columns.forEach((col, colIdx) => {
      const cell = excelRow.getCell(colIdx + 1)
      cell.value = rowData[col.key] ?? ''
      cell.font = { name: 'Calibri', size: 11, color: { argb: 'FF0F172A' } }
      cell.border = THIN_BORDER
      if (isZebra) cell.fill = ZEBRA_FILL
      cell.alignment = {
        vertical: 'middle',
        horizontal: col.align || 'left',
        wrapText: Boolean(col.wrap),
      }
      if (col.wrap && typeof cell.value === 'string' && cell.value.length > 0) {
        const estWidth = Math.max(12, (col.width || 20) - 2)
        const lines = Math.ceil(cell.value.length / estWidth)
        if (lines > maxLines) maxLines = lines
      }
      const numFmt = rowData.numberFormats?.[col.key] ?? col.numFmt
      if (numFmt && typeof cell.value === 'number') {
        cell.numFmt = numFmt
      }
    })
    excelRow.height = maxLines > 1 ? Math.min(80, maxLines * 17 + 6) : 22
  })

  // Hàng TỔNG CỘNG ở cuối bảng (dùng công thức SUM thật trong Excel, hoặc đếm tổng số dòng nếu không có cột cộng)
  if (includeTotal) {
    const firstDataRow = 5
    const lastDataRow = 4 + rows.length
    const totalRow = ws.getRow(lastDataRow + 1)
    totalRow.height = 24
    const labelColIdx = columns[0]?.key === 'stt' && columns.length > 1 ? 1 : 0
    const hasSummable = columns.some((c) => c.numFmt && c.sum !== false)

    columns.forEach((col, colIdx) => {
      const cell = totalRow.getCell(colIdx + 1)
      cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } }
      cell.fill = TOTAL_FILL
      cell.border = TOTAL_BORDER
      cell.alignment = { vertical: 'middle', horizontal: col.align || 'left' }

      if (colIdx === labelColIdx) {
        cell.value = hasSummable ? 'TỔNG CỘNG' : `TỔNG CỘNG (${rows.length.toLocaleString('vi-VN')} dòng)`
      } else if (Object.hasOwn(totals, col.key)) {
        cell.value = totals[col.key]
        cell.numFmt = col.numFmt
      } else if (col.numFmt && col.sum !== false) {
        const letter = colLetter(colIdx + 1)
        const cachedSum = rows.reduce((acc, r) => acc + (Number(r[col.key]) || 0), 0)
        cell.value = { formula: `SUM(${letter}${firstDataRow}:${letter}${lastDataRow})`, result: cachedSum }
        cell.numFmt = col.numFmt
      } else {
        cell.value = ''
      }
    })
  }
}

async function downloadWorkbook(wb, filename) {
  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}

function fileSuffix(fromDate, toDate) {
  return [fromDate, toDate].filter(Boolean).join('_') || 'hien_tai'
}

function periodText(fromDate, toDate) {
  if (fromDate && toDate) {
    return `Khoảng thời gian: ${formatDayString(fromDate)} – ${formatDayString(toDate)} · Xuất bởi SmartLabKit`
  }
  return 'Số liệu hiện tại · Xuất bởi SmartLabKit'
}

export async function exportActiveReportTab({
  tab,
  filters,
  isLecturerOnly = false,
  isLabStaffOnly = false,
  canSeeMoney = false,
  receiptGroupBy = 'month',
  labRooms = [],
  viewOptions = {},
}) {
  const { fromDate, toDate, roomId } = filters || {}
  const period = { fromDate, toDate, roomId }
  const suffix = fileSuffix(fromDate, toDate)
  const selectedRoom = labRooms.find((room) => room.roomId === roomId)
  const roomLabel = selectedRoom ? labLabel(selectedRoom) : isLabStaffOnly ? 'Các lab phụ trách' : canSeeMoney ? 'Tất cả phòng Lab' : ''
  const pLabel = [periodText(fromDate, toDate), roomLabel].filter(Boolean).join(' · ')

  const ExcelJSModule = await import('exceljs')
  const ExcelJS = ExcelJSModule.default || ExcelJSModule
  const wb = new ExcelJS.Workbook()
  wb.creator = 'SmartLabKit'
  wb.created = new Date()

  if (tab === 'in-out-balance') {
    const { search = '', onlyWithActivity = true } = viewOptions
    const activeLabs = labRooms.filter(isLabRoomActive)
    const [balanceRes, labRows] = await Promise.all([
      loadInOutBalance({ ...period, onlyWithActivity, search: search.trim() || undefined }),
      !roomId && activeLabs.length > 1
        ? Promise.all(
            activeLabs.map(async (room) => {
              const res = await reportService.getInOutBalance({
                fromDate,
                toDate,
                roomId: room.roomId,
                onlyWithActivity: false,
                page: 1,
                size: 1,
              })
              const openingQty = Number(res?.totalOpeningQty || 0)
              const inQty = Number(res?.totalInQty || 0)
              const outQty = Number(res?.totalOutQty || 0)
              const closingQty = Number(res?.totalClosingQty || 0)
              const avgStock = (openingQty + closingQty) / 2
              const turnover = calcTurnover(outQty, openingQty, closingQty)
              return {
                roomCode: room.roomCode || '',
                roomName: room.roomName || '',
                openingQty,
                inQty,
                outQty,
                closingQty,
                avgStock,
                turnover,
              }
            }),
          ).then((list) => list.sort((a, b) => (b.turnover ?? -1) - (a.turnover ?? -1)))
        : Promise.resolve([]),
    ])

    const items = balanceRes?.items?.items || []
    const balanceCols = [
      { key: 'stt', header: 'STT', width: 7, align: 'center' },
      { key: 'componentCode', header: 'Mã linh kiện', width: 18 },
      { key: 'componentName', header: 'Tên linh kiện', width: 38, wrap: true },
      { key: 'unit', header: 'ĐVT', width: 10, align: 'center' },
      { key: 'openingQty', header: 'Tồn đầu kỳ', width: 13, align: 'right', numFmt: '#,##0' },
      { key: 'inQty', header: 'Nhập trong kỳ', width: 14, align: 'right', numFmt: '#,##0' },
      { key: 'outQty', header: 'Xuất trong kỳ', width: 14, align: 'right', numFmt: '#,##0' },
      { key: 'closingQty', header: 'Tồn cuối kỳ', width: 13, align: 'right', numFmt: '#,##0' },
      { key: 'turnover', header: 'Hệ số quay vòng', width: 17, align: 'right', numFmt: '0.00', sum: false },
      ...(canSeeMoney
        ? [{ key: 'closingValue', header: 'Giá trị cuối kỳ (₫)', width: 20, align: 'right', numFmt: '#,##0' }]
        : []),
    ]

    addStyledSheet(
      wb,
      'XuatNhapTon',
      'BÁO CÁO XUẤT – NHẬP – TỒN KHO',
      [pLabel, search.trim() && `Tìm: ${search.trim()}`].filter(Boolean).join(' · '),
      balanceCols,
      items.map((row, idx) => {
        const turnover = calcTurnover(row.outQty, row.openingQty, row.closingQty)
        return {
          stt: idx + 1,
          componentCode: row.componentCode || '',
          componentName: row.componentName || '',
          unit: row.unit || '',
          openingQty: Number(row.openingQty || 0),
          inQty: Number(row.inQty || 0),
          outQty: Number(row.outQty || 0),
          closingQty: Number(row.closingQty || 0),
          turnover,
          ...(canSeeMoney ? { closingValue: Number(row.closingValue || 0) } : {}),
        }
      }),
      { totals: { turnover: calcTurnover(balanceRes.totalOutQty, balanceRes.totalOpeningQty, balanceRes.totalClosingQty) } }
    )

    if (labRows.length > 0) {
      addStyledSheet(
        wb,
        'VongQuayTheoLab',
        'HỆ SỐ QUAY VÒNG KHO THEO PHÒNG LAB',
        pLabel,
        [
          { key: 'stt', header: 'STT', width: 7, align: 'center' },
          { key: 'roomCode', header: 'Mã Lab', width: 12, align: 'center' },
          { key: 'roomName', header: 'Tên phòng Lab', width: 32, wrap: true },
          { key: 'openingQty', header: 'Tồn đầu kỳ', width: 13, align: 'right', numFmt: '#,##0' },
          { key: 'inQty', header: 'Nhập trong kỳ', width: 14, align: 'right', numFmt: '#,##0' },
          { key: 'outQty', header: 'Xuất trong kỳ', width: 14, align: 'right', numFmt: '#,##0' },
          { key: 'closingQty', header: 'Tồn cuối kỳ', width: 13, align: 'right', numFmt: '#,##0' },
          { key: 'avgStock', header: 'Tồn bình quân', width: 15, align: 'right', numFmt: '#,##0.0', sum: false },
          { key: 'turnover', header: 'Hệ số quay vòng', width: 17, align: 'right', numFmt: '0.00', sum: false },
        ],
        labRows.map((row, idx) => ({
          stt: idx + 1,
          ...row,
        }))
      )
    }

    await downloadWorkbook(wb, `BaoCao_XuatNhapTon_${suffix}.xlsx`)
    return
  }

  if (tab === 'borrowing') {
    const { search = '', metric = 'totalQuantity' } = viewOptions
    const [byClassRes, topRes, overdueRes, damagesRes] = await Promise.all([
      reportService.getClassUsage(period),
      isLecturerOnly ? null : reportService.getBorrowedComponents(period),
      getAllPages(reportService.getOverdueBorrows, { roomId }),
      getAllPages(reportService.getDamages, period),
    ])

    addStyledSheet(
      wb,
      'MuonTheoLop',
      'BÁO CÁO MỨC MƯỢN LINH KIỆN THEO LỚP',
      `${pLabel} · Đang giữ tính tại thời điểm xuất`,
      [
        { key: 'stt', header: 'STT', width: 7, align: 'center' },
        { key: 'classCode', header: 'Lớp', width: 16 },
        { key: 'requestCount', header: 'Số đơn', width: 11, align: 'right', numFmt: '#,##0' },
        { key: 'teamCount', header: 'Số nhóm', width: 11, align: 'right', numFmt: '#,##0' },
        { key: 'issuedQuantity', header: 'Đã giao', width: 12, align: 'right', numFmt: '#,##0' },
        { key: 'returnedQuantity', header: 'Trả tốt', width: 12, align: 'right', numFmt: '#,##0' },
        { key: 'holdingQuantity', header: 'Đang giữ', width: 12, align: 'right', numFmt: '#,##0' },
        { key: 'damagedUnits', header: 'Hỏng', width: 10, align: 'right', numFmt: '#,##0' },
        { key: 'lostUnits', header: 'Mất', width: 10, align: 'right', numFmt: '#,##0' },
      ],
      getRows(byClassRes).map((row, idx) => ({
        stt: idx + 1,
        classCode: row.classCode || '',
        requestCount: Number(row.requestCount || 0),
        teamCount: Number(row.teamCount || 0),
        issuedQuantity: Number(row.issuedQuantity || 0),
        returnedQuantity: Number(row.returnedQuantity || 0),
        holdingQuantity: Number(row.holdingQuantity || 0),
        damagedUnits: Number(row.damagedUnits || 0),
        lostUnits: Number(row.lostUnits || 0),
      }))
    )

    if (!isLecturerOnly) {
      const componentRows = filterBorrowedComponents(getRows(topRes), search, metric)
      const orderLabel = metric === 'timesBorrowed' ? 'số đơn mượn' : 'số lượng mượn'
      addStyledSheet(
        wb,
        'LinhKienMuonNhieu',
        'THỐNG KÊ LINH KIỆN MƯỢN',
        [
          pLabel,
          `Xếp theo ${orderLabel}`,
          search.trim() && `Tìm: ${search.trim()}`,
          topRes?.limit && `Kết quả chạm giới hạn ${topRes.limit} mã của máy chủ`,
        ].filter(Boolean).join(' · '),
        [
          { key: 'stt', header: 'STT', width: 7, align: 'center' },
          { key: 'componentCode', header: 'Mã linh kiện', width: 18 },
          { key: 'componentName', header: 'Tên linh kiện', width: 38, wrap: true },
          { key: 'totalQuantity', header: 'Số lượng mượn', width: 16, align: 'right', numFmt: '#,##0' },
          { key: 'unit', header: 'Đơn vị', width: 12, align: 'center' },
          { key: 'timesBorrowed', header: 'Số đơn mượn', width: 14, align: 'right', numFmt: '#,##0', sum: false },
        ],
        componentRows.map((row, idx) => ({
          stt: idx + 1,
          componentCode: row.componentCode || '',
          componentName: row.componentName || '',
          totalQuantity: Number(row.totalQuantity || 0),
          unit: row.unit || '',
          timesBorrowed: Number(row.timesBorrowed || 0),
        }))
      )
    }

    addStyledSheet(
      wb,
      'DonQuaHan',
      'DANH SÁCH ĐƠN MƯỢN QUÁ HẠN',
      ['Tính tại thời điểm xuất báo cáo', roomLabel, 'Trễ lâu nhất trước'].filter(Boolean).join(' · '),
      [
        { key: 'stt', header: 'STT', width: 7, align: 'center' },
        { key: 'requestCode', header: 'Mã đơn', width: 20 },
        { key: 'requesterName', header: 'Người mượn', width: 24 },
        { key: 'classCode', header: 'Lớp', width: 14 },
        { key: 'projectTitle', header: 'Đề tài', width: 36, wrap: true },
        { key: 'roomCode', header: 'Lab', width: 11, align: 'center' },
        { key: 'dueDate', header: 'Hạn trả', width: 14, align: 'center' },
        { key: 'daysOverdue', header: 'Trễ (ngày)', width: 12, align: 'right', numFmt: '#,##0', sum: false },
        { key: 'outstanding', header: 'Linh kiện chưa trả', width: 46, wrap: true },
      ],
      getRows(overdueRes).map((row, idx) => ({
        stt: idx + 1,
        requestCode: row.requestCode || '',
        requesterName: row.requesterName || '',
        classCode: row.classCode || '',
        projectTitle: row.projectTitle || '',
        roomCode: row.roomCode || '',
        dueDate: formatDate(row.dueDate),
        daysOverdue: Number(row.daysOverdue || 0),
        outstanding: (row.outstandingItems || [])
          .map((item) => `${item.componentName}${item.itemCode ? ` (${item.itemCode})` : ''} x${item.quantity}`)
          .join(', '),
      }))
    )

    addStyledSheet(
      wb,
      'HuHongMat',
      'LINH KIỆN HƯ HỎNG / MẤT KHI TRẢ',
      pLabel,
      [
        { key: 'stt', header: 'STT', width: 7, align: 'center' },
        { key: 'requestCode', header: 'Mã đơn', width: 20 },
        { key: 'requesterName', header: 'Người mượn', width: 24 },
        { key: 'classCode', header: 'Lớp', width: 14 },
        { key: 'componentName', header: 'Linh kiện', width: 36, wrap: true },
        { key: 'itemCode', header: 'Mã thiết bị', width: 18 },
        { key: 'returnCondition', header: 'Tình trạng', width: 14, align: 'center' },
        { key: 'returnedAt', header: 'Ngày trả', width: 14, align: 'center' },
      ],
      getRows(damagesRes).map((row, idx) => ({
        stt: idx + 1,
        requestCode: row.requestCode || '',
        requesterName: row.requesterName || '',
        classCode: row.classCode || '',
        componentName: row.componentName || '',
        itemCode: row.itemCode || '',
        returnCondition: toLabel(row.returnCondition),
        returnedAt: formatDate(row.returnedAt),
      }))
    )

    await downloadWorkbook(wb, `BaoCao_MuonTra_${suffix}.xlsx`)
    return
  }

  if (tab === 'inventory') {
    const { status = 'Stocked', search = '', lowSearch = '', warrantyDays = 30 } = viewOptions
    const statusLabel = STOCK_FILTERS.find((item) => item.value === status)?.label
    const currentStockLabel = `Số liệu tồn kho hiện tại · ${roomLabel}`
    const [stockValueRes, stockRes, lowRes, warrantyRes] = await Promise.all([
      canSeeMoney ? reportService.getStockValue({ roomId }) : Promise.resolve(null),
      loadInventoryStock({ roomId, status, search: search.trim() || undefined }),
      getAllPages(reportService.getLowStock, { roomId, search: lowSearch.trim() || undefined }),
      getAllPages(reportService.getWarrantyExpiring, { roomId, days: warrantyDays }),
    ])

    if (canSeeMoney && stockValueRes) {
      const totalVal = Number(stockValueRes.totalValue || 0)
      const pctOf = (v) => (totalVal > 0 ? `${((Number(v || 0) / totalVal) * 100).toFixed(1)}%` : '0%')

      addStyledSheet(
        wb,
        'GiaTriKho',
        'BÁO CÁO GIÁ TRỊ TỒN KHO',
        `Thiết bị theo giá mua, vật tư tiêu hao theo giá nhập gần nhất · ${roomLabel}`,
        [
          { key: 'group', header: 'Phân loại', width: 20 },
          { key: 'name', header: 'Hạng mục', width: 38, wrap: true },
          { key: 'value', header: 'Giá trị (₫)', width: 22, align: 'right', numFmt: '#,##0' },
          { key: 'share', header: 'Tỉ lệ', width: 12, align: 'right' },
        ],
        [
          { group: 'Tổng quan', name: 'Tổng giá trị tồn kho', value: totalVal, share: '100%' },
          { group: 'Tổng quan', name: 'Thiết bị (trong kho và đang mượn)', value: Number(stockValueRes.unitValue || 0), share: pctOf(stockValueRes.unitValue) },
          { group: 'Tổng quan', name: 'Vật tư tiêu hao', value: Number(stockValueRes.consumableValue || 0), share: pctOf(stockValueRes.consumableValue) },
          ...(stockValueRes.byCategory || []).map((g) => ({
            group: 'Theo danh mục',
            name: g.key || '',
            value: Number(g.value || 0),
            share: pctOf(g.value),
          })),
          ...(stockValueRes.byRoom || []).map((g) => ({
            group: 'Theo phòng Lab',
            name: g.key || '',
            value: Number(g.value || 0),
            share: pctOf(g.value),
          })),
        ],
        { includeTotal: false }
      )
    }

    addStyledSheet(
      wb,
      'TonKho',
      'BÁO CÁO TỒN KHO LINH KIỆN',
      [currentStockLabel, statusLabel, search.trim() && `Tìm: ${search.trim()}`].filter(Boolean).join(' · '),
      [
        { key: 'stt', header: 'STT', width: 7, align: 'center' },
        { key: 'componentCode', header: 'Mã linh kiện', width: 18 },
        { key: 'componentName', header: 'Tên linh kiện', width: 38, wrap: true },
        { key: 'categoryName', header: 'Danh mục', width: 22 },
        { key: 'trackingType', header: 'Loại quản lý', width: 15, align: 'center' },
        { key: 'available', header: 'Sẵn sàng', width: 12, align: 'right', numFmt: '#,##0' },
        { key: 'borrowed', header: 'Đang mượn', width: 12, align: 'right', numFmt: '#,##0' },
        { key: 'lostOrRetired', header: 'Mất / Thanh lý', width: 15, align: 'right', numFmt: '#,##0' },
        { key: 'minStock', header: 'Tồn tối thiểu', width: 14, align: 'right', numFmt: '#,##0', sum: false },
      ],
      getRows(stockRes).map((row, idx) => ({
        stt: idx + 1,
        componentCode: row.componentCode || '',
        componentName: row.componentName || '',
        categoryName: row.categoryName || '',
        trackingType: trackingLabel(row.trackingType),
        available: Number(row.available ?? row.availableQuantity ?? 0),
        borrowed: Number(row.borrowed ?? row.borrowedQuantity ?? 0),
        lostOrRetired: Number(row.lostOrRetired ?? row.damagedOrLostQuantity ?? 0),
        minStock: Number(row.minStock ?? 0),
      }))
    )

    addStyledSheet(
      wb,
      'SapHetHang',
      'LINH KIỆN SẮP HẾT HÀNG (DƯỚI MỨC TỐI THIỂU)',
      [currentStockLabel, lowSearch.trim() && `Tìm: ${lowSearch.trim()}`].filter(Boolean).join(' · '),
      [
        { key: 'stt', header: 'STT', width: 7, align: 'center' },
        { key: 'componentCode', header: 'Mã linh kiện', width: 18 },
        { key: 'componentName', header: 'Tên linh kiện', width: 38, wrap: true },
        { key: 'categoryName', header: 'Danh mục', width: 22 },
        { key: 'available', header: 'Còn trong tủ', width: 14, align: 'right', numFmt: '#,##0' },
        { key: 'systemQuantity', header: roomId ? 'Lab đã chọn (cả đang mượn)' : 'Mọi lab (cả đang mượn)', width: 24, align: 'right', numFmt: '#,##0' },
        { key: 'minStock', header: 'Tồn tối thiểu', width: 14, align: 'right', numFmt: '#,##0', sum: false },
        { key: 'shortage', header: 'Cần mua thêm', width: 15, align: 'right', numFmt: '#,##0' },
      ],
      getRows(lowRes).map((row, idx) => ({
        stt: idx + 1,
        componentCode: row.componentCode || '',
        componentName: row.componentName || '',
        categoryName: row.categoryName || '',
        available: Number(row.available ?? row.availableQuantity ?? 0),
        systemQuantity: Number(row.systemQuantity ?? 0),
        minStock: Number(row.minStock ?? 0),
        shortage: Number(row.shortage ?? 0),
      }))
    )

    addStyledSheet(
      wb,
      'SapHetBaoHanh',
      `THIẾT BỊ SẮP HẾT BẢO HÀNH (${warrantyDays} NGÀY TỚI)`,
      `Số liệu tại thời điểm xuất · ${roomLabel}`,
      [
        { key: 'stt', header: 'STT', width: 7, align: 'center' },
        { key: 'itemCode', header: 'Mã thiết bị', width: 18 },
        { key: 'componentName', header: 'Linh kiện', width: 38, wrap: true },
        { key: 'roomCode', header: 'Lab', width: 12, align: 'center' },
        { key: 'warrantyExpiresAt', header: 'Hết bảo hành', width: 16, align: 'center' },
      ],
      getRows(warrantyRes).map((row, idx) => ({
        stt: idx + 1,
        itemCode: row.itemCode || '',
        componentName: row.componentName || '',
        roomCode: row.roomCode || '',
        warrantyExpiresAt: formatDate(row.warrantyExpiresAt),
      }))
    )

    await downloadWorkbook(wb, 'BaoCao_TonKho.xlsx')
    return
  }

  if (tab === 'receipts') {
    const groupMeta = {
      month: { header: 'Tháng', title: 'BÁO CÁO NHẬP KHO THEO THÁNG' },
      supplier: { header: 'Nhà cung cấp', title: 'BÁO CÁO NHẬP KHO THEO NHÀ CUNG CẤP' },
      category: { header: 'Danh mục', title: 'BÁO CÁO NHẬP KHO THEO DANH MỤC' },
    }[receiptGroupBy] || { header: 'Tháng / Nhóm', title: 'BÁO CÁO NHẬP KHO TRONG KỲ' }

    const [receiptRes, lossRes] = await Promise.all([
      reportService.getReceiptReport({ ...period, groupBy: receiptGroupBy }),
      reportService.getLosses(period),
    ])

    addStyledSheet(
      wb,
      'NhapKho',
      groupMeta.title,
      pLabel,
      [
        { key: 'stt', header: 'STT', width: 7, align: 'center' },
        { key: 'group', header: groupMeta.header, width: 32, wrap: true },
        { key: 'count', header: 'Số phiếu', width: 14, align: 'right', numFmt: '#,##0' },
        { key: 'amount', header: 'Thành tiền (₫)', width: 20, align: 'right', numFmt: '#,##0' },
      ],
      (receiptRes?.groups || []).map((g, idx) => ({
        stt: idx + 1,
        group: formatMonth(g.key) || '',
        count: Number(g.receiptCount ?? g.count ?? 0),
        amount: Number(g.amount ?? g.totalAmount ?? 0),
      })),
      { totals: { count: Number(receiptRes?.receiptCount || 0), amount: Number(receiptRes?.totalAmount || 0) } }
    )

    addStyledSheet(
      wb,
      'HaoHut',
      'CHI TIẾT HAO HỤT TRONG KỲ',
      pLabel,
      [
        { key: 'stt', header: 'STT', width: 7, align: 'center' },
        { key: 'componentCode', header: 'Mã linh kiện', width: 18 },
        { key: 'componentName', header: 'Linh kiện', width: 38, wrap: true },
        { key: 'trackingType', header: 'Loại quản lý', width: 15, align: 'center' },
        { key: 'lostUnits', header: 'Mất', width: 11, align: 'right', numFmt: '#,##0' },
        { key: 'retiredUnits', header: 'Thanh lý', width: 12, align: 'right', numFmt: '#,##0' },
        { key: 'adjustedOutQuantity', header: 'Điều chỉnh giảm', width: 16, align: 'right', numFmt: '#,##0' },
        { key: 'value', header: 'Giá trị (₫)', width: 18, align: 'right', numFmt: '#,##0' },
      ],
      (lossRes?.items || []).map((item, idx) => ({
        stt: idx + 1,
        componentCode: item.componentCode || '',
        componentName: item.componentName || '',
        trackingType: trackingLabel(item.trackingType),
        lostUnits: Number(item.lostUnits ?? 0),
        retiredUnits: Number(item.retiredUnits ?? 0),
        adjustedOutQuantity: Number(item.adjustedOutQuantity ?? 0),
        value: Number(item.value ?? item.totalValue ?? 0),
      }))
    )

    await downloadWorkbook(wb, `BaoCao_NhapKhoHaoHut_${suffix}.xlsx`)
    return
  }

  if (tab === 'issues') {
    const issueRes = await reportService.getIssueSummary(period)

    addStyledSheet(
      wb,
      'TheoTrangThai',
      'THỐNG KÊ SỰ CỐ THEO TRẠNG THÁI',
      pLabel,
      [
        { key: 'stt', header: 'STT', width: 7, align: 'center' },
        { key: 'status', header: 'Trạng thái', width: 26 },
        { key: 'count', header: 'Số sự cố', width: 14, align: 'right', numFmt: '#,##0' },
      ],
      (issueRes?.byStatus || []).map((g, idx) => ({
        stt: idx + 1,
        status: toLabel(g.key),
        count: Number(g.count || 0),
      }))
    )

    addStyledSheet(
      wb,
      'TheoLoai',
      'THỐNG KÊ SỰ CỐ THEO LOẠI',
      pLabel,
      [
        { key: 'stt', header: 'STT', width: 7, align: 'center' },
        { key: 'type', header: 'Loại sự cố', width: 26 },
        { key: 'count', header: 'Số sự cố', width: 14, align: 'right', numFmt: '#,##0' },
      ],
      groupIssueTypeCounts(issueRes?.byType).map((g, idx) => ({
        stt: idx + 1,
        type: issueTypeLabel(g.key),
        count: g.count,
      }))
    )

    addStyledSheet(
      wb,
      'TopLinhKienSuCo',
      'TOP LINH KIỆN PHÁT SINH SỰ CỐ',
      pLabel,
      [
        { key: 'stt', header: 'STT', width: 7, align: 'center' },
        { key: 'code', header: 'Mã linh kiện', width: 18 },
        { key: 'name', header: 'Tên linh kiện', width: 38, wrap: true },
        { key: 'count', header: 'Số sự cố', width: 14, align: 'right', numFmt: '#,##0' },
      ],
      (issueRes?.topComponents || []).map((c, idx) => ({
        stt: idx + 1,
        code: c.key || '',
        name: c.name || '',
        count: Number(c.count || 0),
      }))
    )

    await downloadWorkbook(wb, `BaoCao_SuCo_${suffix}.xlsx`)
    return
  }

  // Tổng kết kỳ
  const [byClassRes, overdueRes, lowRes, activity, audits, stock] = await Promise.all([
    reportService.getClassUsage(period),
    getAllPages(reportService.getOverdueBorrows, { roomId }),
    canSeeMoney ? getAllPages(reportService.getLowStock, { roomId }) : null,
    loadPeriodActivity(period, canSeeMoney),
    getAllPages(inventoryService.getInventoryAudits, { roomId }),
    canSeeMoney ? loadPeriodStock(roomId) : null,
  ])
  const summary = summarizePeriodReport({ ...activity, ...stock, audits, overdueCount: overdueRes.length }, period)
  const lossRes = activity.losses
  const moneyFormat = { value: '#,##0 "₫"' }
  addStyledSheet(
    wb,
    'TongKet',
    canSeeMoney ? 'TỔNG KẾT VẬN HÀNH KHO THEO KỲ' : 'TỔNG KẾT VẬN HÀNH PHÒNG LAB',
    pLabel,
    [
      { key: 'label', header: 'Chỉ số', width: 46 },
      { key: 'value', header: 'Giá trị', width: 27, align: 'right', numFmt: '#,##0', wrap: true },
      { key: 'timing', header: 'Phạm vi thời gian / Ghi chú', width: 57, wrap: true },
    ],
    [
      ...(canSeeMoney ? [
        { label: 'Tổng nhập trong kỳ', value: summary.receiptAmount, timing: 'Theo ngày nhập kho', numberFormats: moneyFormat },
        { label: 'Phiếu nhập hoàn tất', value: summary.receiptCount, timing: 'Theo ngày nhập kho' },
        { label: 'Tổng hao hụt & xuất hủy', value: summary.totalLossValue, timing: 'Theo dữ liệu hao hụt trong kỳ', numberFormats: moneyFormat },
        { label: 'Thiết bị mất', value: summary.lostUnits, timing: 'Theo dữ liệu hao hụt trong kỳ' },
        { label: 'Thiết bị thanh lý', value: summary.retiredUnits, timing: 'Theo dữ liệu hao hụt trong kỳ' },
        { label: 'Số lượng điều chỉnh giảm', value: summary.adjustedOutQuantity, timing: 'Theo dữ liệu hao hụt trong kỳ' },
        { label: 'Giá trị tồn hiện tại', value: summary.totalStockValue, timing: 'Tại thời điểm xuất', numberFormats: moneyFormat },
        {
          label: 'Tỷ lệ hao hụt / Giá trị kho',
          value: summary.lossRatio === null ? 'Không đủ dữ liệu để tính' : summary.lossRatio / 100,
          timing: 'Hao hụt trong kỳ chia giá trị tồn hiện tại',
          numberFormats: { value: '0.#%' },
        },
        { label: 'Tồn kho hiện tại', value: summary.totalStockUnits, timing: 'Sẵn sàng + đang mượn tại thời điểm xuất' },
        { label: 'Mã từng có trong kho', value: summary.totalComponentTypes, timing: 'Trong phạm vi phòng Lab đang chọn' },
      ] : []),
      { label: 'Đơn mượn tạo trong kỳ', value: summary.totalRequests, timing: 'Theo ngày tạo' },
      ...(canSeeMoney ? [{
        label: 'Tỷ lệ từ chối',
        value: summary.rejectionRate === null ? '—' : summary.rejectionRate / 100,
        timing: 'Trong số đơn được duyệt hoặc từ chối',
        numberFormats: { value: '0.#%' },
      }] : []),
      { label: 'Đơn đang quá hạn', value: summary.overdueCount, timing: 'Tại thời điểm xuất' },
      { label: 'Sự cố ghi nhận trong kỳ', value: summary.issueTotal, timing: 'Theo ngày ghi nhận' },
      { label: 'Sự cố đang mở', value: summary.openIssues, timing: 'Trong kỳ đang xem' },
      { label: 'Sự cố đã xác nhận', value: summary.confirmedIssues, timing: 'Trong kỳ đang xem' },
      { label: 'Phiên kiểm kê hoàn tất', value: summary.audits.completed, timing: 'Theo ngày kiểm kê' },
      { label: 'Phiên đang kiểm / chờ duyệt', value: summary.audits.pending, timing: 'Theo ngày kiểm kê' },
      { label: 'Phiên chờ xử lý thừa', value: summary.audits.unresolved, timing: 'Theo ngày kiểm kê' },
    ],
    { includeTotal: false }
  )

  addStyledSheet(
    wb,
    'MuonTheoLop',
    'TỔNG KẾT MƯỢN TRẢ THEO LỚP',
    `${pLabel} · Đang giữ tính tại thời điểm xuất`,
    [
      { key: 'stt', header: 'STT', width: 7, align: 'center' },
      { key: 'classCode', header: 'Lớp', width: 16 },
      { key: 'requestCount', header: 'Số đơn', width: 11, align: 'right', numFmt: '#,##0' },
      { key: 'issuedQuantity', header: 'Đã giao', width: 12, align: 'right', numFmt: '#,##0' },
      { key: 'returnedQuantity', header: 'Trả tốt', width: 12, align: 'right', numFmt: '#,##0' },
      { key: 'holdingQuantity', header: 'Đang giữ', width: 12, align: 'right', numFmt: '#,##0' },
      { key: 'damagedUnits', header: 'Hỏng', width: 10, align: 'right', numFmt: '#,##0' },
      { key: 'lostUnits', header: 'Mất', width: 10, align: 'right', numFmt: '#,##0' },
    ],
    getRows(byClassRes).map((row, idx) => ({
      stt: idx + 1,
      classCode: row.classCode || '',
      requestCount: Number(row.requestCount || 0),
      issuedQuantity: Number(row.issuedQuantity || 0),
      returnedQuantity: Number(row.returnedQuantity || 0),
      holdingQuantity: Number(row.holdingQuantity || 0),
      damagedUnits: Number(row.damagedUnits || 0),
      lostUnits: Number(row.lostUnits || 0),
    }))
  )

  addStyledSheet(
    wb,
    'DonQuaHan',
    'ĐƠN MƯỢN QUÁ HẠN',
    ['Tính tại thời điểm xuất báo cáo', roomLabel].filter(Boolean).join(' · '),
    [
      { key: 'stt', header: 'STT', width: 7, align: 'center' },
      { key: 'requestCode', header: 'Mã đơn', width: 20 },
      { key: 'requesterName', header: 'Người mượn', width: 24 },
      { key: 'classCode', header: 'Lớp', width: 14 },
      { key: 'roomCode', header: 'Lab', width: 12, align: 'center' },
      { key: 'dueDate', header: 'Hạn trả', width: 14, align: 'center' },
      { key: 'daysOverdue', header: 'Trễ (ngày)', width: 12, align: 'right', numFmt: '#,##0', sum: false },
    ],
    getRows(overdueRes).map((row, idx) => ({
      stt: idx + 1,
      requestCode: row.requestCode || '',
      requesterName: row.requesterName || '',
      classCode: row.classCode || '',
      roomCode: row.roomCode || '',
      dueDate: formatDate(row.dueDate),
      daysOverdue: Number(row.daysOverdue || 0),
    }))
  )

  if (canSeeMoney) addStyledSheet(
    wb,
    'SapHetHang',
    'LINH KIỆN SẮP HẾT HÀNG',
    `Số liệu tồn kho hiện tại · ${roomLabel}`,
    [
      { key: 'stt', header: 'STT', width: 7, align: 'center' },
      { key: 'componentCode', header: 'Mã linh kiện', width: 18 },
      { key: 'componentName', header: 'Linh kiện', width: 38, wrap: true },
      { key: 'categoryName', header: 'Danh mục', width: 22 },
      { key: 'available', header: 'Còn trong tủ', width: 14, align: 'right', numFmt: '#,##0' },
      { key: 'minStock', header: 'Tồn tối thiểu', width: 14, align: 'right', numFmt: '#,##0', sum: false },
      { key: 'shortage', header: 'Cần mua thêm', width: 15, align: 'right', numFmt: '#,##0' },
    ],
    getRows(lowRes).map((row, idx) => ({
      stt: idx + 1,
      componentCode: row.componentCode || '',
      componentName: row.componentName || '',
      categoryName: row.categoryName || '',
      available: Number(row.available ?? row.availableQuantity ?? 0),
      minStock: Number(row.minStock ?? 0),
      shortage: Number(row.shortage ?? 0),
    }))
  )

  if (canSeeMoney && lossRes) {
    addStyledSheet(
      wb,
      'HaoHut',
      'HAO HỤT TRONG KỲ',
      pLabel,
      [
        { key: 'stt', header: 'STT', width: 7, align: 'center' },
        { key: 'componentCode', header: 'Mã linh kiện', width: 18 },
        { key: 'componentName', header: 'Linh kiện', width: 38, wrap: true },
        { key: 'trackingType', header: 'Loại quản lý', width: 15, align: 'center' },
        { key: 'lostUnits', header: 'Mất', width: 11, align: 'right', numFmt: '#,##0' },
        { key: 'retiredUnits', header: 'Thanh lý', width: 12, align: 'right', numFmt: '#,##0' },
        { key: 'adjustedOutQuantity', header: 'Điều chỉnh giảm', width: 16, align: 'right', numFmt: '#,##0' },
        { key: 'value', header: 'Giá trị (₫)', width: 18, align: 'right', numFmt: '#,##0' },
      ],
      (lossRes.items || []).map((item, idx) => ({
        stt: idx + 1,
        componentCode: item.componentCode || '',
        componentName: item.componentName || '',
        trackingType: trackingLabel(item.trackingType),
        lostUnits: Number(item.lostUnits ?? 0),
        retiredUnits: Number(item.retiredUnits ?? 0),
        adjustedOutQuantity: Number(item.adjustedOutQuantity ?? 0),
        value: Number(item.value ?? item.totalValue ?? 0),
      }))
    )
  }

  await downloadWorkbook(wb, `BaoCao_TongKetKy_${suffix}.xlsx`)
}
