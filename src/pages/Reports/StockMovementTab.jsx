import { useEffect, useState } from 'react'
import { Alert, Autocomplete, Box, Button, Grid, TextField } from '@mui/material'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useReport } from '../../hooks/useReport'
import { inventoryService } from '../../services/inventoryService'
import { reportService } from '../../services/reportService'
import { filterComponentsByText, getDisplayCode } from '../Components/componentHelpers'
import { formatDateTime } from '../Components/inventoryLabels'
import { formatNumber, movementLabel } from './reportFormat'
import { ReportSection, ReportTable, StatTile } from './reportUi'

const signed = (value, sign) => (Number(value) > 0 ? `${sign}${formatNumber(value)}` : '')

const readableReason = (reason) =>
  String(reason || '')
    .replace(/\s*[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi, '')
    .replace(/\b(Available|Borrowed|Lost|Retired)\b/g, (s) => ({
      Available: 'Sẵn sàng',
      Borrowed: 'Đang mượn',
      Lost: 'Thất lạc',
      Retired: 'Thanh lý',
    }[s] || s))
    .replace(/\s*->\s*/g, ' → ')
    .trim()

/**
 * Tab "Thẻ kho": tồn đầu, nhập / xuất theo loại giao dịch và tồn cuối của 1 linh kiện trong kỳ.
 * Linh kiện đang chọn nằm trên URL (?componentId=...) để các bảng khác bấm sang được và link gửi đi vẫn đúng.
 */
export default function StockMovementTab({ filters }) {
  const { fromDate, toDate, roomId } = filters
  const navigate = useNavigate()
  const { hasRole } = useAuth()
  const limitedToLab = Boolean(roomId) || !(hasRole?.('Admin') || hasRole?.('InventoryManager'))
  const canOpenComponent = hasRole?.('InventoryManager')
  const [searchParams, setSearchParams] = useSearchParams()
  const componentId = searchParams.get('componentId') || undefined

  const [components, setComponents] = useState([])

  useEffect(() => {
    let active = true
    inventoryService.getComponents()
      .then((items) => { if (active) setComponents(items) })
      .catch(() => { if (active) setComponents([]) })
    return () => { active = false }
  }, [])

  const component = components.find((item) => item.componentId === componentId) || null

  const selectComponent = (value) => {
    const next = new URLSearchParams(searchParams)
    if (value) next.set('componentId', value.componentId)
    else next.delete('componentId')
    setSearchParams(next, { replace: true })
  }

  const movements = useReport(
    () => reportService.getStockMovements({ componentId, roomId, fromDate, toDate }),
    [componentId, roomId, fromDate, toDate],
    Boolean(componentId),
  )
  const data = componentId ? movements.data : null
  const unit = data?.unit ? ` ${data.unit}` : ''

  return (
    <ReportSection
      title={data?.componentName || component?.componentName || 'Thẻ kho'}
      subtitle={data?.componentCode || component
        ? `${data?.componentCode || getDisplayCode(component)} · tối đa 366 ngày`
        : 'Tối đa 366 ngày, mặc định 30 ngày gần nhất'}
      loading={movements.loading}
      error={movements.error}
      action={
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
          <Autocomplete
            size="small"
            options={components}
            value={component}
            onChange={(_, value) => selectComponent(value)}
            filterOptions={filterComponentsByText}
            getOptionLabel={(option) => `${getDisplayCode(option)} · ${option.componentName}`}
            isOptionEqualToValue={(option, value) => option.componentId === value.componentId}
            renderInput={(params) => <TextField {...params} label="Chọn linh kiện" />}
            sx={{ minWidth: { xs: '100%', sm: 320 } }}
          />
          {canOpenComponent && componentId && (
            <Button
              variant="outlined"
              size="small"
              onClick={() => navigate(`/class-setup/admin/components/${componentId}/edit`)}
              sx={{ textTransform: 'none', fontWeight: 600 }}
            >
              Mở linh kiện
            </Button>
          )}
        </Box>
      }
    >
      {!componentId && <Alert severity="info" sx={{ m: 2 }}>Chọn một linh kiện để xem thẻ kho.</Alert>}
      {data && (
        <>
          <Grid container spacing={2} sx={{ p: 2 }}>
            <Grid size={{ xs: 6, md: 3 }}><StatTile label="Tồn đầu kỳ" value={`${formatNumber(data.openingBalance)}${unit}`} /></Grid>
            <Grid size={{ xs: 6, md: 3 }}><StatTile label="Nhập" value={`${signed(data.totalIn, '+') || 0}${unit}`} valueColor={data.totalIn > 0 ? '#2e7d32' : undefined} /></Grid>
            <Grid size={{ xs: 6, md: 3 }}><StatTile label="Xuất" value={`${signed(data.totalOut, '−') || 0}${unit}`} valueColor={data.totalOut > 0 ? '#c62828' : undefined} /></Grid>
            <Grid size={{ xs: 6, md: 3 }}><StatTile label="Tồn cuối kỳ" value={`${formatNumber(data.closingBalance)}${unit}`} /></Grid>
          </Grid>
          <Alert severity="info" sx={{ mx: 2, mb: 2, py: 0 }}>
            {limitedToLab ? 'Chuyển giữa các tủ trong lab này không tính là nhập, xuất.' : 'Chuyển giữa các tủ, các lab không tính là nhập, xuất.'}
            {' '}Phiếu nhập đã hủy cũng không tính.
          </Alert>
          <ReportTable
            rows={data.entries || []}
            rowKey={(row) => row.transactionId}
            emptyText="Chưa có giao dịch phát sinh trong kỳ."
            columns={[
              { key: 'createdAt', label: 'Thời gian', render: (row) => formatDateTime(row.createdAt) },
              { key: 'type', label: 'Loại giao dịch', render: (row) => movementLabel(row.type) },
              {
                key: 'doc',
                label: 'Chứng từ / Lý do',
                render: (row) => (
                  <Box>
                    {row.receiptId && row.receiptCode && (
                      <Button
                        size="small"
                        onClick={() => navigate(`/class-setup/admin/stock-receipts/${row.receiptId}`)}
                        sx={{ p: 0, minWidth: 0, textTransform: 'none', fontWeight: 700, mr: 1 }}
                      >
                        {row.receiptCode}
                      </Button>
                    )}
                    {row.itemCode && (
                      <Box component="span" sx={{ fontWeight: 600, color: 'text.secondary', mr: 1 }}>
                        {row.itemCode}
                      </Box>
                    )}
                    <Box component="span" sx={{ color: 'text.secondary' }}>
                      {readableReason(row.reason) || (row.receiptCode ? '' : '—')}
                    </Box>
                  </Box>
                ),
              },
              {
                key: 'location',
                label: 'Phòng / Tủ',
                render: (row) => [row.roomName, row.cabinetCode].filter(Boolean).join(' · ') || '—',
              },
              {
                key: 'quantityChange',
                label: 'Thay đổi',
                align: 'right',
                render: (row) => {
                  const val = Number(row.quantityChange || 0)
                  return (
                    <Box component="span" sx={{ color: val >= 0 ? '#2B6E50' : '#A63A3A', fontWeight: 600 }}>
                      {val >= 0 ? `+${formatNumber(val)}` : `−${formatNumber(Math.abs(val))}`}
                    </Box>
                  )
                },
              },
              {
                key: 'balanceAfter',
                label: 'Tồn sau GD',
                align: 'right',
                render: (row) => <b>{formatNumber(row.balanceAfter)}</b>,
              },
              { key: 'performedByName', label: 'Người thực hiện', render: (row) => row.performedByName || '—' },
            ]}
          />
          <Box sx={{ mt: 2, px: 2, pb: 1, fontWeight: 700, fontSize: 13, color: 'text.secondary' }}>
            Tổng hợp theo loại giao dịch
          </Box>
          <ReportTable
            rows={data.types || []}
            rowKey={(row) => row.type}
            emptyText="Không có nhập xuất trong kỳ."
            columns={[
              { key: 'type', label: 'Loại giao dịch', render: (row) => movementLabel(row.type) },
              { key: 'quantityIn', label: 'Nhập', align: 'right', render: (row) => <Box component="span" sx={{ color: '#2e7d32', fontWeight: 600 }}>{signed(row.quantityIn, '+')}</Box> },
              { key: 'quantityOut', label: 'Xuất', align: 'right', render: (row) => <Box component="span" sx={{ color: '#c62828', fontWeight: 600 }}>{signed(row.quantityOut, '−')}</Box> },
            ]}
          />
        </>
      )}
    </ReportSection>
  )
}
