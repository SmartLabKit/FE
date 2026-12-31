import { Box, Grid, Typography } from '@mui/material'
import { useReport } from '../../hooks/useReport'
import { reportService } from '../../services/reportService'
import { ISSUE_TYPES, groupIssueTypeCounts, issueTypeLabel } from '../IssueReports/issueReportLabels'
import { CHART_COLORS, CHART_DANGER, formatNumber } from './reportFormat'
import { FlatMetricGrid, ReportBar, ReportSection } from './reportUi'
import { BarChart, ShareDonut } from './reportCharts'

const TOP_COMPONENTS = 10

const formatIssues = (value) => `${formatNumber(value)} sự cố`

/** Tab "Sự cố": thống kê báo cáo sự cố tạo trong kỳ (BE tự lọc theo quyền). */
export default function IssueReportsTab({ filters, isLabStaffOnly }) {
  const { fromDate, toDate, roomId } = filters
  const issues = useReport(() => reportService.getIssueSummary({ fromDate, toDate, roomId }), [fromDate, toDate, roomId])

  const data = issues.data
  const issueCounts = groupIssueTypeCounts(data?.byType)
  const topIssues = (data?.topComponents || []).slice(0, TOP_COMPONENTS)

  return (
    <ReportSection
      title="Thống kê sự cố"
      subtitle={isLabStaffOnly ? 'Theo ngày ghi nhận và phòng lab hiện tại của linh kiện' : undefined}
      loading={issues.loading}
      error={issues.error}
      metricBand
    >
      {data && (
        <>
          <FlatMetricGrid
            columns={{ xs: 1, sm: 3 }}
            items={[
              { label: 'Tổng sự cố', value: formatNumber(data.totalIssues) },
              ...ISSUE_TYPES.map(({ value, label }) => {
                const count = issueCounts.find((group) => group.key === value)?.count ?? 0
                return { label, value: formatNumber(count), valueColor: count > 0 ? CHART_DANGER : undefined }
              }),
            ]}
          />
          <Grid container>
            <Grid size={{ xs: 12, md: 6 }}>
              <ShareDonut
                title="Theo loại"
                parts={issueCounts.map((group) => ({ name: issueTypeLabel(group.key), value: group.count }))}
                format={formatIssues}
                emptyText="Không có sự cố trong kỳ."
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              {isLabStaffOnly ? (
                <ReportBar
                  title="Linh kiện nhiều sự cố nhất"
                  items={topIssues.map((item) => ({
                    key: item.key,
                    label: <span title={item.name || item.key}>{item.name || item.key}</span>,
                    caption: item.name ? item.key : undefined,
                    value: Number(item.count || 0),
                  }))}
                  format={formatIssues}
                  emptyText="Không có sự cố trong kỳ."
                  ranked
                />
              ) : <Box sx={{ p: 2 }}>
                <Typography sx={{ fontWeight: 700, fontSize: 13, color: 'text.primary', mb: 1 }}>
                  Linh kiện nhiều sự cố nhất
                </Typography>
                {(() => {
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
              </Box>}
            </Grid>
          </Grid>
        </>
      )}
    </ReportSection>
  )
}
