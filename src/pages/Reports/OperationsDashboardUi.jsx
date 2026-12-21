import { useState } from 'react'
import { ArrowForward, NorthEast } from '@mui/icons-material'
import { Alert, Box, Button, Chip, Grid, Stack, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { Link } from 'react-router-dom'
import PortalLayout from '../../components/layout/PortalLayout'
import DotStatus from '../../components/common/DotStatus'
import { formatNumber } from './reportFormat'
import { ReportSection, StatTile } from './reportUi'

export function DashboardFrame({ title, subtitle, action, tiles, children }) {
  return (
    <PortalLayout>
      <Box sx={{ maxWidth: 1440, mx: 'auto' }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between', mb: 2.5 }}>
          <Box>
            <Typography component="h1" variant="h5" sx={{ fontWeight: 800 }}>{title}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{subtitle}</Typography>
          </Box>
          {action}
        </Stack>
        <Grid container columns={{ xs: 1, sm: 2, lg: tiles.length }} spacing={2} sx={{ mb: 2.5 }}>
          {tiles.map(({ key, ...tile }) => (
            <Grid key={key} size={1}>
              <StatTile {...tile} />
            </Grid>
          ))}
        </Grid>
        {children}
      </Box>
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

export function DashboardWork({ groups, selected, clear }) {
  const [limit, setLimit] = useState(4)
  const shownGroups = selected ? groups.filter((group) => group.key === selected) : groups
  const loadedGroups = shownGroups.filter((group) => !group.report.error)
  const rows = loadedGroups.flatMap((group) => group.rows)
  const firstOfEach = loadedGroups.flatMap((group) => group.rows.slice(0, 1))
  const preview = [...firstOfEach, ...loadedGroups.flatMap((group) => group.rows.slice(1))].slice(0, limit)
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
      {rows.length ? (
        <>
          <Stack divider={<Box sx={{ borderBottom: 1, borderColor: 'divider' }} />} sx={{ px: 2 }}>
            {preview.map(({ key, ...row }) => <DashboardWorkRow key={key} {...row} />)}
          </Stack>
          <Stack direction="row" sx={{ px: 2, py: 1, gap: 1, alignItems: 'center', justifyContent: 'space-between', bgcolor: 'action.hover' }}>
            <Typography variant="caption" color="text.secondary">{formatNumber(rows.length)} {error ? 'việc đã tải' : 'việc trong phạm vi'}</Typography>
            {preview.length < rows.length && (
              <Button size="small" onClick={() => setLimit((current) => current + 8)} sx={{ textTransform: 'none' }}>Xem thêm</Button>
            )}
          </Stack>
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
