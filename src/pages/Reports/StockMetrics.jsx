import { useState } from 'react'
import { ArrowForward as ArrowIcon, ExpandMore, NorthEast } from '@mui/icons-material'
import { Box, Button, Divider, Stack, Typography } from '@mui/material'
import { Link } from 'react-router-dom'
import { replenishmentCount, reportValue } from './operationsDashboardData'
import { formatMoney, formatNumber, inventoryReportPath } from './reportFormat'

const rowSx = {
  width: '100%', gap: 1, px: 0, minHeight: 39, justifyContent: 'space-between',
  textAlign: 'left', textTransform: 'none', color: 'text.secondary',
  '@media (pointer: coarse)': { minHeight: 44 },
}

function MetricLink({ label, value, to, color = 'primary.main', nested = false, arrowIcon }) {
  return (
    <Button
      component={Link} to={to}
      sx={[rowSx, nested && {
        minHeight: 31, pl: 3, pr: 2.75,
        '&::before': {
          content: '""', position: 'absolute', left: 7, top: '-50%', height: '100%', width: 11,
          borderLeft: 1, borderBottom: 1, borderColor: 'divider', borderBottomLeftRadius: 5,
        },
        '&:first-of-type::before': { top: 0, height: '50%' },
      }]}
    >
      <Typography component="span" variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        {nested && <Box component="span" sx={{ bgcolor: color, width: 7, height: 7, borderRadius: '50%', flexShrink: 0 }} />}
        {label}
      </Typography>
      <Stack component="span" direction="row" spacing={1} sx={{ alignItems: 'center', color, flexShrink: 0 }}>
        <Typography component="span" variant="body2" sx={{ fontWeight: 800 }}>{value}</Typography>
        {!nested && (arrowIcon || <NorthEast fontSize="inherit" />)}
      </Stack>
    </Button>
  )
}

export default function StockMetrics({ counts, balance, balanceTo, issue, internalLinkArrow = false }) {
  const [expanded, setExpanded] = useState(true)
  const { totalComponents, outOfStockCount, belowMinStockCount, stockValue } = counts.data ?? {}
  const arrowIcon = internalLinkArrow ? <ArrowIcon fontSize="inherit" /> : undefined
  const available = totalComponents != null && outOfStockCount != null && totalComponents >= outOfStockCount
    ? totalComponents - outOfStockCount : null

  return (
    <Stack divider={<Divider />} sx={{ px: 2 }}>
      <MetricLink
        label="Mã linh kiện còn hàng" to={inventoryReportPath('All')}
        value={reportValue(counts, available, (n) => formatNumber(n) + ' / ' + formatNumber(totalComponents))}
        arrowIcon={arrowIcon}
      />
      <Box>
        <Button aria-expanded={expanded} onClick={() => setExpanded((open) => !open)} sx={rowSx}>
          <Typography component="span" variant="body2" sx={{ fontWeight: 700, color: 'text.primary' }}>
            Linh kiện cần bổ sung
          </Typography>
          <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: 'warning.main', fontWeight: 800 }}>
            {reportValue(counts, replenishmentCount(counts.data))}
            <ExpandMore sx={{ fontSize: 16, color: 'text.secondary', transform: expanded ? 'rotate(180deg)' : undefined }} />
          </Box>
        </Button>
        {expanded && (
          <Box sx={{ pb: 1 }}>
            <MetricLink nested label="Hết hàng" color="error.main" to={inventoryReportPath('OutOfStock')}
              value={reportValue(counts, outOfStockCount)} />
            <MetricLink nested label="Dưới mức tối thiểu" color="warning.main" to={inventoryReportPath('BelowMinStock')}
              value={reportValue(counts, belowMinStockCount)} />
          </Box>
        )}
      </Box>
      <MetricLink label="Tổng tồn (linh kiện)" to={balanceTo} value={reportValue(balance, balance.data?.totalClosingQty)} arrowIcon={arrowIcon} />
      <MetricLink label="Giá trị tồn kho" color="success.main" to={inventoryReportPath()} value={reportValue(counts, stockValue, formatMoney)} arrowIcon={arrowIcon} />
      <MetricLink {...issue} arrowIcon={arrowIcon} />
    </Stack>
  )
}
