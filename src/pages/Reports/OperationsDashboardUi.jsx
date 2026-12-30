import { useState } from 'react'
import { ArrowForward, NorthEast } from '@mui/icons-material'
import { Alert, Box, Button, Grid, Stack, TablePagination, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { Link } from 'react-router-dom'
import PortalLayout from '../../components/layout/PortalLayout'
import DotStatus from '../../components/common/DotStatus'
import { formatNumber } from './reportFormat'
import { ReportSection, StatTile } from './reportUi'

export function DashboardFrame({ title, subtitle, action, tiles = [], children }) {
  return (
    <PortalLayout>
      <>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between', mb: 2.5 }}>
          <Box>
            <Typography component="h1" variant="h5" sx={{ fontWeight: 800 }}>{title}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{subtitle}</Typography>
          </Box>
          {action}
        </Stack>
        {tiles.length > 0 && (
          <Grid container columns={{ xs: 1, sm: 2, lg: tiles.length }} spacing={2} sx={{ mb: 2.5 }}>
            {tiles.map(({ key, ...tile }) => (
              <Grid key={key} size={1}>
                <StatTile {...tile} />
              </Grid>
            ))}
          </Grid>
        )}
        {children}
      </>
    </PortalLayout>
  )
}

export function DashboardWorkRow({ title, details, status, tone, icon: Icon, to }) {
  return (
    <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0, py: 1.25 }}>
      {Icon && (
        <Box sx={(theme) => ({
          display: 'grid', placeItems: 'center', width: 34, height: 34, flexShrink: 0, borderRadius: 1,
          color: theme.palette[tone].main,
          bgcolor: alpha(theme.palette[tone].main, 0.1),
        })}>
          <Icon fontSize="small" />
        </Box>
      )}
      <Box sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
        <Typography variant="body2" sx={{ fontWeight: 700, color: 'text.primary' }}>{title}</Typography>
        <Stack direction="row" spacing={1.25} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center', mt: 0.4 }}>
          {status && <DotStatus color={tone || 'default'} label={status} sx={{ '& span:last-of-type': { fontSize: 12.5 } }} />}
          {details && <Typography variant="caption" color="text.secondary">{details}</Typography>}
        </Stack>
      </Box>
      <Button component={Link} to={to} size="small" endIcon={<ArrowForward />} aria-label={'Xem ' + title} sx={{ textTransform: 'none', flexShrink: 0 }}>
        Xem
      </Button>
    </Stack>
  )
}

const WORK_PAGE_SIZE = 4

export function DashboardWork({ groups, selected, clear }) {
  const [page, setPage] = useState(0)
  const shownGroups = selected ? groups.filter((group) => group.key === selected) : groups
  const loadedGroups = shownGroups.filter((group) => !group.report.error)
  const firstOfEach = loadedGroups.flatMap((group) => group.rows.slice(0, 1))
  const orderedRows = [...firstOfEach, ...loadedGroups.flatMap((group) => group.rows.slice(1))]
  const maxPage = Math.max(0, Math.ceil(orderedRows.length / WORK_PAGE_SIZE) - 1)
  const safePage = Math.min(page, maxPage)
  const pageRows = orderedRows.slice(safePage * WORK_PAGE_SIZE, (safePage + 1) * WORK_PAGE_SIZE)
  const loading = shownGroups.some((group) => group.report.loading)
  const error = shownGroups.find((group) => group.report.error)?.report.error

  return (
    <ReportSection
      title="Việc cần xử lý"
      subtitle={selected ? shownGroups[0]?.label : 'Các việc cần xử lý trong phạm vi đang xem'}
      action={selected && <Button onClick={clear} size="small" sx={{ textTransform: 'none' }}>Xem tất cả nhóm việc</Button>}
      loading={loading}
      error={loadedGroups.length === 0 ? error : undefined}
    >
      {error && <Alert severity="warning" sx={{ m: 2 }}>Một số nhóm việc chưa tải được.</Alert>}
      {orderedRows.length ? (
        <>
          <Stack divider={<Box sx={{ borderBottom: 1, borderColor: 'divider' }} />} sx={{ px: 2 }}>
            {pageRows.map(({ key, ...row }) => <DashboardWorkRow key={key} {...row} />)}
          </Stack>
          <TablePagination
            component="div"
            count={orderedRows.length}
            page={safePage}
            onPageChange={(_, nextPage) => setPage(nextPage)}
            rowsPerPage={WORK_PAGE_SIZE}
            rowsPerPageOptions={[WORK_PAGE_SIZE]}
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${formatNumber(count)} việc`}
            sx={{ bgcolor: 'action.hover', borderTop: '1px solid', borderColor: 'divider' }}
          />
        </>
      ) : !error && <Typography color="text.secondary" variant="body2" sx={{ p: 2 }}>Không có việc cần xử lý.</Typography>}
    </ReportSection>
  )
}

export function DashboardReportLinks({ reports, roomId, columns = 1 }) {
  return (
    <ReportSection title="Báo cáo liên quan">
      <Grid container spacing={1} sx={{ p: 2 }}>
        {reports.map(([tab, label]) => (
          <Grid key={tab} size={{ xs: 12, sm: 12 / Math.min(columns, 2), lg: 12 / columns }}>
            <Button
              component={Link}
              to={'/reports?' + new URLSearchParams({ tab, ...(roomId ? { roomId } : {}) })}
              fullWidth
              variant="outlined"
              endIcon={<NorthEast />}
              sx={{ textTransform: 'none', justifyContent: 'space-between', textAlign: 'left', borderColor: 'divider' }}
            >
              {label}
            </Button>
          </Grid>
        ))}
      </Grid>
    </ReportSection>
  )
}
