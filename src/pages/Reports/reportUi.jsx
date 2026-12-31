import { useMemo } from 'react'
import {
  Alert, Box, Card, CardActionArea, CardContent, Chip, LinearProgress, Paper, Skeleton, Table, TableBody, TableCell,
  TableContainer, TableHead, TablePagination, TableRow, TableSortLabel, Typography, useTheme,
} from '@mui/material'
import { ArrowForward, InboxOutlined } from '@mui/icons-material'
import { Link } from 'react-router-dom'
import { formatNumber, toLabel } from './reportFormat'
import { useTableSort } from '../../hooks/useTableSort'
import { UI_TOKENS } from '../../theme/index.js'


export function WarrantyRemainingChip({ daysLeft }) {
  const label = daysLeft <= 0 ? 'hôm nay' : `${daysLeft} ngày`
  const color = daysLeft <= 7 ? 'error' : daysLeft <= 30 ? 'warning' : 'default'
  return <Chip size="small" color={color} label={label} />
}

/** Khung 1 khối báo cáo: tiêu đề, nút/bộ lọc bên phải, trạng thái tải và lỗi. */
export function ReportSection({ title, subtitle, action, loading, refreshing = false, error, children, metricBand = false, sx = [] }) {
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'
  const borderColor = isDark ? 'rgba(255, 255, 255, 0.08)' : '#CBD5E1'

  return (
    <Paper
      elevation={0}
      aria-busy={refreshing || undefined}
      sx={[
        {
          bgcolor: isDark ? '#18181B' : '#FFFFFF',
          border: `1px solid ${borderColor}`,
          boxShadow: isDark ? 'none' : UI_TOKENS.shadow.subtle,
          borderRadius: '14px',
          mb: 2,
          overflow: 'hidden',
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Box
        sx={{
          position: 'relative',
          px: 2.5,
          py: 1.75,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          flexWrap: 'wrap',
          borderBottom: `1px solid ${metricBand ? (isDark ? 'rgba(255,255,255,0.10)' : '#E2E8F0') : borderColor}`,
        }}
      >
        <Box>
          <Typography sx={{ fontWeight: 700, fontSize: 15, color: 'text.primary' }}>{title}</Typography>
          {subtitle && <Typography sx={{ color: 'text.secondary', fontSize: 12, mt: 0.25 }}>{subtitle}</Typography>}
        </Box>
        {action}
        {refreshing && (
          <LinearProgress aria-label="Đang cập nhật số liệu" sx={{ position: 'absolute', inset: 'auto 0 0' }} />
        )}
      </Box>
      {error ? (
        <Alert severity="error" sx={{ m: 2 }}>{error}</Alert>
      ) : loading ? (
        <Box sx={{ p: 2, display: 'grid', gap: 1.25 }}>
          <Skeleton variant="rounded" height={28} width="35%" animation="wave" />
          <Skeleton variant="rounded" height={36} animation="wave" />
          <Skeleton variant="rounded" height={36} animation="wave" />
          <Skeleton variant="rounded" height={36} animation="wave" />
        </Box>
      ) : (
        children
      )}
    </Paper>
  )
}

export function FlatMetricGrid({ items, columns }) {
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'
  const dividerColor = isDark ? 'rgba(255,255,255,0.10)' : '#E2E8F0'
  const labelColor = isDark ? '#A1A1AA' : '#475569'
  const valueColor = isDark ? '#FAFAFA' : '#0F172A'
  const breakpoints = Object.entries(columns)

  return (
    <Box
      sx={{
        display: 'grid',
        width: '100%',
        gridTemplateColumns: Object.fromEntries(breakpoints.map(([breakpoint, count]) => [
          breakpoint,
          `repeat(${count}, minmax(0, 1fr))`,
        ])),
        borderBottom: `1px solid ${dividerColor}`,
      }}
    >
      {items.map((item, index) => {
        const borderRight = {}
        const borderBottom = {}
        breakpoints.forEach(([breakpoint, count]) => {
          const lastRowStart = items.length - (items.length % count || count)
          borderRight[breakpoint] = index % count < count - 1 ? `1px solid ${dividerColor}` : 'none'
          borderBottom[breakpoint] = index < lastRowStart ? `1px solid ${dividerColor}` : 'none'
        })

        return (
          <Box
            key={item.label}
            sx={{
              minWidth: 0,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              textAlign: 'center',
              p: '18px 20px',
              gap: '6px',
              borderRight,
              borderBottom,
            }}
          >
            <Typography sx={{ color: labelColor, fontSize: 13, lineHeight: 1.35, whiteSpace: 'nowrap' }}>
              {item.label}
            </Typography>
            <Typography
              sx={{
                fontWeight: 700,
                fontSize: 'clamp(18px, 1.6vw, 24px)',
                lineHeight: 1.2,
                color: item.valueColor || valueColor,
                fontVariantNumeric: 'tabular-nums',
                whiteSpace: 'nowrap',
              }}
            >
              {item.value}
            </Typography>
            {item.hint && <Typography sx={{ color: 'text.secondary', fontSize: 11 }}>{item.hint}</Typography>}
          </Box>
        )
      })}
    </Box>
  )
}

/** Ô số liệu (dùng cho Tổng quan và phần tóm tắt từng báo cáo). */
/** Ô số liệu; có onClick thì bấm được (dẫn tới danh sách chi tiết). */
export function StatTile({ label, value, icon, color = '#0865ce', valueColor = 'text.primary', hint, onClick, selected, to }) {
  const action = to ? { component: Link, to } : onClick ? { onClick } : null
  const content = (
    <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
      {icon && <Box sx={{ color, display: 'flex' }}>{icon}</Box>}
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ color: 'text.secondary', fontSize: 12 }}>{label}</Typography>
        <Typography sx={{ fontWeight: 800, fontSize: 20, color: valueColor }}>{value}</Typography>
        {hint && <Typography sx={{ color: 'text.secondary', fontSize: 11 }}>{hint}</Typography>}
      </Box>
      {to && <ArrowForward fontSize="small" sx={{ ml: 'auto', flexShrink: 0, color }} />}
    </CardContent>
  )
  return (
    <Card
      variant="outlined"
      sx={{
        borderColor: selected ? color : 'divider',
        bgcolor: selected ? 'action.selected' : undefined,
        height: '100%',
        transition: 'border-color 0.15s',
        ...(action ? { '&:hover': { borderColor: color } } : {}),
      }}
    >
      {action
        ? <CardActionArea {...action} aria-pressed={selected} sx={{ height: '100%' }}>{content}</CardActionArea>
        : content}
    </Card>
  )
}

/**
 * Bảng báo cáo đơn giản.
 * columns: [{ key, label, align?, render?(row) }]
 * pagination (tùy chọn): { page (bắt đầu từ 1), size, totalCount, onPageChange(page) }
 * onRowClick (tùy chọn): bấm vào dòng để mở trang chi tiết
 */
export function ReportTable({
  columns,
  rows,
  rowKey,
  emptyText = 'Không có dữ liệu.',
  pagination,
  clientPagination,
  onRowClick,
  compactEmpty = false,
  emptyIcon: EmptyIcon = InboxOutlined,
  hideEmptyPagination = false,
  alignPaginationRight = false,
  comfortableEdges = false,
}) {
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'
  const dividerColor = isDark ? 'rgba(255, 255, 255, 0.08)' : '#D8E0EB'

  const accessors = useMemo(() => {
    const map = {}
    const safeRows = Array.isArray(rows) ? rows : []
    columns.forEach((col) => {
      if (col.sortable === false || col.key === 'action' || col.key === 'actions') return
      const sample = safeRows.find((r) => r?.[col.key] !== null && r?.[col.key] !== undefined)?.[col.key]
      const isDate = typeof sample === 'string' && /^\d{4}-\d{2}-\d{2}/.test(sample)
      const isNum = typeof sample === 'number' || col.align === 'right'
      map[col.key] = {
        get: (row) => (col.sortValue ? col.sortValue(row) : row?.[col.key]),
        type: col.sortType || (isDate ? 'date' : isNum ? 'number' : 'string'),
      }
    })
    return map
  }, [columns, rows])

  const { sortedRows, getSortProps } = useTableSort(rows, accessors, {
    defaultBy: null,
    onSortChange: clientPagination?.onPageChange ? () => clientPagination.onPageChange(1) : undefined,
  })

  const effectivePagination = clientPagination
    ? {
        page: Math.min(clientPagination.page, Math.max(1, Math.ceil(sortedRows.length / clientPagination.size))),
        size: clientPagination.size,
        totalCount: sortedRows.length,
        onPageChange: clientPagination.onPageChange,
      }
    : pagination

  const displayedRows = clientPagination
    ? sortedRows.slice((effectivePagination.page - 1) * effectivePagination.size, effectivePagination.page * effectivePagination.size)
    : sortedRows

  return (
    <>
      <TableContainer>
        <Table size="small" sx={{ borderCollapse: 'collapse' }}>
          <TableHead>
            <TableRow>
              {columns.map((column, columnIndex) => {
                const canSort = Boolean(accessors[column.key])
                return (
                  <TableCell
                    key={column.key}
                    align={column.align}
                    sx={{
                      whiteSpace: 'nowrap',
                      bgcolor: 'transparent',
                      borderBottom: `1px solid ${dividerColor}`,
                      color: isDark ? '#A1A1AA' : '#475569',
                      fontWeight: 600,
                      fontSize: '0.75rem',
                      py: 1.25,
                      px: 2,
                      ...(column.align === 'right' ? { fontVariantNumeric: 'tabular-nums' } : {}),
                      ...(comfortableEdges && columnIndex === 0 ? { pl: 3 } : {}),
                      ...(comfortableEdges && columnIndex === columns.length - 1 ? { pr: 3 } : {}),
                    }}
                  >
                    {canSort ? (
                      <TableSortLabel
                        {...getSortProps(column.key, column.align === 'right' ? 'desc' : 'asc')}
                        sx={{
                          color: isDark ? '#A1A1AA' : '#475569',
                          '&:hover': { color: isDark ? '#A1A1AA' : '#475569' },
                          '&.Mui-active': { color: isDark ? '#A1A1AA' : '#475569' },
                          ...column.sortLabelSx,
                        }}
                      >
                        {column.label}
                      </TableSortLabel>
                    ) : (
                      column.label
                    )}
                  </TableCell>
                )
              })}
            </TableRow>
          </TableHead>
          <TableBody>
            {displayedRows.map((row, index) => (
              <TableRow
                key={rowKey ? rowKey(row) : index}
                hover
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                sx={{
                  ...(onRowClick ? { cursor: 'pointer' } : {}),
                  '&:last-child td': { borderBottom: 'none' },
                }}
              >
                {columns.map((column, columnIndex) => (
                  <TableCell
                    key={column.key}
                    align={column.align}
                    sx={{
                      py: 1.25,
                      px: 2,
                      borderBottom: `1px solid ${dividerColor}`,
                      color: 'text.primary',
                      ...(column.align === 'right' ? { fontVariantNumeric: 'tabular-nums' } : {}),
                      ...(comfortableEdges && columnIndex === 0 ? { pl: 3 } : {}),
                      ...(comfortableEdges && columnIndex === columns.length - 1 ? { pr: 3 } : {}),
                    }}
                  >
                    {column.render ? column.render(row) : row[column.key] ?? '—'}
                  </TableCell>
                ))}
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={columns.length} align="center" sx={{ py: compactEmpty ? 2 : 4, color: 'text.secondary', borderBottom: 'none' }}>
                  {compactEmpty ? (
                    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5 }}>
                      <EmptyIcon sx={{ fontSize: 22, color: 'text.disabled' }} />
                      <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{emptyText}</Typography>
                    </Box>
                  ) : emptyText}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
      {effectivePagination && !(hideEmptyPagination && (effectivePagination.totalCount || 0) === 0) && (
        <TablePagination
          component="div"
          count={effectivePagination.totalCount || 0}
          page={effectivePagination.page - 1}
          onPageChange={(_, nextPage) => effectivePagination.onPageChange(nextPage + 1)}
          rowsPerPage={effectivePagination.size}
          rowsPerPageOptions={[effectivePagination.size]}
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
          sx={alignPaginationRight ? {
            '& .MuiTablePagination-toolbar': { justifyContent: 'flex-end' },
            '& .MuiTablePagination-spacer': { display: 'none' },
          } : undefined}
        />
      )}
    </>
  )
}

/** Danh sách nhóm { key, count | value } kèm thanh tỉ lệ (theo trạng thái, theo lab, theo loại...). */
export function GroupBars({ title, groups = [], valueKey = 'count', format = formatNumber, labelOf = toLabel }) {
  const max = Math.max(1, ...groups.map((group) => Number(group[valueKey] || 0)))
  return (
    <Box sx={{ p: 2 }}>
      <Typography sx={{ fontWeight: 700, fontSize: 13, color: 'text.primary', mb: 1 }}>{title}</Typography>
      {groups.length === 0 && <Typography sx={{ color: 'text.secondary', fontSize: 13 }}>Không có dữ liệu.</Typography>}
      {groups.map((group) => (
        <Box key={group.key} sx={{ mb: 1 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.3 }}>
            <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{labelOf(group.key)}</Typography>
            <Typography sx={{ fontSize: 13, fontWeight: 700 }}>{format(group[valueKey])}</Typography>
          </Box>
          <Box sx={{ height: 6, bgcolor: 'action.hover', borderRadius: 3 }}>
            <Box
              sx={{
                height: '100%',
                width: `${(Number(group[valueKey] || 0) / max) * 100}%`,
                bgcolor: (theme) => (theme.palette.mode === 'dark' ? '#3B82F6' : '#0B4F96'),
                borderRadius: 3,
              }}
            />
          </Box>
        </Box>
      ))}
    </Box>
  )
}

/**
 * Danh sách thanh ngang (giống ReportBar bên mobile): hạng (tùy chọn), nhãn, thanh dài theo value / max,
 * giá trị bên phải và chú thích nhỏ (tùy chọn).
 * items: [{ key, label, value, display?, caption? }]
 */
export function ReportBar({ title, items = [], ranked = false, format = formatNumber, emptyText = 'Không có dữ liệu.' }) {
  const max = Math.max(1, ...items.map((item) => Number(item.value || 0)))
  return (
    <Box sx={{ p: 2 }}>
      {title && <Typography sx={{ fontWeight: 700, fontSize: 13, color: 'text.primary', mb: 1 }}>{title}</Typography>}
      {items.length === 0 && <Typography sx={{ color: 'text.secondary', fontSize: 13 }}>{emptyText}</Typography>}
      {items.map((item, index) => (
        <Box key={item.key} sx={{ display: 'flex', gap: 1.25, alignItems: 'flex-start', mb: 1.25 }}>
          {ranked && (
            <Box
              sx={{
                width: 22,
                height: 22,
                flexShrink: 0,
                borderRadius: '50%',
                bgcolor: index === 0 ? ((theme) => (theme.palette.mode === 'dark' ? '#2563EB' : '#0B4F96')) : 'action.hover',
                color: index === 0 ? '#FFFFFF' : 'text.secondary',
                fontSize: 12,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {index + 1}
            </Box>
          )}
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, mb: 0.3 }}>
              <Typography sx={{ fontSize: 13, color: 'text.secondary' }} noWrap>{item.label}</Typography>
              <Typography sx={{ fontSize: 13, fontWeight: 700, flexShrink: 0 }}>{item.display ?? format(item.value)}</Typography>
            </Box>
            <Box sx={{ height: 6, bgcolor: 'action.hover', borderRadius: 3 }}>
              <Box
                sx={{
                  height: '100%',
                  width: `${(Number(item.value || 0) / max) * 100}%`,
                  bgcolor: (theme) => (theme.palette.mode === 'dark' ? '#3B82F6' : '#0B4F96'),
                  borderRadius: 3,
                }}
              />
            </Box>
            {item.caption && <Typography sx={{ color: 'text.secondary', fontSize: 11, mt: 0.3 }}>{item.caption}</Typography>}
          </Box>
        </Box>
      ))}
    </Box>
  )
}
