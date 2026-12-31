import { reportService } from '../../services/reportService'
import { getAllPages } from '../../utils/pagination'
import { normalizeSearchText } from '../Components/componentHelpers'
import { compareBorrowedComponents, summarizePeriodAudits } from './reportFormat'

export const STOCK_FILTERS = [
  { value: 'Stocked', label: 'Từng có trong kho' },
  { value: 'OutOfStock', label: 'Hết hàng' },
  { value: 'BelowMinStock', label: 'Dưới mức tối thiểu (còn hàng)' },
  { value: 'LowStock', label: 'Sắp hết' },
  { value: 'All', label: 'Mọi linh kiện' },
]

export function readStockStatus(status) {
  return STOCK_FILTERS.some((item) => item.value === status) ? status : 'Stocked'
}

export async function loadInventoryStock({ status, ...filters }) {
  const belowMinimum = status === 'BelowMinStock'
  const rows = await getAllPages(reportService.getStockSummary, {
    ...filters,
    status: belowMinimum ? 'LowStock' : status === 'All' ? undefined : status,
  })
  return belowMinimum ? rows.filter((row) => row.available > 0) : rows
}

export async function loadInOutBalance(filters) {
  let report
  const rows = await getAllPages(async (pageParams) => {
    const response = await reportService.getInOutBalance(pageParams)
    report ??= response
    return response?.items
  }, filters, { size: 500 })
  return { ...report, items: { ...report?.items, items: rows } }
}

export function calcTurnover(outQty, openingQty, closingQty) {
  const avg = (Number(openingQty || 0) + Number(closingQty || 0)) / 2
  return avg > 0 ? Number(outQty || 0) / avg : null
}

export function filterBorrowedComponents(components, search, metric) {
  const terms = normalizeSearchText(search).split(/\s+/).filter(Boolean)
  return components.filter((row) => {
    const searchable = normalizeSearchText(`${row.componentName || ''} ${row.componentCode || ''}`)
    return terms.every((term) => searchable.includes(term))
  }).sort((a, b) => compareBorrowedComponents(a, b, metric))
}

export async function loadPeriodActivity(period, canSeeMoney) {
  const [borrowSummary, issues, receipts, losses] = await Promise.all([
    reportService.getBorrowSummary(period),
    reportService.getIssueSummary(period),
    canSeeMoney ? reportService.getReceiptReport(period) : null,
    canSeeMoney ? reportService.getLosses(period) : null,
  ])
  return { borrowSummary, issues, receipts, losses }
}

export async function loadPeriodStock(roomId) {
  const [stockValue, stockRows] = await Promise.all([
    reportService.getStockValue({ roomId }),
    loadInventoryStock({ roomId, status: 'Stocked' }),
  ])
  return { stockValue, stockRows }
}

export function summarizePeriodReport({
  borrowSummary, issues, receipts, losses, stockValue, stockRows = [], audits = [], overdueCount,
}, period) {
  const countIssues = (status) => Number(issues?.byStatus?.find((group) => group.key === status)?.count || 0)
  const totalStockValue = Number(stockValue?.totalValue || 0)
  const totalLossValue = Number(losses?.totalValue || 0)
  return {
    audits: summarizePeriodAudits(audits, period),
    openIssues: countIssues('Open'),
    confirmedIssues: countIssues('Confirmed'),
    issueTotal: Number(issues?.totalIssues || 0),
    overdueCount: Number(overdueCount || 0),
    totalRequests: Number(borrowSummary?.totalRequests || 0),
    rejectionRate: borrowSummary?.rejectionRate ?? null,
    receiptAmount: Number(receipts?.totalAmount || 0),
    receiptCount: Number(receipts?.receiptCount || 0),
    totalStockValue,
    totalLossValue,
    lossRatio: totalStockValue > 0 ? (totalLossValue / totalStockValue) * 100 : null,
    totalStockUnits: stockRows.reduce((sum, row) => sum + Number(row.available || 0) + Number(row.borrowed || 0), 0),
    totalComponentTypes: stockRows.length,
    lostUnits: Number(losses?.lostUnits || 0),
    retiredUnits: Number(losses?.retiredUnits || 0),
    adjustedOutQuantity: Number(losses?.adjustedOutQuantity || 0),
  }
}
