import { useState } from 'react'
import { Alert, Box, Button, Chip, Grid, MenuItem, TextField, Typography } from '@mui/material'
import { Download as DownloadIcon, PictureAsPdf as PdfIcon } from '@mui/icons-material'
import ExcelJS from 'exceljs'
import TrackingTypeBadge from '../../components/common/TrackingTypeBadge'
import { useReport } from '../../hooks/useReport'
import { reportService } from '../../services/reportService'
import { exportElementToPdf } from '../../utils/exportPdf'
import { CHART_COLORS, formatDate, formatMoney, formatNumber, formatPercent } from './reportFormat'
import { ReportSection, ReportTable, StatTile } from './reportUi'
import { BarChart } from './reportCharts'

const CURRENT_YEAR = new Date().getFullYear()
const YEAR_OPTIONS = [CURRENT_YEAR - 2, CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1]

const CONCLUSION_META = {
  Good: {
    severity: 'success',
    label: 'TỐT',
    detail: 'Đạt cả 4 chỉ số đánh giá kiểm kê trong năm.',
  },
  NeedsImprovement: {
    severity: 'warning',
    label: 'CẦN CẢI THIỆN',
    detail: 'Trượt 1 chỉ số so với ngưỡng cấu hình.',
  },
  Failed: {
    severity: 'error',
    label: 'KHÔNG ĐẠT',
    detail: 'Trượt từ 2 chỉ số trở lên hoặc tỷ lệ mất vượt ngưỡng cho phép.',
  },
}

function styleTableBlock(ws, headerRowIdx, lastRowIdx, colCount) {
  const border = { style: 'thin', color: { argb: 'FFCBD5E1' } }
  for (let r = headerRowIdx; r <= lastRowIdx; r++) {
    const row = ws.getRow(r)
    const isHeader = r === headerRowIdx
    if (isHeader) row.height = 22
    for (let c = 1; c <= colCount; c++) {
      const cell = row.getCell(c)
      cell.border = { top: border, left: border, bottom: border, right: border }
      if (isHeader) {
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } }
        cell.alignment = { vertical: 'middle' }
      }
    }
  }
}

async function exportAnnualExcel(data, roomLabel) {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet(`KiemKeNam_${data.year}`)
  const meta = CONCLUSION_META[data.conclusion] || CONCLUSION_META.Failed

  ws.mergeCells('A1:G1')
  const titleCell = ws.getCell('A1')
  titleCell.value = `BÁO CÁO KIỂM KÊ NĂM ${data.year}${roomLabel ? ` - ${roomLabel}` : ''}`
  titleCell.font = { bold: true, size: 14, color: { argb: 'FF0F172A' } }

  ws.addRow(['Kết luận chung', meta.label, meta.detail])
  ws.addRow([])
  const kpiHeaderRow = ws.addRow(['Chỉ số', 'Thực tế', 'Ngưỡng đạt', 'Trạng thái', 'Chi tiết']).number

  ws.addRow([
    'Độ chính xác tồn kho',
    `${data.accuracyPct}%`,
    `>= ${data.thresholds.targetAccuracyPct}%`,
    data.accuracyPassed ? 'Đạt' : 'Chưa đạt',
    `${data.matchedLines}/${data.totalCheckedLines} mã khớp`,
  ])
  ws.addRow([
    'Tỷ lệ giá trị lệch',
    `${data.discrepancyValuePct}%`,
    `<= ${data.thresholds.maxDiscrepancyValuePct}%`,
    data.discrepancyPassed ? 'Đạt' : 'Chưa đạt',
    `Lệch ${formatMoney(data.discrepancyValue)} / ${formatMoney(data.totalAuditedValue)}`,
  ])
  ws.addRow([
    'Tỷ lệ mất tài sản',
    `${data.lossRatePct}%`,
    `<= ${data.thresholds.maxLossRatePct}%`,
    data.lossRatePassed ? 'Đạt' : 'Chưa đạt',
    `Mất ròng ${formatMoney(data.lostValue)} / ${formatMoney(data.stockValueBaseline)}`,
  ])
  const kpiEndRow = ws.addRow([
    'Kiểm kê đúng kế hoạch',
    `${data.scheduleCompliancePct}%`,
    '100%',
    data.schedulePassed ? 'Đạt' : 'Chưa đạt',
    `${data.completedAudits}/${data.plannedAudits} đợt hoàn tất`,
  ]).number
  styleTableBlock(ws, kpiHeaderRow, kpiEndRow, 5)

  ws.addRow([])
  ws.addRow(['Độ chính xác qua từng đợt kiểm kê']).font = { bold: true }
  const roundHeaderRow = ws.addRow(['Đợt kiểm kê', 'Phòng lab', 'Ngày kiểm', 'Số mã khớp', 'Tổng đã kiểm', 'Độ chính xác (%)']).number
  let roundEndRow = roundHeaderRow
  for (const r of data.rounds || []) {
    roundEndRow = ws.addRow([r.label, r.roomCode || '—', formatDate(r.auditDate), r.matchedCount, r.totalChecked, r.accuracyPct]).number
  }
  styleTableBlock(ws, roundHeaderRow, roundEndRow, 6)

  ws.addRow([])
  ws.addRow(['Linh kiện hay lệch nhất trong năm']).font = { bold: true }
  const discHeaderRow = ws.addRow(['Mã linh kiện', 'Tên linh kiện', 'Loại', 'Số đợt lệch', 'SL thiếu', 'SL thừa', 'Giá trị lệch (đ)']).number
  let discEndRow = discHeaderRow
  for (const d of data.topDiscrepancies || []) {
    discEndRow = ws.addRow([d.componentCode, d.componentName, d.trackingType, d.mismatchCount, d.totalShortageQty, d.totalSurplusQty, d.totalDiscrepancyValue]).number
  }
  styleTableBlock(ws, discHeaderRow, discEndRow, 7)

  ws.columns.forEach((col) => {
    col.width = 22
  })

  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `BaoCaoKiemKeNam_${data.year}.xlsx`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}

async function exportAnnualPdf(data, roomLabel) {
  const meta = CONCLUSION_META[data.conclusion] || CONCLUSION_META.Failed
  const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

  const wrapper = document.createElement('div')
  wrapper.style.width = '760px'
  wrapper.style.padding = '24px'
  wrapper.style.background = '#ffffff'
  wrapper.style.fontFamily = 'Arial, sans-serif'
  wrapper.style.color = '#0f172a'
  wrapper.innerHTML = `
    <h2 style="margin:0 0 4px 0;font-size:18px;">BÁO CÁO KIỂM KÊ NĂM ${data.year}${roomLabel ? ` · ${esc(roomLabel)}` : ''}</h2>
    <p style="margin:0 0 16px 0;color:#475569;font-size:12px;">Kết luận: <b>${esc(meta.label)}</b> — ${esc(meta.detail)}</p>
    <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:16px;">
      <thead>
        <tr style="background:#f1f5f9;">
          <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Chỉ số</th>
          <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Thực tế</th>
          <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Ngưỡng</th>
          <th style="border:1px solid #cbd5e1;padding:6px;text-align:center;">Kết quả</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="border:1px solid #cbd5e1;padding:6px;">Độ chính xác tồn kho (${data.matchedLines}/${data.totalCheckedLines} mã khớp)</td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${data.accuracyPct}%</td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">&ge; ${data.thresholds.targetAccuracyPct}%</td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${data.accuracyPassed ? 'Đạt' : 'Trượt'}</td>
        </tr>
        <tr>
          <td style="border:1px solid #cbd5e1;padding:6px;">Tỷ lệ giá trị lệch (${esc(formatMoney(data.discrepancyValue))} / ${esc(formatMoney(data.totalAuditedValue))})</td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${data.discrepancyValuePct}%</td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">&le; ${data.thresholds.maxDiscrepancyValuePct}%</td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${data.discrepancyPassed ? 'Đạt' : 'Trượt'}</td>
        </tr>
        <tr>
          <td style="border:1px solid #cbd5e1;padding:6px;">Tỷ lệ mất tài sản (${esc(formatMoney(data.lostValue))} / ${esc(formatMoney(data.stockValueBaseline))})</td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${data.lossRatePct}%</td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">&le; ${data.thresholds.maxLossRatePct}%</td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${data.lossRatePassed ? 'Đạt' : 'Trượt'}</td>
        </tr>
        <tr>
          <td style="border:1px solid #cbd5e1;padding:6px;">Kiểm kê đúng kế hoạch (${data.completedAudits}/${data.plannedAudits} đợt)</td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${data.scheduleCompliancePct}%</td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">100%</td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${data.schedulePassed ? 'Đạt' : 'Trượt'}</td>
        </tr>
      </tbody>
    </table>
    <h3 style="margin:0 0 8px 0;font-size:14px;">Linh kiện hay bị lệch nhất trong năm</h3>
    <table style="width:100%;border-collapse:collapse;font-size:12px;">
      <thead>
        <tr style="background:#f1f5f9;">
          <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Linh kiện</th>
          <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Số đợt lệch</th>
          <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Thiếu</th>
          <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Thừa</th>
          <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Giá trị lệch</th>
        </tr>
      </thead>
      <tbody>
        ${(data.topDiscrepancies || []).length === 0
          ? '<tr><td colspan="5" style="border:1px solid #cbd5e1;padding:8px;text-align:center;color:#64748b;">Không có linh kiện lệch trong năm.</td></tr>'
          : (data.topDiscrepancies || []).map((d) => `
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px;"><b>${esc(d.componentName)}</b> (${esc(d.componentCode)})</td>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${d.mismatchCount}</td>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${d.totalShortageQty}</td>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${d.totalSurplusQty}</td>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${esc(formatMoney(d.totalDiscrepancyValue))}</td>
            </tr>
          `).join('')}
      </tbody>
    </table>
  `
  document.body.appendChild(wrapper)
  try {
    await exportElementToPdf(wrapper, `BaoCaoKiemKeNam_${data.year}.pdf`, { orientation: 'portrait' })
  } finally {
    wrapper.remove()
  }
}

export default function AnnualAuditReportTab({ filters, roomLabel }) {
  const { roomId } = filters
  const [year, setYear] = useState(CURRENT_YEAR)
  const report = useReport(() => reportService.getAnnualAuditReport({ year, roomId }), [year, roomId])
  const data = report.data
  const conclusion = data ? (CONCLUSION_META[data.conclusion] || CONCLUSION_META.Failed) : null

  return (
    <>
      <ReportSection
        title={`Báo cáo kiểm kê năm ${year}`}
        subtitle="Đánh giá chất lượng quản lý kho theo 4 chỉ số chuẩn trên số đếm trước khi điều chỉnh"
        loading={report.loading}
        error={report.error}
        action={
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            <TextField
              select
              size="small"
              label="Năm"
              value={year}
              onChange={(event) => setYear(Number(event.target.value))}
              sx={{ minWidth: 110 }}
            >
              {YEAR_OPTIONS.map((y) => (
                <MenuItem key={y} value={y}>{y}</MenuItem>
              ))}
            </TextField>
            {data && (
              <>
                <Button variant="outlined" size="small" startIcon={<PdfIcon />} onClick={() => exportAnnualPdf(data, roomLabel)}>
                  Xuất PDF
                </Button>
                <Button variant="outlined" size="small" startIcon={<DownloadIcon />} onClick={() => exportAnnualExcel(data, roomLabel)}>
                  Xuất Excel
                </Button>
              </>
            )}
          </Box>
        }
      >
        {data && (
          <Box sx={{ p: 2 }}>
            <Alert
              severity={conclusion.severity}
              sx={{ mb: 2, alignItems: 'center' }}
              action={
                <Chip
                  size="small"
                  color={conclusion.severity}
                  label={conclusion.label}
                  sx={{ fontWeight: 700 }}
                />
              }
            >
              <b>Kết luận năm {data.year}: {conclusion.label}</b> — {conclusion.detail}
            </Alert>

            <Grid container spacing={2} sx={{ mb: 2 }}>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <StatTile
                  label={`Độ chính xác tồn kho (≥ ${data.thresholds.targetAccuracyPct}%)`}
                  value={formatPercent(data.accuracyPct)}
                  valueColor={data.accuracyPassed ? '#2e7d32' : '#c62828'}
                  hint={`${formatNumber(data.matchedLines)}/${formatNumber(data.totalCheckedLines)} mã khớp`}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <StatTile
                  label={`Tỷ lệ giá trị lệch (≤ ${data.thresholds.maxDiscrepancyValuePct}%)`}
                  value={formatPercent(data.discrepancyValuePct)}
                  valueColor={data.discrepancyPassed ? '#2e7d32' : '#c62828'}
                  hint={`Lệch ${formatMoney(data.discrepancyValue)} / ${formatMoney(data.totalAuditedValue)}`}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <StatTile
                  label={`Tỷ lệ mất tài sản (≤ ${data.thresholds.maxLossRatePct}%)`}
                  value={formatPercent(data.lossRatePct)}
                  valueColor={data.lossRatePassed ? '#2e7d32' : '#c62828'}
                  hint={`Mất ròng ${formatMoney(data.lostValue)} / ${formatMoney(data.stockValueBaseline)}`}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <StatTile
                  label="Kiểm kê đúng kế hoạch (100%)"
                  value={formatPercent(data.scheduleCompliancePct)}
                  valueColor={data.schedulePassed ? '#2e7d32' : '#ef6c00'}
                  hint={`${formatNumber(data.completedAudits)}/${formatNumber(data.plannedAudits)} đợt hoàn tất`}
                />
              </Grid>
            </Grid>

            <Typography sx={{ fontWeight: 700, fontSize: 13, color: 'text.primary', mb: 1 }}>
              Độ chính xác qua từng đợt kiểm kê
            </Typography>
            {(data.rounds || []).length === 0 ? (
              <Typography sx={{ color: 'text.secondary', fontSize: 13, py: 2 }}>
                Chưa có đợt kiểm kê hoàn tất nào trong năm {data.year}.
              </Typography>
            ) : (
              <BarChart
                categories={data.rounds.map((r) => r.label)}
                series={[{
                  name: 'Độ chính xác (%)',
                  color: CHART_COLORS[0],
                  values: data.rounds.map((r) => Number(r.accuracyPct || 0)),
                }]}
                formatAxis={(v) => `${Math.round(v)}%`}
                minStep={25}
                height={300}
                showValues
                tooltip={(index) => {
                  const r = data.rounds[index]
                  return `${r.label}: ${r.accuracyPct}% (${r.matchedCount}/${r.totalChecked} khớp) · Lệch ${formatMoney(r.discrepancyValue)}`
                }}
              />
            )}
          </Box>
        )}
      </ReportSection>

      <ReportSection
        title="Linh kiện hay bị lệch nhất trong năm"
        subtitle="Tổng hợp số lần lệch và tổng giá trị thiếu/thừa (cộng dồn, không bù trừ)"
        loading={report.loading}
        error={report.error}
      >
        <ReportTable
          rows={data?.topDiscrepancies || []}
          rowKey={(row) => row.componentId}
          emptyText={`Không có linh kiện nào bị lệch trong năm ${year}.`}
          columns={[
            {
              key: 'componentName',
              label: 'Linh kiện',
              render: (row) => (
                <>
                  <b>{row.componentName}</b>
                  <br />
                  <Box component="span" sx={{ color: '#64748b', fontSize: 12 }}>{row.componentCode}</Box>
                </>
              ),
            },
            { key: 'trackingType', label: 'Loại quản lý', render: (row) => <TrackingTypeBadge type={row.trackingType} /> },
            { key: 'mismatchCount', label: 'Số đợt lệch', align: 'right', render: (row) => formatNumber(row.mismatchCount) },
            { key: 'totalShortageQty', label: 'SL thiếu', align: 'right', render: (row) => formatNumber(row.totalShortageQty) },
            { key: 'totalSurplusQty', label: 'SL thừa', align: 'right', render: (row) => formatNumber(row.totalSurplusQty) },
            { key: 'totalDiscrepancyValue', label: 'Giá trị lệch', align: 'right', render: (row) => <b>{formatMoney(row.totalDiscrepancyValue)}</b> },
          ]}
        />
      </ReportSection>
    </>
  )
}
