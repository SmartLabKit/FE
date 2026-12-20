import { Box, Grid, Typography } from '@mui/material'
import { useReport } from '../../hooks/useReport'
import { reportService } from '../../services/reportService'
import { CHART_COLORS, CHART_DANGER, formatNumber, toLabel } from './reportFormat'
import { ReportSection, StatTile } from './reportUi'
import { BarChart, ShareDonut } from './reportCharts'

const TOP_COMPONENTS = 10

const toParts = (groups) => (groups || []).map((group) => ({ name: toLabel(group.key), value: group.count }))
const formatIssues = (value) => `${formatNumber(value)} sự cố`

/** Tab "Sự cố": thống kê báo cáo sự cố tạo trong kỳ (BE tự lọc theo quyền). */
export default function IssueReportsTab({ filters }) {
  const { fromDate, toDate, roomId } = filters
  const issues = useReport(() => reportService.getIssueSummary({ fromDate, toDate, roomId }), [fromDate, toDate, roomId])

  const data = issues.data
  const countOf = (type) => (data?.byType || []).find((group) => group.key === type)?.count || 0

  return (
    <ReportSection title="Thống kê sự cố" subtitle="Sự cố ghi nhận trong kỳ, không tính sự cố bị từ chối hoặc hủy" loading={issues.loading} error={issues.error}>
      {data && (
        <>
          <Grid container spacing={2} sx={{ p: 2, pb: 0 }}>
            <Grid size={{ xs: 6, md: 3 }}><StatTile label="Tổng sự cố" value={formatNumber(data.totalIssues)} /></Grid>
            {['Damaged', 'Burnt', 'Lost'].map((type) => (
              <Grid key={type} size={{ xs: 6, md: 3 }}>
                <StatTile
                  label={toLabel(type)}
                  value={formatNumber(countOf(type))}
                  valueColor={countOf(type) > 0 ? CHART_DANGER : undefined}
                />
              </Grid>
            ))}
          </Grid>
          <Grid container>
            <Grid size={{ xs: 12, md: 6 }}>
              <ShareDonut title="Theo loại" parts={toParts(data.byType)} format={formatIssues} emptyText="Không có sự cố trong kỳ." />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <Box sx={{ p: 2 }}>
                <Typography sx={{ fontWeight: 700, fontSize: 13, color: 'text.primary', mb: 1 }}>
                  Linh kiện nhiều sự cố nhất
                </Typography>
                {(() => {
                  const topIssues = (data.topComponents || []).slice(0, TOP_COMPONENTS)
                  if (topIssues.length === 0) {
                    return <Typography sx={{ color: 'text.secondary', fontSize: 13 }}>Không có sự cố trong kỳ.</Typography>
                  }
                  return (
                    <BarChart
                      categories={topIssues.map((group) => group.key)}
                      series={[{
                        name: 'Số sự cố',
                        color: CHART_COLORS[0],
                        values: topIssues.map((group) => Number(group.count || 0)),
                      }]}
                      height={340}
                      showValues
                      tooltip={(index) => {
                        const item = topIssues[index]
                        return `${item.name || item.key}${item.name ? ` (${item.key})` : ''}: ${formatIssues(item.count)}`
                      }}
                    />
                  )
                })()}
              </Box>
            </Grid>
          </Grid>
        </>
      )}
    </ReportSection>
  )
}
