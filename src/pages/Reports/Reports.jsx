import { useEffect, useState } from 'react'
import { Box, MenuItem, Paper, Tab, Tabs, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import { useSearchParams } from 'react-router-dom'
import PortalLayout from '../../components/layout/PortalLayout'
import { useAuth } from '../../context/AuthContext'
import { inventoryService } from '../../services/inventoryService'
import { academicService } from '../../services/academicService'
import { isValidYmdDate } from '../../utils/dateFormatting'
import { PERIOD_PRESETS, defaultPeriod, formatDayString } from './reportFormat'
import InventoryReportsTab from './InventoryReportsTab'
import InOutBalanceTab from './InOutBalanceTab'
import PeriodSummaryTab from './PeriodSummaryTab'
import ReceiptLossReportsTab from './ReceiptLossReportsTab'
import StockMovementTab from './StockMovementTab'
import BorrowReportsTab from './BorrowReportsTab'
import IssueReportsTab from './IssueReportsTab'
import AnnualAuditReportTab from './AnnualAuditReportTab'

function readLinkedPeriod(params) {
  const fromDate = params.get('fromDate')?.trim()
  const toDate = params.get('toDate')?.trim()
  if (!isValidYmdDate(fromDate) || !isValidYmdDate(toDate) || fromDate > toDate) return null
  const days = (Date.parse(toDate) - Date.parse(fromDate)) / 86400000 + 1
  return days <= 366 ? { fromDate, toDate, days: null } : null
}

export default function Reports() {
  const { hasRole } = useAuth()
  const isAdminOrManager = hasRole?.('Admin') || hasRole?.('InventoryManager')
  const isLabStaff = hasRole?.('LabStaff')
  const seesInventory = isAdminOrManager || isLabStaff

  const tabs = [
    seesInventory && { value: 'summary', label: 'Tổng kết kỳ' },
    isAdminOrManager && { value: 'annual-audit', label: 'Kiểm kê năm' },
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

  const usesPeriod = tab !== 'inventory' && tab !== 'annual-audit'

  const linkedPeriod = readLinkedPeriod(searchParams)
  const [localPeriod, setLocalPeriod] = useState(defaultPeriod)
  const period = linkedPeriod || localPeriod
  const [semesterId, setSemesterId] = useState('')
  const [semesters, setSemesters] = useState([])
  const [labRooms, setLabRooms] = useState([])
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

  return (
    <PortalLayout headerTitle="Báo cáo" headerSubtitle="Thống kê kho, mượn trả và sự cố theo kỳ">
      <Box sx={{ maxWidth: 1440, mx: 'auto' }}>
        <Paper variant="outlined" sx={{ mb: 2, borderColor: '#d8dced' }}>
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
          <Box sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center', borderTop: '1px solid #eef0f6' }}>
            {usesPeriod && <ToggleButtonGroup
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
            >
              {PERIOD_PRESETS.map((preset) => (
                <ToggleButton key={preset.days} value={preset.days} sx={{ textTransform: 'none', px: 1.5 }}>
                  {preset.label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>}
            {usesPeriod && semesters.length > 0 && (
              <TextField
                select
                size="small"
                label="Học kỳ"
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
                slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
                sx={{ minWidth: 185 }}
              >
                <MenuItem value="">Tùy chọn ngày</MenuItem>
                {semesters.map((s) => (
                  <MenuItem key={s.semesterId} value={s.semesterId}>
                    {s.term} {s.year} ({s.semesterCode})
                  </MenuItem>
                ))}
              </TextField>
            )}
            {usesPeriod && <TextField
              type="date"
              size="small"
              label="Từ ngày"
              value={period.fromDate}
              onChange={(event) => {
                setSemesterId('')
                changePeriod({ ...period, fromDate: event.target.value, days: null })
              }}
              slotProps={{ inputLabel: { shrink: true } }}
            />}
            {usesPeriod && <TextField
              type="date"
              size="small"
              label="Đến ngày"
              value={period.toDate}
              onChange={(event) => {
                setSemesterId('')
                changePeriod({ ...period, toDate: event.target.value, days: null })
              }}
              slotProps={{ inputLabel: { shrink: true } }}
            />}
            {labRooms.length > 1 && (
              <TextField
                select
                size="small"
                label="Phòng Lab"
                value={roomId}
                onChange={(event) => changeRoom(event.target.value)}
                slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
                sx={{ minWidth: 200 }}
              >
                <MenuItem value="">Tất cả phòng Lab</MenuItem>
                {labRooms.map((room) => (
                  <MenuItem key={room.roomId} value={room.roomId}>
                    {room.roomCode} · {room.roomName}
                  </MenuItem>
                ))}
              </TextField>
            )}
            <Typography sx={{ color: '#697386', fontSize: 12, width: '100%' }}>
              {usesPeriod
                ? `${formatDayString(period.fromDate)} – ${formatDayString(period.toDate)}`
                : 'Số liệu lúc này'}
              {labRooms.length === 1 && ` · ${labRooms[0].roomCode} · ${labRooms[0].roomName}`}
            </Typography>
          </Box>
        </Paper>

        {tab === 'summary' && <PeriodSummaryTab filters={filters} canSeeMoney={isAdminOrManager} />}
        {tab === 'inventory' && <InventoryReportsTab filters={filters} canSeeMoney={isAdminOrManager} />}
        {tab === 'annual-audit' && (
          <AnnualAuditReportTab
            filters={filters}
            roomLabel={(() => {
              const r = labRooms.find((item) => item.roomId === roomId)
              return r ? `${r.roomCode} · ${r.roomName}` : ''
            })()}
          />
        )}
        {tab === 'in-out-balance' && <InOutBalanceTab filters={filters} canSeeMoney={isAdminOrManager} />}
        {tab === 'receipts' && <ReceiptLossReportsTab filters={filters} />}
        {tab === 'movements' && <StockMovementTab filters={filters} />}
        {tab === 'borrowing' && <BorrowReportsTab filters={filters} />}
        {tab === 'issues' && <IssueReportsTab filters={filters} />}
      </Box>
    </PortalLayout>
  )
}
