import { useEffect, useState } from 'react'
import VietnameseDateField from '../../components/common/VietnameseDateField'
import { Box, Button, MenuItem, Paper, Tab, Tabs, TextField, ToggleButton, ToggleButtonGroup, Typography, useTheme } from '@mui/material'
import { Download as DownloadIcon } from '@mui/icons-material'
import { useSearchParams } from 'react-router-dom'
import PortalLayout from '../../components/layout/PortalLayout'
import { useAuth } from '../../context/AuthContext'
import { useBreadcrumbMeta } from '../../context/BreadcrumbContext'
import { inventoryService } from '../../services/inventoryService'
import { academicService } from '../../services/academicService'
import { isValidYmdDate } from '../../utils/dateFormatting'
import { PERIOD_PRESETS, defaultPeriod, formatDayString } from './reportFormat'
import { exportActiveReportTab } from './exportReportExcel'
import InventoryReportsTab from './InventoryReportsTab'
import InOutBalanceTab from './InOutBalanceTab'
import PeriodSummaryTab from './PeriodSummaryTab'
import ReceiptLossReportsTab from './ReceiptLossReportsTab'
import StockMovementTab from './StockMovementTab'
import BorrowReportsTab from './BorrowReportsTab'
import IssueReportsTab from './IssueReportsTab'

function readLinkedPeriod(params) {
  const fromDate = params.get('fromDate')?.trim()
  const toDate = params.get('toDate')?.trim()
  if (!isValidYmdDate(fromDate) || !isValidYmdDate(toDate) || fromDate > toDate) return null
  const days = (Date.parse(toDate) - Date.parse(fromDate)) / 86400000 + 1
  return days <= 366 ? { fromDate, toDate, days: null } : null
}

export default function Reports() {
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'
  const { hasRole } = useAuth()
  const isAdminOrManager = hasRole?.('Admin') || hasRole?.('InventoryManager')
  const isLabStaff = hasRole?.('LabStaff')
  const seesInventory = isAdminOrManager || isLabStaff

  const tabs = [
    seesInventory && { value: 'summary', label: 'Tổng kết kỳ' },
    isAdminOrManager && { value: 'inventory', label: 'Tồn kho' },
    isAdminOrManager && { value: 'in-out-balance', label: 'Xuất – Nhập – Tồn' },
    isAdminOrManager && { value: 'receipts', label: 'Nhập kho & hao hụt' },
    { value: 'borrowing', label: 'Mượn trả' },
    seesInventory && { value: 'issues', label: 'Sự cố' },
    isAdminOrManager && { value: 'movements', label: 'Thẻ kho' },
  ].filter(Boolean)

  const [searchParams, setSearchParams] = useSearchParams()
  const requestedTab = searchParams.get('tab')
  const tab = tabs.some((item) => item.value === requestedTab) ? requestedTab : tabs[0].value

  const usesPeriod = tab !== 'inventory'

  const linkedPeriod = readLinkedPeriod(searchParams)
  const [localPeriod, setLocalPeriod] = useState(defaultPeriod)
  const period = linkedPeriod || localPeriod
  const [semesterId, setSemesterId] = useState('')
  const [semesters, setSemesters] = useState([])
  const [labRooms, setLabRooms] = useState([])
  const [receiptGroupBy, setReceiptGroupBy] = useState('month')
  const [exporting, setExporting] = useState(false)
  const isLecturerOnly = hasRole?.('Lecturer') && !isAdminOrManager && !isLabStaff
  const canExportTab = tab !== 'movements'
  const requestedRoom = searchParams.get('roomId')
  const roomId = labRooms.some((room) => room.roomId === requestedRoom) ? requestedRoom : ''
  const changeRoom = (id) => {
    const params = new URLSearchParams(searchParams)
    if (id) params.set('roomId', id)
    else params.delete('roomId')
    setSearchParams(params, { replace: true })
  }
  const changePeriod = (nextPeriod) => {
    setLocalPeriod(nextPeriod)
    if (searchParams.has('fromDate') || searchParams.has('toDate')) {
      const params = new URLSearchParams(searchParams)
      params.delete('fromDate')
      params.delete('toDate')
      setSearchParams(params, { replace: true })
    }
  }

  useEffect(() => {
    academicService
      .getSemesters()
      .then((items) => setSemesters(Array.isArray(items) ? items : items?.items || []))
      .catch(() => setSemesters([]))
  }, [])

  useEffect(() => {
    if (!seesInventory) return undefined
    let active = true
    inventoryService.getLabRooms()
      .then((items) => { if (active) setLabRooms(isAdminOrManager ? items : items.filter((room) => room.isMine)) })
      .catch(() => { if (active) setLabRooms([]) })
    return () => { active = false }
  }, [seesInventory, isAdminOrManager])

  const filters = {
    fromDate: period.fromDate || undefined,
    toDate: period.toDate || undefined,
    roomId: roomId || undefined,
  }

  const periodText = usesPeriod
    ? `${formatDayString(period.fromDate)} – ${formatDayString(period.toDate)}`
    : 'Số liệu lúc này'
  const headerMeta = labRooms.length === 1
    ? `${periodText} · ${labRooms[0].roomCode} · ${labRooms[0].roomName}`
    : periodText
  useBreadcrumbMeta(headerMeta)

  const exportButton = canExportTab ? (
    <Button
      variant="outlined"
      size="small"
      startIcon={<DownloadIcon fontSize="small" />}
      disabled={exporting}
      onClick={async () => {
        setExporting(true)
        try {
          await exportActiveReportTab({ tab, filters, isLecturerOnly, canSeeMoney: isAdminOrManager, receiptGroupBy })
        } finally {
          setExporting(false)
        }
      }}
      sx={{
        textTransform: 'none',
        fontWeight: 700,
        fontSize: 12.5,
        whiteSpace: 'nowrap',
        flexShrink: 0,
        ml: 'auto',
        height: 40,
        px: 1.75,
        borderRadius: 1.5,
        borderColor: 'divider',
        color: 'text.primary',
        '&:hover': { borderColor: 'primary.main', bgcolor: 'action.hover' },
      }}
    >
      {exporting ? 'Đang xuất...' : 'Xuất Excel'}
    </Button>
  ) : null

  return (
    <PortalLayout headerTitle="Báo cáo" headerSubtitle="Thống kê kho, mượn trả và sự cố theo kỳ">
      <Box sx={{ maxWidth: 1440, mx: 'auto' }}>
        <Paper
          elevation={0}
          sx={{
            mb: 2,
            borderRadius: '14px',
            bgcolor: isDark ? '#18181B' : '#FFFFFF',
            border: isDark ? '1px solid rgba(255, 255, 255, 0.08)' : '1px solid #E2E8F0',
            overflow: 'hidden',
          }}
        >
          {tabs.length > 1 && (
            <Tabs
              value={tab}
              onChange={(_, value) => {
                const params = new URLSearchParams({ tab: value })
                if (roomId) params.set('roomId', roomId)
                if (linkedPeriod) {
                  params.set('fromDate', linkedPeriod.fromDate)
                  params.set('toDate', linkedPeriod.toDate)
                }
                setSearchParams(params, { replace: true })
              }}
              variant="scrollable"
              allowScrollButtonsMobile
              aria-label="Nhóm báo cáo"
            >
              {tabs.map((item) => (
                <Tab key={item.value} value={item.value} label={item.label} sx={{ textTransform: 'none', fontWeight: 600 }} />
              ))}
            </Tabs>
          )}
          <Box
            sx={{
              p: 2,
              display: { xs: 'grid', lg: 'flex' },
              gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', lg: 'none' },
              columnGap: 1.5,
              rowGap: 1.5,
              flexWrap: { lg: 'nowrap' },
              alignItems: 'flex-end',
              ...(tabs.length > 1 ? { borderTop: '1px solid', borderColor: 'divider' } : {}),
            }}
          >
            {usesPeriod && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, gridColumn: { xs: '1', lg: 'auto' }, gridRow: { xs: '1', lg: 'auto' }, minWidth: 0 }}>
                <Typography
                  component="label"
                  sx={{ fontSize: 12, fontWeight: 500, color: isDark ? '#A1A1AA' : '#64748B', lineHeight: 1.2 }}
                >
                  Khoảng thời gian
                </Typography>
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={period.days ?? null}
                  onChange={(_, days) => {
                    if (days) {
                      setSemesterId('')
                      changePeriod(defaultPeriod(days))
                    }
                  }}
                  aria-label="Kỳ báo cáo"
                  sx={{
                    height: 40,
                    p: 0.5,
                    borderRadius: '9px',
                    bgcolor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#F1F5F9',
                    border: isDark ? '1px solid rgba(255, 255, 255, 0.08)' : '1px solid #E2E8F0',
                    gap: 0.5,
                    '& .MuiToggleButtonGroup-grouped': {
                      border: 'none',
                      borderRadius: '6px !important',
                      margin: 0,
                    },
                    '& .MuiToggleButton-root': {
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                    },
                  }}
                >
                  {PERIOD_PRESETS.map((preset) => (
                    <ToggleButton
                      key={preset.days}
                      value={preset.days}
                      sx={{
                        textTransform: 'none',
                        px: 1.5,
                        py: 0.5,
                        fontSize: 13,
                        fontWeight: 500,
                        lineHeight: 1,
                        color: isDark ? '#A1A1AA' : '#64748B',
                        bgcolor: 'transparent',
                        '&:hover': {
                          bgcolor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(15, 23, 42, 0.04)',
                          color: isDark ? '#FAFAFA' : '#0F172A',
                        },
                        '&.Mui-selected': {
                          fontWeight: 600,
                          bgcolor: isDark ? '#FFFFFF' : '#0B4F96',
                          color: isDark ? '#09090B' : '#FFFFFF',
                          '&:hover': {
                            bgcolor: isDark ? '#E4E4E7' : '#083A70',
                          },
                        },
                      }}
                    >
                      {preset.label}
                    </ToggleButton>
                  ))}
                </ToggleButtonGroup>
              </Box>
            )}
            {usesPeriod && semesters.length > 0 && (
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 0.75,
                  minWidth: 180,
                  gridColumn: { xs: '1', lg: 'auto' },
                  gridRow: { xs: '2', lg: 'auto' },
                  '@media (max-width: 480px)': { gridColumn: '1 / -1', gridRow: '2' },
                }}
              >
                <Typography
                  component="label"
                  htmlFor="reports-semester-select"
                  sx={{ fontSize: 12, fontWeight: 500, color: isDark ? '#A1A1AA' : '#64748B', lineHeight: 1.2 }}
                >
                  Học kỳ
                </Typography>
                <TextField
                  id="reports-semester-select"
                  select
                  size="small"
                  value={linkedPeriod ? '' : semesterId}
                  onChange={(event) => {
                    const id = event.target.value
                    setSemesterId(id)
                    const sem = semesters.find((s) => s.semesterId === id)
                    if (sem) {
                      changePeriod({ fromDate: sem.startDate, toDate: sem.endDate, days: null })
                    } else {
                      changePeriod(defaultPeriod())
                    }
                  }}
                  slotProps={{ select: { displayEmpty: true } }}
                  sx={{ minWidth: 180, '& .MuiInputBase-root': { height: 40 } }}
                >
                  <MenuItem value="">Tùy chọn kỳ</MenuItem>
                  {semesters.map((s) => (
                    <MenuItem key={s.semesterId} value={s.semesterId}>
                      {s.term} {s.year} ({s.semesterCode})
                    </MenuItem>
                  ))}
                </TextField>
              </Box>
            )}
            {usesPeriod && (
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'flex-end',
                  gap: 1.5,
                  flexWrap: 'nowrap',
                  gridColumn: { xs: '2', lg: 'auto' },
                  gridRow: { xs: '2', lg: 'auto' },
                  justifySelf: { xs: 'end', lg: 'auto' },
                  '@media (max-width: 480px)': {
                    gridColumn: '1 / -1',
                    gridRow: semesters.length > 0 ? '3' : '2',
                    justifySelf: 'start',
                  },
                }}
              >
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, minWidth: 140, flexShrink: 0 }}>
                  <Typography
                    component="label"
                    htmlFor="reports-from-date"
                    sx={{ fontSize: 12, fontWeight: 500, color: isDark ? '#A1A1AA' : '#64748B', lineHeight: 1.2 }}
                  >
                    Từ ngày
                  </Typography>
                  <VietnameseDateField
                    id="reports-from-date"
                    size="small"
                    value={period.fromDate}
                    onChange={(event) => {
                      setSemesterId('')
                      changePeriod({ ...period, fromDate: event.target.value, days: null })
                    }}
                    sx={{ width: 140, minWidth: 140, '& .MuiInputBase-root': { height: 40 } }}
                  />
                </Box>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, minWidth: 140, flexShrink: 0 }}>
                  <Typography
                    component="label"
                    htmlFor="reports-to-date"
                    sx={{ fontSize: 12, fontWeight: 500, color: isDark ? '#A1A1AA' : '#64748B', lineHeight: 1.2 }}
                  >
                    Đến ngày
                  </Typography>
                  <VietnameseDateField
                    id="reports-to-date"
                    size="small"
                    value={period.toDate}
                    onChange={(event) => {
                      setSemesterId('')
                      changePeriod({ ...period, toDate: event.target.value, days: null })
                    }}
                    sx={{ width: 140, minWidth: 140, '& .MuiInputBase-root': { height: 40 } }}
                  />
                </Box>
              </Box>
            )}
            {labRooms.length > 1 && (
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 0.75,
                  minWidth: 200,
                  gridColumn: { xs: usesPeriod && semesters.length > 0 ? '1 / -1' : '1', lg: 'auto' },
                  gridRow: { xs: usesPeriod ? (semesters.length > 0 ? '3' : '2') : '1', lg: 'auto' },
                  '@media (max-width: 480px)': { gridRow: usesPeriod ? (semesters.length > 0 ? '4' : '3') : '1' },
                }}
              >
                <Typography
                  component="label"
                  htmlFor="reports-room-select"
                  sx={{ fontSize: 12, fontWeight: 500, color: isDark ? '#A1A1AA' : '#64748B', lineHeight: 1.2 }}
                >
                  Phòng Lab
                </Typography>
                <TextField
                  id="reports-room-select"
                  select
                  size="small"
                  value={roomId}
                  onChange={(event) => changeRoom(event.target.value)}
                  slotProps={{ select: { displayEmpty: true } }}
                  sx={{ minWidth: 200 }}
                >
                  <MenuItem value="">Tất cả phòng Lab</MenuItem>
                  {labRooms.map((room) => (
                    <MenuItem key={room.roomId} value={room.roomId}>
                      {room.roomCode} · {room.roomName}
                    </MenuItem>
                  ))}
                </TextField>
              </Box>
            )}
            {exportButton && (
              <Box
                sx={{
                  ml: { lg: 'auto' },
                  pl: { lg: 2 },
                  borderLeft: { lg: `1px solid ${isDark ? 'rgba(255, 255, 255, 0.12)' : '#E2E8F0'}` },
                  height: 40,
                  display: 'flex',
                  alignItems: 'center',
                  gridColumn: { xs: '2', lg: 'auto' },
                  gridRow: { xs: '1', lg: 'auto' },
                  justifySelf: 'end',
                  '@media (max-width: 480px)': { pl: 0 },
                }}
              >
                {exportButton}
              </Box>
            )}
          </Box>
        </Paper>

        {tab === 'summary' && <PeriodSummaryTab filters={filters} canSeeMoney={isAdminOrManager} />}
        {tab === 'inventory' && <InventoryReportsTab filters={filters} canSeeMoney={isAdminOrManager} />}
        {tab === 'in-out-balance' && <InOutBalanceTab filters={filters} canSeeMoney={isAdminOrManager} />}
        {tab === 'receipts' && <ReceiptLossReportsTab filters={filters} groupBy={receiptGroupBy} onGroupByChange={setReceiptGroupBy} />}
        {tab === 'movements' && <StockMovementTab filters={filters} />}
        {tab === 'borrowing' && <BorrowReportsTab filters={filters} />}
        {tab === 'issues' && <IssueReportsTab filters={filters} />}
      </Box>
    </PortalLayout>
  )
}
