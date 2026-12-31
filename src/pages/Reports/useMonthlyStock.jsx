import { ReceiptLong as ReceiptIcon, SwapHoriz as MovementIcon } from '@mui/icons-material'
import { useAuth } from '../../context/AuthContext'
import { useReport } from '../../hooks/useReport'
import { reportService } from '../../services/reportService'
import { getVietnamDateInputValue } from '../../utils/dateFormatting'
import { formatMoney, formatMonth, formatNumber } from './reportFormat'

export function useMonthlyStock(summary, { enabled = true, revision = 0 } = {}) {
  const { hasRole } = useAuth()
  const toDate = getVietnamDateInputValue()
  const month = toDate.slice(0, 7)
  const fromDate = month + '-01'
  const monthLabel = formatMonth(month)
  const balance = useReport(() => reportService.getInOutBalance({
    fromDate, toDate, onlyWithActivity: false, page: 1, size: 1,
  }), [fromDate, toDate], enabled, { revision, retainData: 'scope' })

  const reportPath = (tab) => '/reports?' + new URLSearchParams({ tab, fromDate, toDate })
  const balanceTo = reportPath('in-out-balance')
  const receiptsTo = reportPath('receipts')
  const inboundTo = hasRole('InventoryManager')
    ? '/class-setup/admin/stock-receipts?' + new URLSearchParams({ fromDate, toDate })
    : receiptsTo
  const value = (count, sign) => {
    if (balance.loading) return '…'
    return balance.error || count == null ? '—' : sign + formatNumber(count)
  }
  const receiptHint = [
    summary?.receiptsThisMonth != null && formatNumber(summary.receiptsThisMonth) + ' phiếu',
    summary?.receiptAmountThisMonth != null && formatMoney(summary.receiptAmountThisMonth),
  ].filter(Boolean).join(' · ')

  const tiles = [
    {
      key: 'inThisMonth',
      label: 'Nhập tháng ' + monthLabel,
      value: value(balance.data?.totalInQty, '+'),
      hint: receiptHint,
      icon: <ReceiptIcon />,
      color: 'success.main',
      valueColor: 'success.main',
      to: inboundTo,
    },
    {
      key: 'outThisMonth',
      label: 'Xuất tháng ' + monthLabel,
      value: value(balance.data?.totalOutQty, '−'),
      hint: 'Mượn, xuất hủy, mất mát',
      icon: <MovementIcon />,
      color: 'error.main',
      valueColor: balance.data?.totalOutQty > 0 ? 'error.main' : undefined,
      to: balanceTo,
    },
  ]

  return { balance, balanceTo, receiptsTo, monthLabel, tiles }
}
