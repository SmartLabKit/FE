import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Box, Chip, Grid, Paper, Tooltip, Typography, useTheme } from '@mui/material'
import CheckCircleOutlined from '@mui/icons-material/CheckCircleOutlined'
import { useAuth } from '../../context/AuthContext'
import { useReport } from '../../hooks/useReport'
import { reportService } from '../../services/reportService'
import { CHART_COLORS, CHART_DANGER, formatDate, formatDuration, formatNumber, formatPercent, formatQuantityUnit, getRows, toLabel } from './reportFormat'
import { ReportSection, ReportTable, StatTile } from './reportUi'
import { BarChart, ShareDonut } from './reportCharts'

const CHART_MAX_CLASSES = 6
const CLASS_PAGE_SIZE = 8
const TOP_COMPONENTS = 5
const brokenOf = (row) => Number(row.damagedUnits || 0) + Number(row.lostUnits || 0)
const sumOf = (rows, pick) => rows.reduce((total, row) => total + Number(pick(row) || 0), 0)

const PAGE_SIZE = 10

const componentCell = (row) => <b>{row.componentName}</b>

const getPreviousPeriod = (fromDate, toDate) => {
  if (!fromDate || !toDate) return null
  const start = Date.parse(`${fromDate}T00:00:00Z`)
  const end = Date.parse(`${toDate}T00:00:00Z`)
  const dayMs = 24 * 60 * 60 * 1000
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null

  const days = Math.floor((end - start) / dayMs) + 1
  return {
    fromDate: new Date(start - days * dayMs).toISOString().slice(0, 10),
    toDate: new Date(start - dayMs).toISOString().slice(0, 10),
    days,
  }
}

function KpiPill({ label, tooltip, isDark, tone = 'neutral' }) {
  const colors = {
    neutral: isDark
      ? { bgcolor: 'rgba(255,255,255,0.08)', color: '#A1A1AA' }
      : { bgcolor: '#F1F5F9', color: '#475569' },
    warning: isDark
      ? { bgcolor: 'rgba(245,158,11,0.16)', color: '#FBBF24' }
      : { bgcolor: 'rgba(245,158,11,0.12)', color: '#B45309' },
    danger: isDark
      ? { bgcolor: 'rgba(239,68,68,0.16)', color: '#FCA5A5' }
      : { bgcolor: 'rgba(239,68,68,0.10)', color: '#B91C1C' },
  }

  return (
    <Tooltip title={tooltip} arrow>
      <Box
        component="span"
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          height: 22,
          px: 1,
          borderRadius: '6px',
          fontSize: 12,
          fontWeight: 500,
          fontVariantNumeric: 'tabular-nums',
          whiteSpace: 'nowrap',
          cursor: 'help',
          ...colors[tone],
        }}
      >
        {label}
      </Box>
    </Tooltip>
  )
}

/** Tab "Mượn trả": thống kê đơn, theo lớp, linh kiện mượn nhiều, quá hạn, hư hỏng / mất. */
export default function BorrowReportsTab({ filters }) {
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'
  const dividerColor = isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0'
  const { fromDate, toDate, roomId } = filters
  const { hasRole } = useAuth()
  const isLecturerOnly = hasRole?.('Lecturer') && !hasRole?.('Admin') && !hasRole?.('InventoryManager') && !hasRole?.('LabStaff')
  const navigate = useNavigate()
  const openBorrowRequest = (row) => navigate(`/borrow/requests/${row.borrowRequestId}`)
  const period = { fromDate, toDate, roomId }
  const previousPeriod = getPreviousPeriod(fromDate, toDate)

  const summary = useReport(() => reportService.getBorrowSummary(period), [fromDate, toDate, roomId], !isLecturerOnly)
  const byClass = useReport(() => reportService.getClassUsage(period), [fromDate, toDate, roomId])
  const previousByClass = useReport(
    () => reportService.getClassUsage({ fromDate: previousPeriod.fromDate, toDate: previousPeriod.toDate, roomId }),
    [previousPeriod?.fromDate, previousPeriod?.toDate, roomId],
    isLecturerOnly && Boolean(previousPeriod),
  )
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
  const currentRequestTotal = sumOf(classRows, (row) => row.requestCount)
  const previousRequestTotal = sumOf(getRows(previousByClass.data), (row) => row.requestCount)
  let requestChangePill = null
  if (!byClass.loading && !previousByClass.loading && byClass.data && previousByClass.error) {
    requestChangePill = {
      label: 'Lỗi so sánh',
      tooltip: `Không thể tải dữ liệu kỳ trước: ${previousByClass.error}`,
      tone: 'warning',
    }
  } else if (!byClass.loading && !previousByClass.loading && byClass.data && previousByClass.data) {
    if (previousRequestTotal === 0 && currentRequestTotal > 0) {
      requestChangePill = {
        label: 'Mới',
        tooltip: `So với khoảng ${previousPeriod.days} ngày trước (0 → ${formatNumber(currentRequestTotal)} đơn)`,
      }
    } else if (previousRequestTotal > 0) {
      const change = ((currentRequestTotal - previousRequestTotal) / previousRequestTotal) * 100
      const roundedChange = Number(change.toFixed(1))
      requestChangePill = {
        label: `${roundedChange > 0 ? '+' : ''}${formatPercent(roundedChange)}`,
        tooltip: `So với khoảng ${previousPeriod.days} ngày trước (${formatNumber(previousRequestTotal)} → ${formatNumber(currentRequestTotal)} đơn)`,
      }
    }
  }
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
        <Paper
          elevation={0}
          sx={{
            mb: 2,
            borderRadius: '14px',
            bgcolor: isDark ? '#18181B' : '#FFFFFF',
            border: `1px solid ${dividerColor}`,
            overflow: 'hidden',
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
          }}
        >
          {[
            {
              label: 'Đơn đã giao trong kỳ',
              value: classTotal((row) => row.requestCount),
              pills: [
                ...(byClass.data && !byClass.loading ? [{
                  label: `${formatNumber(classRows.length)} lớp`,
                  tooltip: `Tổng đơn đã giao từ ${formatNumber(classRows.length)} lớp trong kỳ đang xem`,
                }] : []),
                ...(requestChangePill ? [requestChangePill] : []),
              ],
              dotColor: isDark ? '#60A5FA' : '#0B4F96',
            },
            {
              label: 'Linh kiện đang giữ',
              value: formatNumber(holdingTotal),
              pills: issuedTotal > 0 ? [{
                label: formatPercent((holdingTotal / issuedTotal) * 100),
                tooltip: `Đang giữ ${formatNumber(holdingTotal)} / ${formatNumber(issuedTotal)} món đã giao trong kỳ`,
              }] : [],
              dotColor: isDark ? '#3B82F6' : '#0B4F96',
            },
            {
              label: 'Đơn đang quá hạn',
              value: overdue.loading ? '…' : formatNumber(overdueTotal),
              pills: overdueTotal > 0 ? [{
                label: 'Hiện tại',
                tooltip: 'Số đơn quá hạn tại thời điểm hiện tại, không phụ thuộc khoảng thời gian đang xem.',
                tone: 'danger',
              }] : [],
              dotColor: overdueTotal > 0 ? '#EF4444' : isDark ? '#52525B' : '#94A3B8',
            },
            {
              label: 'Trả hỏng / mất',
              value: byClass.data ? formatNumber(brokenTotal) : '—',
              pills: issuedTotal > 0 && brokenTotal > 0 ? [{
                label: formatPercent((brokenTotal / issuedTotal) * 100),
                tooltip: `${formatNumber(brokenTotal)} / ${formatNumber(issuedTotal)} món đã giao trong kỳ bị hỏng hoặc mất`,
                tone: 'warning',
              }] : [],
              dotColor: brokenTotal > 0 ? '#F59E0B' : isDark ? '#52525B' : '#94A3B8',
            },
          ].map((kpi, idx) => (
            <Box
              key={kpi.label}
              sx={{
                px: 2.5,
                py: 2.25,
                minWidth: 0,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                borderRight: {
                  xs: 'none',
                  sm: idx % 2 === 0 ? `1px solid ${dividerColor}` : 'none',
                  md: idx < 3 ? `1px solid ${dividerColor}` : 'none',
                },
                borderBottom: {
                  xs: idx < 3 ? `1px solid ${dividerColor}` : 'none',
                  sm: idx < 2 ? `1px solid ${dividerColor}` : 'none',
                  md: 'none',
                },
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: kpi.dotColor, flexShrink: 0 }} />
                <Typography sx={{ fontSize: 12, fontWeight: 500, color: isDark ? '#A1A1AA' : '#64748B' }} noWrap>
                  {kpi.label}
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1.5 }}>
                <Typography
                  sx={{
                    fontSize: 'clamp(2rem, 2.5vw, 2.5rem)',
                    fontWeight: 700,
                    lineHeight: 1,
                    letterSpacing: '-0.02em',
                    color: isDark ? '#FAFAFA' : '#0F172A',
                    fontVariantNumeric: 'tabular-nums',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {kpi.value}
                </Typography>
                {kpi.pills?.map((pill) => (
                  <KpiPill key={`${kpi.label}-${pill.label}`} {...pill} isDark={isDark} />
                ))}
              </Box>
            </Box>
          ))}
        </Paper>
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
          <Grid size={{ xs: 12, lg: 4 }}>
            <ReportSection
              title="Tỉ lệ tình trạng linh kiện"
              loading={byClass.loading}
              error={byClass.error}
              sx={{ height: '100%' }}
            >
              <ShareDonut
                parts={[
                  { name: 'Đã trả tốt', value: returnedGoodTotal, color: '#10B981' },
                  { name: 'Đang giữ', value: holdingTotal, color: isDark ? '#3B82F6' : '#0B4F96' },
                  { name: 'Hỏng / mất', value: brokenTotal, color: isDark ? '#EF4444' : '#DC2626' },
                ].filter((part) => part.value > 0)}
                format={(value) => `${formatNumber(value)} món`}
                emptyText="Chưa có dữ liệu mượn linh kiện trong kỳ."
              />
            </ReportSection>
          </Grid>
        )}
        <Grid size={isLecturerOnly ? { xs: 12, lg: 8 } : 12}>
          <ReportSection
            title={isLecturerOnly ? 'Mức mượn theo lớp phụ trách' : 'Mức mượn theo lớp'}
            loading={byClass.loading}
            error={byClass.error}
            sx={{ height: '100%' }}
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
                centerSingleBars
              />
            )}
            {chartClasses.length === 0 && (
              <Typography sx={{ p: 2, color: 'text.secondary', fontSize: 13 }}>
                Chưa có dữ liệu mượn theo lớp trong kỳ.
              </Typography>
            )}
          </ReportSection>
        </Grid>
        <Grid size={12}>
          <ReportSection title="Số liệu theo lớp" loading={byClass.loading} error={byClass.error}>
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
              comfortableEdges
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
          <Grid size={12}>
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
        loading={overdue.loading}
        error={overdue.error}
      >
        <ReportTable
          rows={getRows(overdue.data)}
          rowKey={(row) => row.borrowRequestId}
          onRowClick={openBorrowRequest}
          emptyText="Không có đơn mượn quá hạn."
          emptyIcon={CheckCircleOutlined}
          compactEmpty
          hideEmptyPagination
          alignPaginationRight
          comfortableEdges
          columns={[
            { key: 'requestCode', label: 'Mã đơn', render: (row) => <Box component="span" sx={{ color: 'primary.main', fontWeight: 600 }}>{row.requestCode}</Box> },
            { key: 'requesterName', label: 'Người mượn', render: (row) => row.requesterName || '—' },
            { key: 'classCode', label: 'Lớp', render: (row) => <Box component="span" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{row.classCode || '—'}</Box> },
            { key: 'projectTitle', label: 'Đề tài', render: (row) => row.projectTitle || '—' },
            { key: 'roomCode', label: 'Lab' },
            { key: 'dueDate', label: 'Hạn trả', render: (row) => formatDate(row.dueDate) },
            { key: 'daysOverdue', label: 'Trễ', align: 'right', render: (row) => <Chip size="small" color="error" label={`${row.daysOverdue} ngày`} /> },
          ]}
          pagination={{ page: overduePage, size: PAGE_SIZE, totalCount: overdue.data?.totalCount, onPageChange: setOverduePage }}
        />
      </ReportSection>

      <ReportSection
        title="Linh kiện hư hỏng / mất khi trả"
        loading={damages.loading}
        error={damages.error}
      >
        <ReportTable
          rows={getRows(damages.data)}
          onRowClick={openBorrowRequest}
          rowKey={(row) => `${row.borrowRequestId}-${row.componentCode}-${row.itemCode || ''}-${row.returnedAt}`}
          emptyText="Không có linh kiện hư hỏng hoặc mất trong kỳ."
          emptyIcon={CheckCircleOutlined}
          compactEmpty
          hideEmptyPagination
          alignPaginationRight
          comfortableEdges
          columns={[
            { key: 'requestCode', label: 'Mã đơn', render: (row) => <Box component="span" sx={{ color: 'primary.main', fontWeight: 600 }}>{row.requestCode}</Box> },
            { key: 'requesterName', label: 'Người mượn', render: (row) => row.requesterName || '—' },
            { key: 'classCode', label: 'Lớp', render: (row) => row.classCode || '—' },
            { key: 'componentName', label: 'Linh kiện', render: componentCell },
            { key: 'itemCode', label: 'Mã thiết bị', render: (row) => row.itemCode || '—' },
            {
              key: 'returnCondition',
              label: 'Tình trạng',
              sortLabelSx: {
                border: 0,
                borderRadius: 0,
                px: 0,
                bgcolor: 'transparent',
                '&:hover': { color: 'primary.main', bgcolor: 'transparent' },
                '&.Mui-active': { color: 'primary.main' },
              },
              render: (row) => <Chip size="small" color={row.returnCondition === 'Lost' ? 'error' : 'warning'} label={toLabel(row.returnCondition)} />,
            },
            { key: 'returnedAt', label: 'Ngày trả', render: (row) => formatDate(row.returnedAt) },
          ]}
          pagination={{ page: damagePage, size: PAGE_SIZE, totalCount: damages.data?.totalCount, onPageChange: setDamagePage }}
        />
      </ReportSection>
    </>
  )
}
