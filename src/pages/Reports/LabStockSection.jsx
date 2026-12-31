import { useState } from 'react'
import { Inventory2Outlined, RemoveShoppingCartOutlined, WarningAmber } from '@mui/icons-material'
import { Alert, Box, Chip, Grid, Stack, Typography } from '@mui/material'
import { useReport } from '../../hooks/useReport'
import { reportValue } from './operationsDashboardData'
import { formatNumber, formatQuantityUnit } from './reportFormat'
import { ReportSection, ReportTable, StatTile } from './reportUi'

const PAGE_SIZE = 6
const filters = [
  { key: 'out', label: 'Mã hết hàng', heading: 'Linh kiện hết hàng', icon: RemoveShoppingCartOutlined, color: 'error.main' },
  { key: 'below', label: 'Mã dưới mức tối thiểu', heading: 'Linh kiện dưới mức tối thiểu', icon: WarningAmber, color: 'warning.main' },
]
const componentColumn = {
  key: 'componentName',
  label: 'Linh kiện',
  render: ({ componentName, componentCode }) => (
    <Stack>
      <Typography variant="body2" sx={{ fontWeight: 700 }}>{componentName || componentCode}</Typography>
      {componentName && <Typography variant="caption" color="text.secondary">{componentCode}</Typography>}
    </Stack>
  ),
}
const roomColumn = {
  key: 'roomCodes',
  label: 'Lab được phân công',
  render: ({ roomCodes }) => roomCodes.join(' · '),
}
const quantityColumns = [
  {
    key: 'available',
    label: 'Còn sẵn sàng',
    align: 'right',
    render: ({ available, unit }) => (
      <Chip size="small" color={available <= 0 ? 'error' : 'warning'} label={formatQuantityUnit(available, unit)} />
    ),
  },
  { key: 'minStock', label: 'Mức tối thiểu', align: 'right', render: ({ minStock, unit }) => minStock == null ? '—' : formatQuantityUnit(minStock, unit) },
]

function summarizeStock(labs, stockByRoom) {
  const components = new Map()
  for (const { roomId, roomCode } of labs) {
    for (const row of stockByRoom.get(roomId)) {
      const component = components.get(row.componentId)
      if (component) {
        component.available += row.available
        component.minStock ??= row.minStock
        component.roomCodes.push(roomCode)
      } else {
        components.set(row.componentId, { ...row, roomCodes: [roomCode] })
      }
    }
  }

  const ordered = [...components.values()].sort((a, b) => a.componentCode.localeCompare(b.componentCode, 'vi'))
  const out = ordered.filter(({ available }) => available <= 0)
  const below = ordered.filter(({ available, minStock }) => available > 0 && minStock != null && available < minStock)
  below.sort((a, b) => (b.minStock - b.available) - (a.minStock - a.available))
  return { assigned: components.size, inStock: components.size - out.length, out, below }
}

export default function LabStockSection({ title, action, labs, roomsLoading, roomsError, loadRoomStock, revision, showLabColumn = false }) {
  const [filter, setFilter] = useState('out')
  const [pagination, setPagination] = useState({ scope: '', page: 1 })
  const roomIds = labs.map(({ roomId }) => roomId)
  const scope = roomIds.join(',')
  if (pagination.scope !== scope) setPagination({ scope, page: 1 })
  const stock = useReport(async () => new Map(await Promise.all(roomIds.map(async (roomId) => {
    try {
      return [roomId, await loadRoomStock(roomId)]
    } catch {
      return [roomId, null]
    }
  }))), [roomIds], roomIds.length > 0, { revision, retainData: 'scope' })
  const stockFailed = roomIds.some((roomId) => stock.data?.get(roomId) === null)
  const totals = roomIds.length && roomIds.every((roomId) => Array.isArray(stock.data?.get(roomId)))
    ? summarizeStock(labs, stock.data)
    : null

  const tiles = [
    {
      label: 'Mã linh kiện còn hàng',
      value: reportValue(stock, totals?.inStock, (count) => `${formatNumber(count)} / ${formatNumber(totals.assigned)}`),
      icon: <Inventory2Outlined fontSize="small" />,
      color: 'primary.main',
    },
    ...filters.map(({ key, label, icon: Icon, color }) => ({
      label, icon: <Icon fontSize="small" />, color,
      value: reportValue(stock, totals?.[key].length),
      selected: filter === key,
      onClick: () => {
        setFilter(key)
        setPagination({ scope, page: 1 })
      },
    })),
  ]
  const visible = totals?.[filter] ?? []
  const { heading } = filters.find(({ key }) => key === filter)
  const currentPage = pagination.scope === scope ? pagination.page : 1
  const page = Math.min(currentPage, Math.max(1, Math.ceil(visible.length / PAGE_SIZE)))
  const offset = (page - 1) * PAGE_SIZE
  const columns = [componentColumn, ...(showLabColumn && labs.length > 1 ? [roomColumn] : []), ...quantityColumns]

  return (
    <ReportSection
      title={title}
      subtitle="Tồn sẵn sàng của các mã linh kiện đang hoạt động được phân công"
      action={action}
      loading={roomsLoading}
      error={roomsError || stock.error}
    >
      {stockFailed && <Alert severity="warning" sx={{ m: 2 }}>Một số số liệu tồn kho chưa tải được.</Alert>}
      {labs.length > 0 && (
        <Box sx={{ p: 2 }}>
          <Grid container spacing={1}>
            {tiles.map(({ label, ...tile }) => (
              <Grid key={label} size={{ xs: 12, sm: 4 }}>
                <StatTile label={label} {...tile} />
              </Grid>
            ))}
          </Grid>
        </Box>
      )}
      {totals && !stock.loading && (
        <>
          <Typography component="h2" variant="body2" sx={{ px: 2, pb: 1, fontWeight: 750 }}>{heading}</Typography>
          <ReportTable
            columns={columns}
            rows={visible.slice(offset, offset + PAGE_SIZE)}
            rowKey={(row) => row.componentId}
            emptyText={`Không có ${heading.toLowerCase()} trong phạm vi đang xem.`}
            pagination={visible.length > PAGE_SIZE ? {
              page, size: PAGE_SIZE, totalCount: visible.length, onPageChange: (nextPage) => setPagination({ scope, page: nextPage }),
            } : undefined}
          />
        </>
      )}
    </ReportSection>
  )
}
