import { useEffect, useState } from 'react'
import VietnameseDateField from '../../components/common/VietnameseDateField'
import { Alert, Box, Button, Menu, MenuItem, Paper, Tab, Tabs, TextField, ToggleButton, ToggleButtonGroup, Typography, useTheme } from '@mui/material'
import { Download as DownloadIcon, ExpandMore as ExpandMoreIcon } from '@mui/icons-material'
import { useSearchParams } from 'react-router-dom'
import PortalLayout from '../../components/layout/PortalLayout'
import { useAuth } from '../../context/AuthContext'
import { useBreadcrumbMeta } from '../../context/BreadcrumbContext'
import { inventoryService } from '../../services/inventoryService'
import { academicService } from '../../services/academicService'
import { isValidYmdDate } from '../../utils/dateFormatting'
import { PERIOD_PRESETS, defaultPeriod, formatDayString } from './reportFormat'
import { readStockStatus } from './reportData'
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
  const isLabStaffOnly = isLabStaff && !isAdminOrManager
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
  const [view, setView] = useState({ tab, options: {} })
  if (view.tab !== tab) setView({ tab, options: {} })
  const viewOptions = view.tab === tab ? view.options : {}
  const inventoryView = { ...viewOptions, status: readStockStatus(viewOptions.status ?? searchParams.get('status')) }
  const changeViewOptions = (patch) => setView((current) => ({ tab, options: { ...current.options, ...patch } }))

  const usesPeriod = tab !== 'inventory'

  const linkedPeriod = readLinkedPeriod(searchParams)
  const [localPeriod, setLocalPeriod] = useState(defaultPeriod)
  const period = linkedPeriod || localPeriod
  const [semesterId, setSemesterId] = useState('')
  const [semesters, setSemesters] = useState([])
  const [labRooms, setLabRooms] = useState([])
  const [receiptGroupBy, setReceiptGroupBy] = useState('month')
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState(null)
  const [roomMenuAnchor, setRoomMenuAnchor] = useState(null)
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
  useBreadcrumbMeta(tab === 'inventory' ? null : headerMeta)

  const selectedRoom = labRooms.find((room) => room.roomId === roomId)
  const roomScopeSwitcher = tab === 'inventory' ? (
    <>
      <Box
        component="button"
        type="button"
        aria-label="Chọn phòng Lab"
        aria-haspopup="menu"
        aria-expanded={Boolean(roomMenuAnchor)}
        onClick={(event) => setRoomMenuAnchor(event.currentTarget)}
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 0.5,
          minWidth: 0,
          maxWidth: { xs: 180, sm: 320, md: 360 },
          p: '4px 8px',
          border: 'none',
          borderRadius: '7px',
          bgcolor: 'transparent',
          boxShadow: 'none',
          color: isDark ? '#FAFAFA' : '#0F172A',
          cursor: 'pointer',
          font: 'inherit',
          fontSize: { xs: 14, sm: 16 },
          fontWeight: 600,
          lineHeight: 1.4,
          '&:hover, &[aria-expanded="true"]': {
            bgcolor: isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9',
          },
          '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' },
        }}
      >
        <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {selectedRoom ? `${selectedRoom.roomCode} · ${selectedRoom.roomName}` : 'Tất cả phòng Lab'}
        </Box>
        <ExpandMoreIcon
          sx={{
            flexShrink: 0,
            fontSize: 18,
            transform: roomMenuAnchor ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 150ms ease',
          }}
        />
      </Box>
      <Menu
        anchorEl={roomMenuAnchor}
        open={Boolean(roomMenuAnchor)}
        onClose={() => setRoomMenuAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{
          paper: {
            sx: {
              mt: 0.5,
              minWidth: 220,
              maxWidth: 360,
              borderRadius: '8px',
              bgcolor: isDark ? '#18181B' : '#FFFFFF',
              color: isDark ? '#FAFAFA' : '#0F172A',
              border: '1px solid',
              borderColor: isDark ? 'rgba(255,255,255,0.1)' : '#E2E8F0',
            },
          },
        }}
      >
        <MenuItem
          selected={!roomId}
          onClick={() => {
            changeRoom('')
            setRoomMenuAnchor(null)
          }}
        >
          Tất cả phòng Lab
        </MenuItem>
        {labRooms.map((room) => (
          <MenuItem
            key={room.roomId}
            selected={roomId === room.roomId}
            onClick={() => {
              changeRoom(room.roomId)
              setRoomMenuAnchor(null)
            }}
          >
            {room.roomCode} · {room.roomName}
          </MenuItem>
        ))}
      </Menu>
    </>
  ) : null

  const exportButton = canExportTab ? (
    <Button
      variant="text"
      size="small"
      startIcon={<DownloadIcon fontSize="small" />}
      disabled={exporting}
      onClick={async () => {
        setExportError(null)
        setExporting(true)
        try {
          await exportActiveReportTab({
            tab, filters, isLecturerOnly, isLabStaffOnly, canSeeMoney: isAdminOrManager, receiptGroupBy, labRooms,
            viewOptions: tab === 'inventory' ? inventoryView : viewOptions,
          })
        } catch (error) {
          setExportError({ tab, message: error.message || 'Đã xảy ra lỗi.' })
        } finally {
          setExporting(false)
        }
      }}
      sx={{
        textTransform: 'none',
        fontWeight: 600,
        fontSize: 13,
        whiteSpace: 'nowrap',
        flexShrink: 0,
        ml: 'auto',
        height: 32,
        px: 1.25,
        py: 0,
        borderRadius: '6px',
        border: 'none',
        boxShadow: 'none',
        bgcolor: 'transparent',
        color: isDark ? '#60A5FA' : '#0B4F96',
        transition: 'background-color 160ms ease',
        '& .MuiButton-startIcon': { ml: 0, mr: '6px' },
        '&:hover': {
          border: 'none',
          bgcolor: isDark ? 'rgba(255,255,255,0.08)' : '#EFF6FF',
          boxShadow: 'none',
        },
        '&:focus-visible': {
          border: 'none',
          bgcolor: isDark ? 'rgba(255,255,255,0.08)' : '#EFF6FF',
          boxShadow: 'none',
        },
      }}
    >
      {exporting ? 'Đang xuất...' : 'Xuất Excel'}
    </Button>
  ) : null

  return (
    <PortalLayout
      headerTitle="Báo cáo"
      headerSubtitle="Thống kê kho, mượn trả và sự cố theo kỳ"
      headerActions={roomScopeSwitcher}
    >
      <>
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
          {(tabs.length > 1 || exportButton) && (
            <Box sx={{ px: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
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
                  sx={{ flex: 1, minWidth: 0 }}
                >
                  {tabs.map((item) => (
                    <Tab key={item.value} value={item.value} label={item.label} sx={{ textTransform: 'none', fontWeight: 600 }} />
                  ))}
                </Tabs>
              )}
              {exportButton}
            </Box>
          )}
          {usesPeriod && (
            <Box
              sx={{
                p: 2,
                display: 'flex',
                flexWrap: { xs: 'wrap', lg: 'nowrap' },
                justifyContent: { xs: 'flex-start', lg: 'space-between' },
                gap: '12px',
                alignItems: 'flex-end',
                width: '100%',
                ...(tabs.length > 1 ? { borderTop: '1px solid', borderColor: 'divider' } : {}),
              }}
            >
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, minWidth: 'max-content', flexShrink: 0 }}>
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
                    flexShrink: 0,
                    whiteSpace: 'nowrap',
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
            {semesters.length > 0 && (
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 0.75,
                  minWidth: 150,
                  flexShrink: 0,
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
                  sx={{ minWidth: 150, '& .MuiInputBase-root': { height: 40 } }}
                >
                  <MenuItem value="">{isLabStaffOnly || isLecturerOnly ? 'Theo khoảng ngày' : 'Tất cả kỳ'}</MenuItem>
                  {semesters.map((s) => (
                    <MenuItem key={s.semesterId} value={s.semesterId}>
                      {s.term} {s.year} ({s.semesterCode})
                    </MenuItem>
                  ))}
                </TextField>
              </Box>
            )}
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'flex-end',
                  gap: '12px',
                  flexWrap: 'nowrap',
                  flexShrink: 0,
                }}
              >
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, minWidth: 145, flexShrink: 0 }}>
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
                    sx={{ width: 145, minWidth: 145, '& .MuiInputBase-root': { height: 40 } }}
                  />
                </Box>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, minWidth: 145, flexShrink: 0 }}>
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
                    sx={{ width: 145, minWidth: 145, '& .MuiInputBase-root': { height: 40 } }}
                  />
                </Box>
              </Box>
            {labRooms.length > 1 && (
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 0.75,
                  minWidth: 170,
                  flexShrink: 0,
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
                  sx={{ minWidth: 170 }}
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
          </Box>
          )}
        </Paper>

        {exportError?.tab === tab && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setExportError(null)}>
            Không thể xuất Excel. {exportError.message}
          </Alert>
        )}
        {tab === 'summary' && <PeriodSummaryTab filters={filters} canSeeMoney={isAdminOrManager} />}
        {tab === 'inventory' && <InventoryReportsTab filters={filters} canSeeMoney={isAdminOrManager} viewOptions={inventoryView} onViewOptionsChange={changeViewOptions} />}
        {tab === 'in-out-balance' && <InOutBalanceTab filters={filters} canSeeMoney={isAdminOrManager} labRooms={labRooms} viewOptions={viewOptions} onViewOptionsChange={changeViewOptions} />}
        {tab === 'receipts' && <ReceiptLossReportsTab filters={filters} groupBy={receiptGroupBy} onGroupByChange={setReceiptGroupBy} />}
        {tab === 'movements' && <StockMovementTab filters={filters} />}
        {tab === 'borrowing' && <BorrowReportsTab filters={filters} isLabStaffOnly={isLabStaffOnly} isLecturerOnly={isLecturerOnly} viewOptions={viewOptions} onViewOptionsChange={changeViewOptions} />}
        {tab === 'issues' && <IssueReportsTab filters={filters} isLabStaffOnly={isLabStaffOnly} />}
      </>
    </PortalLayout>
  )
}
