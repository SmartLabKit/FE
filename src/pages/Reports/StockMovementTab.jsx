import { useEffect, useState } from 'react'
import { Alert, Autocomplete, Box, Button, TextField } from '@mui/material'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useReport } from '../../hooks/useReport'
import { inventoryService } from '../../services/inventoryService'
import { reportService } from '../../services/reportService'
import { filterComponentsByText, getDisplayCode } from '../Components/componentHelpers'
import { formatDateTime } from '../Components/inventoryLabels'
import { formatNumber, movementLabel } from './reportFormat'
import { FlatMetricGrid, ReportSection, ReportTable } from './reportUi'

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
function movementEntryLabel(row) {
  if (row.type === 'Retire') {
    if (Number(row.quantityChange || 0) > 0) return 'Tìm lại được'
    const r = String(row.reason || '').toLowerCase()
    if (r.includes('mất') || r.includes('thất lạc') || r.includes('thiếu')) return 'Mất / Thất lạc'
    return 'Thanh lý / Xuất hủy'
  }
  if (row.type === 'Adjust') {
    const qty = Number(row.quantityChange || 0)
    if (qty > 0) return 'Điều chỉnh tăng (Kiểm kê)'
    if (qty < 0) return 'Điều chỉnh giảm (Kiểm kê)'
  }
  return movementLabel(row.type)
}

export default function StockMovementTab({ filters }) {
  const { fromDate, toDate, roomId } = filters
  const navigate = useNavigate()
  const location = useLocation()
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
  const buildBackPath = () => {
    const backParams = new URLSearchParams(searchParams)
    backParams.set('tab', 'movements')
    if (componentId) backParams.set('componentId', componentId)
    if (roomId) backParams.set('roomId', roomId)
    if (fromDate) backParams.set('fromDate', fromDate)
    if (toDate) backParams.set('toDate', toDate)
    return `${location.pathname}?${backParams.toString()}`
  }

  return (
    <ReportSection
      title={data?.componentName || component?.componentName || 'Thẻ kho'}
      loading={movements.loading}
      error={movements.error}
      metricBand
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
              onClick={() =>
                navigate(`/class-setup/admin/components/${componentId}/edit`, {
                  state: { fromPath: buildBackPath(), fromLabel: 'Thẻ kho' },
                })
              }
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
          <FlatMetricGrid
            columns={{ xs: 1, sm: 2, md: 4 }}
            items={[
              { label: 'Tồn đầu kỳ', value: `${formatNumber(data.openingBalance)}${unit}` },
              { label: 'Nhập', value: `${signed(data.totalIn, '+') || 0}${unit}`, valueColor: data.totalIn > 0 ? '#2e7d32' : undefined },
              { label: 'Xuất', value: `${signed(data.totalOut, '−') || 0}${unit}`, valueColor: data.totalOut > 0 ? '#c62828' : undefined },
              { label: 'Tồn cuối kỳ', value: `${formatNumber(data.closingBalance)}${unit}` },
            ]}
          />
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
              { key: 'type', label: 'Loại giao dịch', render: (row) => movementEntryLabel(row) },
              {
                key: 'doc',
                label: 'Chứng từ / Lý do',
                render: (row) => (
                  <Box>
                    {row.receiptId && row.receiptCode && (
                      <Button
                        size="small"
                        onClick={() =>
                          navigate(`/class-setup/admin/stock-receipts/${row.receiptId}`, {
                            state: { fromPath: buildBackPath(), fromLabel: 'Thẻ kho' },
                          })
                        }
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
        </>
      )}
    </ReportSection>
  )
}
