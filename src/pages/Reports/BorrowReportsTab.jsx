import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Box, Button, Chip, Grid, Typography } from '@mui/material'
import { Download as DownloadIcon } from '@mui/icons-material'
import { useAuth } from '../../context/AuthContext'
import { useReport } from '../../hooks/useReport'
import { reportService } from '../../services/reportService'
import { CHART_COLORS, CHART_DANGER, formatDate, formatDuration, formatNumber, formatPercent, formatQuantityUnit, getRows, toLabel } from './reportFormat'
import { ReportSection, ReportTable, StatTile } from './reportUi'
import { BarChart, ShareDonut } from './reportCharts'
import SummaryStatCards from '../../components/common/SummaryStatCards'

const CHART_MAX_CLASSES = 6
const CLASS_PAGE_SIZE = 8
const TOP_COMPONENTS = 5
const brokenOf = (row) => Number(row.damagedUnits || 0) + Number(row.lostUnits || 0)
const sumOf = (rows, pick) => rows.reduce((total, row) => total + Number(pick(row) || 0), 0)

const PAGE_SIZE = 10

const componentCell = (row) => (
  <>
    <b>{row.componentName}</b>
    <br />
    <Box component="span" sx={{ color: '#1F3A5F', fontSize: 12 }}>{row.componentCode}</Box>
  </>
)

/** Tab "Mượn trả": thống kê đơn, theo lớp, linh kiện mượn nhiều, quá hạn, hư hỏng / mất. */
export default function BorrowReportsTab({ filters }) {
  const { fromDate, toDate, roomId } = filters
  const { hasRole } = useAuth()
  const isLecturerOnly = hasRole?.('Lecturer') && !hasRole?.('Admin') && !hasRole?.('InventoryManager') && !hasRole?.('LabStaff')
  const navigate = useNavigate()
  const openBorrowRequest = (row) => navigate(`/borrow/requests/${row.borrowRequestId}`)
  const period = { fromDate, toDate, roomId }

  const summary = useReport(() => reportService.getBorrowSummary(period), [fromDate, toDate, roomId], !isLecturerOnly)
  const byClass = useReport(() => reportService.getClassUsage(period), [fromDate, toDate, roomId])
  const topComponents = useReport(() => reportService.getTopComponents({ ...period, top: TOP_COMPONENTS }), [fromDate, toDate, roomId], !isLecturerOnly)

  const [classPage, setClassPage] = useState(1)
  const [overduePage, setOverduePage] = useState(1)
  const overdue = useReport(
    () => reportService.getOverdueBorrows({ roomId, page: overduePage, size: PAGE_SIZE }),
    [roomId, overduePage],
  )

  const [damagePage, setDamagePage] = useState(1)
  const damages = useReport(
    () => reportService.getDamages({ ...period, page: damagePage, size: PAGE_SIZE }),
    [fromDate, toDate, roomId, damagePage],
  )

  const classRows = [...getRows(byClass.data)].sort((a, b) => b.issuedQuantity - a.issuedQuantity)
  const chartClasses = classRows.slice(0, CHART_MAX_CLASSES)
  const classTotal = (pick) => (byClass.data ? formatNumber(sumOf(classRows, pick)) : '—')
  const brokenTotal = sumOf(classRows, brokenOf)
  const issuedTotal = sumOf(classRows, (row) => row.issuedQuantity)
  const returnedTotal = sumOf(classRows, (row) => row.returnedQuantity)
  const holdingTotal = sumOf(classRows, (row) => row.holdingQuantity)
  const overdueTotal = Number(overdue.data?.totalCount ?? getRows(overdue.data).length ?? 0)
  const returnedGoodTotal = Math.max(0, returnedTotal - brokenTotal)
  const safeClassPage = Math.min(classPage, Math.max(1, Math.ceil(classRows.length / CLASS_PAGE_SIZE)))
  const pagedClassRows = classRows.slice((safeClassPage - 1) * CLASS_PAGE_SIZE, safeClassPage * CLASS_PAGE_SIZE)

  const filterKey = `${fromDate}|${toDate}|${roomId}`
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey)
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey)
    setClassPage(1)
    setOverduePage(1)
    setDamagePage(1)
  }

  return (
    <>
      {isLecturerOnly && (
        <SummaryStatCards
          items={[
            {
              label: 'Đơn đã giao trong kỳ',
              value: classTotal((row) => row.requestCount),
              hint: `${formatNumber(classRows.length)} lớp có phát sinh mượn`,
            },
            {
              label: 'Linh kiện đang giữ',
              value: formatNumber(holdingTotal),
              hint: `Trong tổng ${formatNumber(issuedTotal)} món đã giao`,
              color: '#245B8E',
            },
            {
              label: 'Đơn đang quá hạn',
              value: overdue.loading ? '…' : formatNumber(overdueTotal),
              hint: 'Tính tại thời điểm hiện tại',
              color: overdueTotal > 0 ? '#dc2626' : 'text.primary',
            },
            {
              label: 'Trả hỏng / mất',
              value: byClass.data ? formatNumber(brokenTotal) : '—',
              hint: 'Ghi nhận trong kỳ đang xem',
              color: brokenTotal > 0 ? '#d97706' : '#15803d',
            },
          ]}
        />
      )}

      {!isLecturerOnly && (
        <ReportSection title="Thống kê đơn mượn" subtitle="Đơn tính theo ngày tạo, thiết bị tính theo ngày giao và ngày trả" loading={summary.loading} error={summary.error}>
          {summary.data && (
            <>
              <Grid container spacing={2} sx={{ p: 2, pb: 0 }}>
                <Grid size={{ xs: 6, md: 4 }}><StatTile label="Đơn tạo trong kỳ" value={formatNumber(summary.data.totalRequests)} /></Grid>
                <Grid size={{ xs: 6, md: 4 }}><StatTile label="Thiết bị giao trong kỳ" value={classTotal((row) => row.issuedQuantity)} /></Grid>
                <Grid size={{ xs: 6, md: 4 }}><StatTile label="Linh kiện đang mượn" value={classTotal((row) => row.holdingQuantity)} hint="số món, tính tại lúc này" /></Grid>
                <Grid size={{ xs: 6, md: 4 }}>
                  <StatTile
                    label="Trả hỏng hoặc mất"
                    hint="trong kỳ"
                    value={classTotal(brokenOf)}
                    valueColor={!byClass.data ? undefined : brokenTotal > 0 ? CHART_DANGER : '#2e7d32'}
                  />
                </Grid>
                <Grid size={{ xs: 6, md: 4 }}><StatTile label="Tỉ lệ từ chối" value={formatPercent(summary.data.rejectionRate)} /></Grid>
                <Grid size={{ xs: 6, md: 4 }}><StatTile label="Thời gian duyệt trung bình" value={formatDuration(summary.data.averageApprovalHours)} /></Grid>
              </Grid>
              <Grid container>
                <Grid size={{ xs: 12, md: 5 }}>
                  <ShareDonut
                    title="Đơn theo trạng thái"
                    parts={(summary.data.byStatus || []).map((group) => ({ name: toLabel(group.key), value: group.count }))}
                    format={(value) => `${formatNumber(value)} đơn`}
                    emptyText="Không có đơn mượn trong kỳ."
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 7 }}>
                  <Box sx={{ p: 2 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 13, color: 'text.primary', mb: 1 }}>Theo phòng Lab</Typography>
                    {(!summary.data.byRoom || summary.data.byRoom.length === 0) ? (
                      <Typography sx={{ color: 'text.secondary', fontSize: 13 }}>Không có dữ liệu.</Typography>
                    ) : (
                      <BarChart
                        categories={summary.data.byRoom.map((g) => g.key)}
                        series={[{ name: 'Số đơn', color: CHART_COLORS[0], values: summary.data.byRoom.map((g) => Number(g.count || 0)) }]}
                        height={320}
                        showValues
                        tooltip={(index) => `${summary.data.byRoom[index].key}: ${formatNumber(summary.data.byRoom[index].count)} đơn`}
                      />
                    )}
                  </Box>
                </Grid>
                <Grid size={{ xs: 12 }}>
                  <Box sx={{ p: 2, pt: 0 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 13, color: 'text.primary', mb: 1 }}>Theo lớp</Typography>
                    {(!summary.data.byClass || summary.data.byClass.length === 0) ? (
                      <Typography sx={{ color: 'text.secondary', fontSize: 13 }}>Không có dữ liệu.</Typography>
                    ) : (
                      <BarChart
                        categories={summary.data.byClass.map((g) => g.key)}
                        series={[{ name: 'Số đơn', color: CHART_COLORS[0], values: summary.data.byClass.map((g) => Number(g.count || 0)) }]}
                        height={280}
                        showValues
                        tooltip={(index) => `${summary.data.byClass[index].key}: ${formatNumber(summary.data.byClass[index].count)} đơn`}
                      />
                    )}
                  </Box>
                </Grid>
              </Grid>
            </>
          )}
        </ReportSection>
      )}

      <Grid container spacing={2}>
        {isLecturerOnly && (
          <Grid size={12}>
            <ReportSection
              title="Tình trạng linh kiện các lớp phụ trách"
              subtitle="Phân bổ theo số lượng đã trả tốt, đang giữ và hỏng / mất"
              loading={byClass.loading}
              error={byClass.error}
            >
              <ShareDonut
                title="Tỉ lệ tình trạng linh kiện"
                parts={[
                  { name: 'Đã trả tốt', value: returnedGoodTotal, color: '#16a34a' },
                  { name: 'Đang giữ', value: holdingTotal, color: '#1F3A5F' },
                  { name: 'Hỏng / mất', value: brokenTotal, color: CHART_DANGER },
                ].filter((part) => part.value > 0)}
                format={(value) => `${formatNumber(value)} món`}
                emptyText="Chưa có dữ liệu mượn linh kiện trong kỳ."
              />
            </ReportSection>
          </Grid>
        )}
        <Grid size={{ xs: 12, lg: isLecturerOnly ? 12 : 7 }}>
          <ReportSection
            title={isLecturerOnly ? 'Mức mượn theo lớp phụ trách' : 'Mức mượn theo lớp'}
            subtitle="Giao, trả, hỏng, mất trong kỳ; đang giữ tính lúc này"
            loading={byClass.loading}
            error={byClass.error}
          >
            {chartClasses.length > 0 && (
              <BarChart
                categories={chartClasses.map((row) => row.classCode)}
                series={[
                  { name: 'Đã giao', color: CHART_COLORS[0], values: chartClasses.map((row) => row.issuedQuantity) },
                  { name: 'Hư hỏng hoặc mất', color: CHART_DANGER, values: chartClasses.map(brokenOf) },
                ]}
                tooltip={(index, seriesIndex) => {
                  const row = chartClasses[index]
                  return seriesIndex === 0
                    ? `${row.classCode} · ${formatNumber(row.issuedQuantity)} món đã giao`
                    : `${row.classCode} · ${formatNumber(row.damagedUnits)} hỏng · ${formatNumber(row.lostUnits)} mất`
                }}
                legend
              />
            )}
            <ReportTable
              rows={pagedClassRows}
              rowKey={(row) => row.classId}
              emptyText="Không lớp nào mượn linh kiện trong kỳ."
              pagination={classRows.length > CLASS_PAGE_SIZE ? {
                page: safeClassPage,
                size: CLASS_PAGE_SIZE,
                totalCount: classRows.length,
                onPageChange: setClassPage,
              } : undefined}
              columns={[
                { key: 'classCode', label: 'Lớp', render: (row) => <b>{row.classCode}</b> },
                { key: 'requestCount', label: 'Số đơn', align: 'right', render: (row) => formatNumber(row.requestCount) },
                { key: 'teamCount', label: 'Số nhóm', align: 'right', render: (row) => formatNumber(row.teamCount) },
                { key: 'issuedQuantity', label: 'Đã giao', align: 'right', render: (row) => formatNumber(row.issuedQuantity) },
                { key: 'returnedQuantity', label: 'Đã trả', align: 'right', render: (row) => formatNumber(row.returnedQuantity) },
                { key: 'holdingQuantity', label: 'Đang giữ', align: 'right', render: (row) => formatNumber(row.holdingQuantity) },
                { key: 'damagedUnits', label: 'Hỏng', align: 'right', render: (row) => formatNumber(row.damagedUnits) },
                { key: 'lostUnits', label: 'Mất', align: 'right', render: (row) => formatNumber(row.lostUnits) },
              ]}
            />
          </ReportSection>
        </Grid>
        {!isLecturerOnly && (
          <Grid size={{ xs: 12, lg: 5 }}>
            <ReportSection title="Linh kiện mượn nhiều nhất" subtitle={`Top ${TOP_COMPONENTS} trong kỳ`} loading={topComponents.loading} error={topComponents.error}>
              {(() => {
                const topItems = getRows(topComponents.data).slice(0, TOP_COMPONENTS)
                if (topItems.length === 0) {
                  return <Typography sx={{ p: 2, color: 'text.secondary', fontSize: 13 }}>Không có gì được mượn trong kỳ.</Typography>
                }
                return (
                  <BarChart
                    categories={topItems.map((row) => row.componentCode || row.componentName)}
                    series={[{
                      name: 'Số lượng mượn',
                      color: CHART_COLORS[0],
                      values: topItems.map((row) => Number(row.totalQuantity || 0)),
                    }]}
                    height={320}
                    showValues
                    tooltip={(index) => {
                      const row = topItems[index]
                      const qty = String(formatQuantityUnit(row.totalQuantity, row.unit)).trim()
                      return `${row.componentName}${row.componentCode ? ` (${row.componentCode})` : ''}: ${qty} · ${formatNumber(row.timesBorrowed)} đơn`
                    }}
                  />
                )
              })()}
            </ReportSection>
          </Grid>
        )}
      </Grid>

      <ReportSection
        title="Đơn mượn quá hạn"
        subtitle="Tính tại thời điểm hiện tại, trễ lâu nhất trước"
        loading={overdue.loading}
        error={overdue.error}
        action={
          <Button
            variant="outlined"
            size="small"
            startIcon={<DownloadIcon />}
            onClick={() => reportService.exportOverdueBorrows({ roomId })}
          >
            Xuất Excel
          </Button>
        }
      >
        <ReportTable
          rows={getRows(overdue.data)}
          rowKey={(row) => row.borrowRequestId}
          onRowClick={openBorrowRequest}
          emptyText="Không có đơn mượn quá hạn."
          columns={[
            { key: 'requestCode', label: 'Mã đơn', render: (row) => <Box component="span" sx={{ color: '#1F3A5F', fontWeight: 600 }}>{row.requestCode}</Box> },
            { key: 'requesterName', label: 'Người mượn', render: (row) => <>{row.requesterName}<br /><Box component="span" sx={{ color: '#697386', fontSize: 12 }}>{row.requesterUsername}</Box></> },
            { key: 'classCode', label: 'Lớp / Đề tài', render: (row) => <>{row.classCode || '—'}<br /><Box component="span" sx={{ color: '#697386', fontSize: 12 }}>{row.projectTitle || ''}</Box></> },
            { key: 'roomCode', label: 'Lab' },
            { key: 'dueDate', label: 'Hạn trả', render: (row) => formatDate(row.dueDate) },
            { key: 'daysOverdue', label: 'Trễ', align: 'right', render: (row) => <Chip size="small" color="error" label={`${row.daysOverdue} ngày`} /> },
            {
              key: 'outstandingItems',
              label: 'Chưa trả',
              render: (row) => (row.outstandingItems || [])
                .map((item) => `${item.componentName}${item.itemCode ? ` (${item.itemCode})` : ''} x${item.quantity}`)
                .join(', '),
            },
          ]}
          pagination={{ page: overduePage, size: PAGE_SIZE, totalCount: overdue.data?.totalCount, onPageChange: setOverduePage }}
        />
      </ReportSection>

      <ReportSection title="Linh kiện hư hỏng / mất khi trả" subtitle="Theo ngày trả trong kỳ, chỉ thống kê, không bồi thường" loading={damages.loading} error={damages.error}>
        <ReportTable
          rows={getRows(damages.data)}
          onRowClick={openBorrowRequest}
          rowKey={(row) => `${row.borrowRequestId}-${row.componentCode}-${row.itemCode || ''}-${row.returnedAt}`}
          emptyText="Không có linh kiện hư hỏng hoặc mất trong kỳ."
          columns={[
            { key: 'requestCode', label: 'Mã đơn', render: (row) => <Box component="span" sx={{ color: '#1F3A5F', fontWeight: 600 }}>{row.requestCode}</Box> },
            { key: 'requesterName', label: 'Người mượn', render: (row) => <>{row.requesterName}<br /><Box component="span" sx={{ color: '#697386', fontSize: 12 }}>{row.requesterUsername}</Box></> },
            { key: 'classCode', label: 'Lớp', render: (row) => row.classCode || '—' },
            { key: 'componentName', label: 'Linh kiện', render: componentCell },
            { key: 'itemCode', label: 'Mã thiết bị', render: (row) => row.itemCode || '—' },
            { key: 'returnCondition', label: 'Tình trạng', render: (row) => <Chip size="small" color={row.returnCondition === 'Lost' ? 'error' : 'warning'} label={toLabel(row.returnCondition)} /> },
            { key: 'returnedAt', label: 'Ngày trả', render: (row) => formatDate(row.returnedAt) },
          ]}
          pagination={{ page: damagePage, size: PAGE_SIZE, totalCount: damages.data?.totalCount, onPageChange: setDamagePage }}
        />
      </ReportSection>
    </>
  )
}
