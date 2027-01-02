import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowBack as BackIcon,
  DeleteOutlined as DeleteIcon,
  Done as DoneIcon,
  Download as DownloadIcon,
  Search as SearchIcon,
} from '@mui/icons-material'
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  InputAdornment,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import PortalLayout from '../../components/layout/PortalLayout'
import { inventoryService } from '../../services/inventoryService'
import { stockDisposalService } from '../../services/stockDisposalService'
import { downloadExcelFile } from '../../services/reportService'
import { exportAuditDiscrepancyDocumentPdf } from '../../utils/officialDocumentPdf'
import { extractErrorMessage } from '../../services/api'
import { TRANSACTION_TYPES, auditStatusOf, formatDateTime, rowsOf } from './inventoryLabels'
import { normalizeSearchText } from './componentHelpers'
import { clearLeaveGuard, setLeaveGuard } from '../../utils/leaveGuard'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import { AuditExtrasEditor, AuditExtrasReview } from './AuditExtras'

const headCellSx = { fontWeight: 700, color: '#334155' }

function SectionCard({ title, subtitle, children }) {
  return (
    <Card variant="outlined" sx={{ borderColor: '#d8dced', boxShadow: 'none', mb: 2 }}>
      <Box sx={{ px: 2, py: 1.5, borderBottom: '1px solid #eef0f6' }}>
        <Typography sx={{ fontWeight: 800, color: '#182238' }}>{title}</Typography>
        {subtitle && <Typography sx={{ color: '#697386', fontSize: 12 }}>{subtitle}</Typography>}
      </Box>
      {children}
    </Card>
  )
}

function diffColor(difference) {
  if (difference === null || difference === 0) return '#64748b'
  if (difference < 0) return '#c62828'
  return '#2e7d32'
}

function formatDiff(difference) {
  if (difference === null) return '—'
  if (difference > 0) return `+${difference}`
  return String(difference)
}

/**
 * Phiên kiểm kê 1 tủ.
 * Nhân viên lab tự đếm: vật tư nhập số thực tế; thiết bị chọn những cái có trong tủ (cái không chọn là thiếu).
 * Quản lý kho duyệt thì tồn kho mới đổi (vật tư theo số đếm, thiết bị thiếu sang Thất lạc).
 */
export default function InventoryAuditDetail() {
  const { auditId } = useParams()
  const navigate = useNavigate()
  const { user, hasRole, hasPermission } = useAuth()
  const [audit, setAudit] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pdfBusy, setPdfBusy] = useState(false)
  const [counts, setCounts] = useState({})
  const [missingPicks, setMissingPicks] = useState({})
  const [scannedIds, setScannedIds] = useState({})
  const [searchInput, setSearchInput] = useState('')
  const [checkedOrder, setCheckedOrder] = useState([])
  const [searchKey, setSearchKey] = useState(0)
  const [scanMessage, setScanMessage] = useState('')
  const [openPickers, setOpenPickers] = useState({})
  const [submittedPage, setSubmittedPage] = useState(0)
  const [submittedRowsPerPage, setSubmittedRowsPerPage] = useState(10)
  const searchRef = useRef(null)
  const rowInputs = useRef({})
  const [note, setNote] = useState('')
  const [draftSavedAt, setDraftSavedAt] = useState(null)
  const [dirty, setDirty] = useState(false)
  const [savingDraft, setSavingDraft] = useState(false)
  const [leaveTarget, setLeaveTarget] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [saving, setSaving] = useState(false)
  const [review, setReview] = useState(null)
  const [reviewText, setReviewText] = useState('')
  const [extras, setExtras] = useState([])
  const [allComponents, setAllComponents] = useState([])
  const [unknownCode, setUnknownCode] = useState('')
  const [pendingDisposalItemIds, setPendingDisposalItemIds] = useState(null)
  const location = useLocation()
  // Phiếu nhập đã lập cho thiết bị thừa không nhãn (nhớ trong phiên trình duyệt), để dòng đó hiện "Đã lập phiếu"
  const [extraReceipts] = useState(() => {
    let saved
    try {
      saved = JSON.parse(window.sessionStorage.getItem(`audit-extra-receipts:${auditId}`) || '{}')
    } catch {
      saved = {}
    }
    const done = location.state?.receiptDone
    if (done?.extraId) {
      saved = { ...saved, [done.extraId]: { receiptId: done.receiptId, receiptCode: done.receiptCode } }
      try {
        window.sessionStorage.setItem(`audit-extra-receipts:${auditId}`, JSON.stringify(saved))
      } catch {
        // Không lưu được (chế độ riêng tư): chỉ mất nhãn "Đã lập phiếu" khi tải lại trang
      }
    }
    return saved
  })
  const [receiptNotice] = useState(() => {
    const done = location.state?.receiptDone
    if (!done) return ''
    return `Đã nhập kho phiếu ${done.receiptCode || ''}.`
  })

  const applyAudit = useCallback(async (data) => {
    setAudit(data)
    const draft = data?.draft
    const draftCounts = {}
    const draftOrder = []
    const draftMissing = {}
    if (draft) {
      const kindOf = new Map()
      ;(data.consumables || []).forEach((line) => kindOf.set(line.componentId, 'c'))
      ;(data.items || []).forEach((item) => kindOf.set(item.componentId, 'd'))
      ;(draft.lines || []).forEach((line) => {
        const kind = kindOf.get(line.componentId)
        if (!kind) return
        draftCounts[line.componentId] = line.countedQuantity === null || line.countedQuantity === undefined ? '' : String(line.countedQuantity)
        draftOrder.push(`${kind}:${line.componentId}`)
      })
      ;(draft.missingItemIds || []).forEach((itemId) => {
        draftMissing[itemId] = true
      })
    }
    let returnedCode = ''
    try {
      if (window.sessionStorage.getItem('smartlab:returnedExtraDone') === '1') {
        returnedCode = (window.sessionStorage.getItem('smartlab:returnedExtraCode') || '').trim().toUpperCase()
      }
      window.sessionStorage.removeItem('smartlab:returnedExtraDone')
      window.sessionStorage.removeItem('smartlab:returnedExtraCode')
    } catch {
      // ignore
    }

    const filteredDraftExtras = (draft?.extras || []).filter(
      (extra) => !returnedCode || (extra.itemCode || '').trim().toUpperCase() !== returnedCode,
    )
    const extraRemoved = filteredDraftExtras.length !== (draft?.extras || []).length
    const returnedUnit = returnedCode
      ? (data.items || []).find((it) => (it.itemCode || '').trim().toUpperCase() === returnedCode)
      : null

    let resetLine = false
    if (returnedUnit) {
      if (draftCounts[returnedUnit.componentId] !== undefined) {
        delete draftCounts[returnedUnit.componentId]
        resetLine = true
      }
      const orderKey = `d:${returnedUnit.componentId}`
      const orderIdx = draftOrder.indexOf(orderKey)
      if (orderIdx !== -1) {
        draftOrder.splice(orderIdx, 1)
        resetLine = true
      }
      ;(data.items || [])
        .filter((it) => it.componentId === returnedUnit.componentId)
        .forEach((it) => {
          if (draftMissing[it.itemId]) {
            delete draftMissing[it.itemId]
            resetLine = true
          }
        })
    }

    setCounts(draftCounts)
    setMissingPicks(draftMissing)
    setExtras(filteredDraftExtras.map((extra, index) => ({ ...extra, key: `d-${index}` })))
    setUnknownCode('')
    setScannedIds({})
    setCheckedOrder(draftOrder)
    setDraftSavedAt(draft?.savedAt || null)
    setDirty(extraRemoved || resetLine)
    setNote(data.note || '')
    if (returnedCode) {
      setNotice(
        returnedUnit
          ? `Đã hoàn tất phiếu trả ${returnedCode}. Vui lòng đếm lại "${returnedUnit.componentName}" thêm 1 lần nữa để khớp số lượng mới.`
          : `Đã hoàn tất phiếu trả ${returnedCode} và bỏ khỏi danh sách thừa.`,
      )
    }
  }, [])

  useEffect(() => {
    try {
      window.sessionStorage.removeItem('smartlab:returnToAudit')
    } catch {
      // ignore
    }
    let active = true
    inventoryService
      .getInventoryAudit(auditId)
      .then((data) => {
        if (active) applyAudit(data)
      })
      .catch((loadError) => {
        if (active) setError(extractErrorMessage(loadError, 'Không thể tải phiên kiểm kê.'))
      })
    return () => {
      active = false
    }
  }, [auditId, applyAudit])

  const currentStatus = useRef(null)
  useEffect(() => {
    currentStatus.current = audit?.status || null
  }, [audit?.status])

  const reloadWhenStatusChanges = useCallback(() => {
    inventoryService
      .getInventoryAudit(auditId)
      .then((data) => {
        if (data?.status !== currentStatus.current) applyAudit(data)
      })
      .catch(() => {})
  }, [auditId, applyAudit])
  useEntityChanged(reloadWhenStatusChanges)

  const canCount = Boolean(hasRole?.('LabStaff'))

  // Danh sách linh kiện để ghi thiết bị thừa không có nhãn: chỉ linh kiện thuộc danh sách của lab đang kiểm
  const auditRoomId = audit?.roomId
  useEffect(() => {
    if (!canCount || !auditRoomId) return undefined
    let active = true
    inventoryService
      .getComponents({ page: 1, size: 1000, roomId: auditRoomId })
      .then((list) => {
        if (active) setAllComponents(rowsOf(list))
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [canCount, auditRoomId])
  const inProgress = audit?.status === 'InProgress' && canCount
  const countingByStaff = audit?.status === 'InProgress' && !canCount
  const submitted = audit?.status === 'Submitted'
  const canReview = hasPermission?.('INVENTORY_AUDIT_APPROVE')
  const canRestore = hasPermission?.('COMPONENT_MANAGE')
  const isOwnCount = Boolean(audit?.auditorId && user?.userId && audit.auditorId === user.userId && !hasRole?.('Admin'))
  const consumables = useMemo(() => audit?.consumables || [], [audit])
  const items = useMemo(() => audit?.items || [], [audit])
  const retireDiffs = useMemo(
    () => (audit?.differences || []).filter((d) => d.type === 'Retire' && d.itemId),
    [audit],
  )
  const status = auditStatusOf(audit?.status)

  useEffect(() => {
    if (audit?.status !== 'Completed' || !canReview || retireDiffs.length === 0) {
      setPendingDisposalItemIds(null)
      return undefined
    }
    let active = true
    stockDisposalService.getPendingItems()
      .then((pendingList) => {
        if (!active) return
        setPendingDisposalItemIds(new Set((pendingList || []).map((it) => it.itemId).filter(Boolean)))
      })
      .catch(() => {
        if (active) setPendingDisposalItemIds(null)
      })
    return () => {
      active = false
    }
  }, [audit?.status, audit?.auditId, canReview, retireDiffs.length])

  const searchOptions = useMemo(() => {
    const consumableOptions = consumables.map((line) => ({
      key: `c:${line.componentId}`,
      kind: 'consumable',
      componentId: line.componentId,
      name: line.componentName,
      cabinetCode: line.cabinetCode || '',
      system: Number(line.systemQuantity),
      units: [],
      searchText: normalizeSearchText(`${line.componentName} ${line.componentCode || ''}`),
    }))
    const groups = new Map()
    items.forEach((item) => {
      if (!groups.has(item.componentId)) {
        groups.set(item.componentId, {
          key: `d:${item.componentId}`,
          kind: 'device',
          componentId: item.componentId,
          name: item.componentName,
          units: [],
          searchText: normalizeSearchText(item.componentName),
        })
      }
      const group = groups.get(item.componentId)
      group.units.push(item)
      group.searchText += ` ${normalizeSearchText(`${item.itemCode || ''} ${item.serialNumber || ''}`)}`
    })
    const deviceOptions = [...groups.values()].map((group) => ({
      ...group,
      system: group.units.length,
      cabinetCode: [...new Set(group.units.map((u) => u.cabinetCode).filter(Boolean))].join(', '),
    }))
    return [...consumableOptions, ...deviceOptions]
  }, [consumables, items])

  const unitByCode = useMemo(() => {
    const map = new Map()
    items.forEach((item) => {
      if (item.itemCode) map.set(normalizeSearchText(item.itemCode), item)
    })
    return map
  }, [items])

  const countedOf = (option) => {
    const value = counts[option.componentId]
    if (value === undefined || value === '') return null
    return Number(value)
  }

  const differenceOf = (option) => {
    const counted = countedOf(option)
    if (counted === null) return null
    return counted - option.system
  }

  const missingNeeded = (option) => {
    const counted = countedOf(option)
    if (option.kind !== 'device' || counted === null) return 0
    return option.system - counted
  }

  const missingPicked = (option) => option.units.filter((unit) => missingPicks[unit.itemId]).length

  const isChecked = (option) => countedOf(option) !== null
  const needsPicking = (option) => isChecked(option) && missingPicked(option) !== missingNeeded(option)

  const optionsByKey = new Map(searchOptions.map((option) => [option.key, option]))
  const addedOptions = checkedOrder.map((key) => optionsByKey.get(key)).filter(Boolean)
  const uncheckedOptions = searchOptions.filter((option) => !isChecked(option))
  const diffOptions = addedOptions.filter((option) => isChecked(option) && differenceOf(option) !== 0)
  const pickingOptions = addedOptions.filter(needsPicking)
  const surplusOptions = addedOptions.filter((option) => option.kind === 'device' && isChecked(option) && differenceOf(option) > 0)
  const checkedCount = searchOptions.length - uncheckedOptions.length
  const totalCount = searchOptions.length

  const uncountedConsumables = uncheckedOptions.filter((option) => option.kind === 'consumable')
  const missingIds = []
  searchOptions.forEach((option) => {
    if (option.kind !== 'device') return
    option.units.forEach((unit) => {
      if (!isChecked(option) || missingPicks[unit.itemId]) missingIds.push(unit.itemId)
    })
  })

  const markChecked = (key) => {
    setCheckedOrder((current) => [key, ...current.filter((existing) => existing !== key)])
  }

  const setUnitFlags = (setter, units, flagOf) => {
    setter((current) => {
      const next = { ...current }
      units.forEach((unit) => {
        if (flagOf(unit)) next[unit.itemId] = true
        else delete next[unit.itemId]
      })
      return next
    })
  }

  const unmark = (option) => {
    setDirty(true)
    setCounts((current) => {
      const next = { ...current }
      delete next[option.componentId]
      return next
    })
    setUnitFlags(setMissingPicks, option.units, () => false)
    setUnitFlags(setScannedIds, option.units, () => false)
    setCheckedOrder((current) => current.filter((key) => key !== option.key))
  }

  const focusSearch = () => {
    setSearchKey((key) => key + 1)
    setSearchInput('')
    window.setTimeout(() => searchRef.current?.focus(), 0)
  }

  const focusRow = (key) => {
    window.setTimeout(() => rowInputs.current[key]?.focus(), 0)
  }

  const pickOption = (option) => {
    if (!option) return
    if (counts[option.componentId] === undefined) {
      setDirty(true)
      setCounts((current) => ({ ...current, [option.componentId]: '' }))
    }
    markChecked(option.key)
    setSearchKey((key) => key + 1)
    setSearchInput('')
    setScanMessage('')
    focusRow(option.key)
  }

  const changeCount = (option, value) => {
    if (value !== '' && !/^\d+$/.test(value)) return
    if (value !== '' && Number(value) > 1000000) return
    setDirty(true)
    setCounts((current) => ({ ...current, [option.componentId]: value }))
    if (option.kind === 'device') {
      // Đủ số tồn: không cần chọn. Thiếu: bắt đầu chưa chọn cái nào, người kiểm chọn đúng số cái có trong tủ
      setUnitFlags(setScannedIds, option.units, () => false)
      const short = value !== '' && Number(value) < option.system
      setUnitFlags(setMissingPicks, option.units, () => short)
    }
    if (!checkedOrder.includes(option.key)) markChecked(option.key)
  }

  const recordDeviceSurplus = (option) => {
    const surplus = differenceOf(option)
    if (surplus <= 0) return
    changeCount(option, String(option.system))
    const newExtras = Array.from({ length: surplus }, (_, idx) => ({
      key: `x-${Date.now()}-${idx}`,
      itemCode: null,
      componentId: option.componentId,
      note: 'Đếm dư khi kiểm kê',
    }))
    changeExtras([...extras, ...newExtras])
  }

  const scanUnit = (unit) => {
    const option = optionsByKey.get(`d:${unit.componentId}`)
    if (!option) return
    if (scannedIds[unit.itemId]) {
      setScanMessage(`Mã này đã quét rồi (${option.name}).`)
      focusSearch()
      return
    }
    const nextScanned = { ...scannedIds, [unit.itemId]: true }
    setScannedIds(nextScanned)
    const started = isChecked(option)
    const nextMissing = { ...missingPicks }
    option.units.forEach((groupUnit) => {
      if (!started) nextMissing[groupUnit.itemId] = true
    })
    delete nextMissing[unit.itemId]
    const foundCount = option.units.filter((groupUnit) => !nextMissing[groupUnit.itemId]).length
    setMissingPicks(nextMissing)
    setDirty(true)
    setCounts((current) => ({ ...current, [option.componentId]: String(foundCount) }))
    markChecked(option.key)
    setScanMessage(`Có trong tủ: ${option.name} (${foundCount}/${option.system})`)
    focusSearch()
  }

  // Chọn / bỏ chọn thiết bị có trong tủ khi số thực tế ít hơn tồn kho
  const setFound = (unitsToChange, found) => {
    setDirty(true)
    setUnitFlags(setMissingPicks, unitsToChange, () => !found)
  }

  // Dòng nhắc dưới danh sách thiết bị khi số thực tế ít hơn tồn kho
  const pickingHint = (option) => {
    const chosen = option.system - missingPicked(option)
    const counted = countedOf(option)
    if (chosen > counted) return `Đã chọn ${chosen}, nhiều hơn thực tế ${counted}: bỏ chọn ${chosen - counted} cái không tìm thấy.`
    if (chosen < counted) return `Đã chọn ${chosen}/${counted} cái.`
    return `${missingNeeded(option)} cái chưa chọn sẽ được báo thiếu.`
  }

  const shownOptions = addedOptions

  useEffect(() => {
    if (!dirty) return undefined
    const warn = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const extrasPayload = () =>
    extras.map((extra) => ({ itemCode: extra.itemCode || null, componentId: extra.componentId || null, note: extra.note || null }))

  const changeExtras = (next) => {
    setExtras(next)
    setDirty(true)
  }

  const saveDraft = async () => {
    setSavingDraft(true)
    setError('')
    try {
      const lines = checkedOrder
        .map((key) => optionsByKey.get(key))
        .filter(Boolean)
        .map((option) => {
          const value = counts[option.componentId]
          let countedQuantity = null
          if (value !== undefined && value !== '') countedQuantity = Number(value)
          return { componentId: option.componentId, countedQuantity }
        })
      const saved = await inventoryService.saveInventoryAuditDraft(auditId, {
        lines,
        missingItemIds: Object.keys(missingPicks),
        note: note.trim() || null,
        extras: extrasPayload(),
      })
      setDraftSavedAt(saved?.savedAt || new Date().toISOString())
      setDirty(false)
      setScanMessage('Đã lưu tạm.')
      return true
    } catch (saveError) {
      setError(extractErrorMessage(saveError, 'Không thể lưu tạm.'))
      return false
    } finally {
      setSavingDraft(false)
    }
  }

  const hasUnsaved = dirty && inProgress

  useEffect(() => {
    if (!hasUnsaved) return undefined
    const guard = (path) => {
      setLeaveTarget(path)
      return true
    }
    setLeaveGuard(guard)
    return () => clearLeaveGuard(guard)
  }, [hasUnsaved])

  const leaveTo = (path) => {
    if (hasUnsaved) {
      setLeaveTarget(path)
      return
    }
    navigate(path)
  }

  const leaveWithoutSaving = () => {
    const path = leaveTarget
    setLeaveTarget(null)
    setDirty(false)
    navigate(path)
  }

  const saveAndLeave = async () => {
    const path = leaveTarget
    const ok = await saveDraft()
    if (!ok) {
      setLeaveTarget(null)
      return
    }
    setLeaveTarget(null)
    navigate(path)
  }

  const complete = async () => {
    setSaving(true)
    setError('')
    try {
      await inventoryService.completeInventoryAudit(auditId, {
        consumables: consumables.map((line) => {
          const value = counts[line.componentId]
          let countedQuantity = 0
          if (value !== undefined && value !== '') countedQuantity = Number(value)
          return { componentId: line.componentId, countedQuantity }
        }),
        missingItemIds: missingIds,
        note: note.trim() || null,
        extras: extrasPayload(),
      })
      await applyAudit(await inventoryService.getInventoryAudit(auditId))
      setNotice('Đã gửi kết quả, chờ quản lý kho duyệt.')
      setConfirm(null)
    } catch (saveError) {
      setError(extractErrorMessage(saveError, 'Không thể gửi kết quả kiểm kê.'))
      setConfirm(null)
    } finally {
      setSaving(false)
    }
  }

  const submitReview = async () => {
    const kind = review
    setSaving(true)
    setError('')
    try {
      let updated
      if (kind === 'approve') {
        updated = await inventoryService.approveInventoryAudit(auditId, reviewText)
      } else {
        updated = await inventoryService.recountInventoryAudit(auditId, reviewText)
      }
      setReview(null)
      setReviewText('')
      await applyAudit(updated)
      if (kind === 'approve') {
        setNotice('Đã duyệt, tồn kho đã được cập nhật theo số đếm.')
      } else {
        setNotice('Đã trả về cho nhân viên lab đếm lại.')
      }
    } catch (reviewError) {
      setError(extractErrorMessage(reviewError, kind === 'approve' ? 'Không thể duyệt kết quả kiểm kê.' : 'Không thể trả về đếm lại.'))
      setReview(null)
    } finally {
      setSaving(false)
    }
  }

  const cancel = async () => {
    setSaving(true)
    setError('')
    try {
      await inventoryService.cancelInventoryAudit(auditId)
      navigate('/class-setup/admin/inventory-audits')
    } catch (cancelError) {
      setError(extractErrorMessage(cancelError, 'Không thể hủy phiên kiểm kê.'))
      setConfirm(null)
      setSaving(false)
    }
  }

  return (
    <PortalLayout headerTitle="Phiên kiểm kê" headerSubtitle="Đếm thực tế trong tủ và đối chiếu với số trên hệ thống">
      <>
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
          <Button
            startIcon={<BackIcon />}
            onClick={() => leaveTo('/class-setup/admin/inventory-audits')}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          >
            Danh sách kiểm kê
          </Button>
          {audit && (
            <Stack direction="row" spacing={1} sx={{ ml: 'auto' }}>
              {canReview && audit.status === 'Completed' && (
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<DownloadIcon />}
                  disabled={pdfBusy}
                  onClick={async () => {
                    setPdfBusy(true)
                    setError('')
                    try {
                      await exportAuditDiscrepancyDocumentPdf(audit)
                    } catch (e) {
                      setError(e?.message || 'Không thể xuất biên bản PDF.')
                    } finally {
                      setPdfBusy(false)
                    }
                  }}
                  sx={{ textTransform: 'none', fontWeight: 600 }}
                >
                  {pdfBusy ? 'Đang xuất PDF...' : 'Xuất biên bản (PDF)'}
                </Button>
              )}
              {audit.status === 'Completed' && canReview && retireDiffs.length > 0 && (() => {
                const remainingRetireDiffs = pendingDisposalItemIds
                  ? retireDiffs.filter((d) => pendingDisposalItemIds.has(d.itemId))
                  : retireDiffs
                const allDisposed = pendingDisposalItemIds !== null && remainingRetireDiffs.length === 0
                return (
                  <Button
                    variant="outlined"
                    size="small"
                    color="warning"
                    disabled={allDisposed}
                    onClick={() =>
                      navigate('/class-setup/admin/stock-disposals', {
                        state: {
                          returnPath: location.pathname,
                          fromAuditDiscrepancy: {
                            auditId: audit.auditId,
                            roomId: audit.roomId,
                            roomCode: audit.roomCode,
                            auditDate: audit.auditDate,
                            missingItems: remainingRetireDiffs,
                          },
                        },
                      })
                    }
                    sx={{ textTransform: 'none', fontWeight: 700 }}
                  >
                    {allDisposed ? 'Đã lập phiếu xuất thiếu hụt' : 'Lập phiếu xuất thiếu hụt'}
                  </Button>
                )
              })()}
              {canReview && audit.status === 'Completed' && (
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<DownloadIcon />}
                  onClick={() => downloadExcelFile(`/api/inventory-audits/${auditId}/export`, undefined, `BienBan_KiemKe.xlsx`).catch((e) => setError(e.message))}
                  sx={{ textTransform: 'none', fontWeight: 600 }}
                >
                  Xuất Excel
                </Button>
              )}
            </Stack>
          )}
        </Stack>

        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
            {error}
          </Alert>
        )}
        {receiptNotice && !notice && (
          <Alert severity="success" sx={{ mb: 2 }}>{receiptNotice}</Alert>
        )}
        {notice && (
          <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>
            {notice}
          </Alert>
        )}
        {!audit && !error && (
          <Box sx={{ py: 6, display: 'flex', justifyContent: 'center' }}>
            <CircularProgress />
          </Box>
        )}

        {audit && (
          <>
            {!inProgress && (
            <Card variant="outlined" sx={{ mb: 2, borderColor: '#d8dced', boxShadow: 'none' }}>
              <CardContent sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
                <Box>
                  <Typography variant="h6" fontWeight={800}>
                    {audit.cabinetName || audit.cabinetCode || `Phòng ${audit.roomCode}${audit.trackingType ? ` · ${({ HIGH_VALUE: 'Giá trị cao (có serial)', REUSABLE: 'Tái sử dụng', CONSUMABLE: 'Tiêu hao' }[audit.trackingType] || audit.trackingType)}` : ' · Tất cả nhóm hàng'}`}
                    {audit.categoryName ? ` · Danh mục: ${audit.categoryName}` : ''}
                  </Typography>
                  <Typography color="text.secondary" fontSize={13.5}>
                    Người kiểm: {audit.auditorName} · Mở lúc {formatDateTime(audit.auditDate)}
                  </Typography>
                </Box>
                <Chip
                  label={
                    audit.status === 'Completed' && (audit.unresolvedExtrasCount || 0) > 0
                      ? `Chờ xử lý thừa (${audit.unresolvedExtrasCount})`
                      : status.label
                  }
                  color={audit.status === 'Completed' && (audit.unresolvedExtrasCount || 0) > 0 ? 'warning' : status.color}
                  sx={{ fontWeight: 700 }}
                />
              </CardContent>
            </Card>
            )}

            {inProgress && (
              <>
                {audit.reviewNote && (
                  <Alert severity="warning" sx={{ mb: 2, whiteSpace: 'pre-wrap' }}>
                    Quản lý kho trả về đếm lại{audit.reviewedByName ? ` (${audit.reviewedByName})` : ''}: {audit.reviewNote}
                  </Alert>
                )}

                <Paper variant="outlined" sx={{ borderColor: '#d8dced', mb: 3 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', px: 2, pt: 2, pb: 1 }}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 800, fontSize: 20, color: 'text.primary' }}>
                        Kiểm kho · {audit.cabinetName || audit.cabinetCode || `Phòng ${audit.roomCode}`}
                        {audit.categoryName ? ` · ${audit.categoryName}` : ''}
                      </Typography>
                      <Typography sx={{ fontSize: 13, color: '#64748b' }}>
                        {audit.auditorName} · {formatDateTime(audit.auditDate)}
                      </Typography>
                    </Box>
                    <Autocomplete
                      key={searchKey}
                      size="small"
                      options={searchOptions}
                      autoHighlight
                      value={null}
                      onChange={(_event, option) => pickOption(option)}
                      inputValue={searchInput}
                      onInputChange={(_event, value, reason) => {
                        if (reason !== 'reset') setSearchInput(value)
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter') return
                        const unit = unitByCode.get(normalizeSearchText(searchInput))
                        if (unit) {
                          event.defaultMuiPrevented = true
                          event.preventDefault()
                          scanUnit(unit)
                          return
                        }
                        // Quét mã thiết bị không có trong danh sách tủ này: gợi ý ghi vào Thiết bị thừa
                        const typed = searchInput.trim().toUpperCase()
                        if (/^[A-Z0-9]+(-[A-Z0-9]+)+$/.test(typed)) {
                          event.defaultMuiPrevented = true
                          event.preventDefault()
                          setUnknownCode(typed)
                        }
                      }}
                      getOptionLabel={(option) => option.name}
                      getOptionKey={(option) => option.key}
                      filterOptions={(options, state) => {
                        const query = normalizeSearchText(state.inputValue)
                        const matched = options.filter((option) => option.searchText.includes(query))
                        const unchecked = matched.filter((option) => !isChecked(option))
                        const checked = matched.filter((option) => isChecked(option))
                        return [...unchecked, ...checked]
                      }}
                      noOptionsText="Không có linh kiện này trong phạm vi kiểm kê"
                      renderOption={(props, option) => {
                        const { key, ...rest } = props
                        return (
                          <Box component="li" key={key} {...rest} sx={{ display: 'flex !important', justifyContent: 'space-between', gap: 2 }}>
                            <Typography sx={{ fontSize: 14 }}>{option.name}</Typography>
                            {isChecked(option) && (
                              <Typography sx={{ fontSize: 12, color: '#2e7d32', whiteSpace: 'nowrap' }}>
                                đã kiểm
                              </Typography>
                            )}
                          </Box>
                        )
                      }}
                      renderInput={(params) => (
                        <TextField
                          {...params}
                          inputRef={searchRef}
                          autoFocus
                          placeholder="Tìm linh kiện hoặc quét mã linh kiện"
                          slotProps={{
                            ...params.slotProps,
                            input: {
                              ...params.slotProps?.input,
                              startAdornment: (
                                <InputAdornment position="start">
                                  <SearchIcon fontSize="small" sx={{ color: '#94a3b8' }} />
                                </InputAdornment>
                              ),
                            },
                          }}
                        />
                      )}
                      sx={{ flex: 1, minWidth: 240, maxWidth: 480 }}
                    />
                    <Typography sx={{ ml: 'auto', fontWeight: 700, fontSize: 14, color: '#334155' }}>
                      Đã kiểm {checkedCount}/{totalCount}
                    </Typography>
                  </Box>
                  {scanMessage && (
                    <Typography sx={{ fontSize: 13, color: '#2e7d32', px: 2 }}>{scanMessage}</Typography>
                  )}
                  {unknownCode && (
                    <Alert
                      severity="warning"
                      sx={{ mx: 2 }}
                      onClose={() => setUnknownCode('')}
                      action={
                        <Button
                          color="inherit"
                          size="small"
                          onClick={() => {
                            if (!extras.some((extra) => extra.itemCode === unknownCode)) {
                              changeExtras([...extras, { key: `x-${Date.now()}`, itemCode: unknownCode, componentId: null, note: null }])
                            }
                            setUnknownCode('')
                            focusSearch()
                          }}
                          sx={{ textTransform: 'none', fontWeight: 700 }}
                        >
                          Thêm vào linh kiện thừa
                        </Button>
                      }
                    >
                      Mã {unknownCode} không có trong danh sách của tủ này.
                    </Alert>
                  )}


                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell sx={{ width: 40 }} />
                          <TableCell sx={{ ...headCellSx, width: 50 }}>STT</TableCell>
                          <TableCell sx={headCellSx}>Tên linh kiện</TableCell>
                          <TableCell align="right" sx={{ ...headCellSx, width: 100 }}>Tồn kho</TableCell>
                          <TableCell align="right" sx={{ ...headCellSx, width: 120 }}>Thực tế</TableCell>
                          <TableCell align="right" sx={{ ...headCellSx, width: 100 }}>SL lệch</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {shownOptions.map((option, index) => {
                          const difference = differenceOf(option)
                          const needed = missingNeeded(option)
                          const added = checkedOrder.includes(option.key)
                          return (
                            <Fragment key={option.key}>
                              <TableRow hover>
                                <TableCell sx={{ px: 1 }}>
                                  {added && (
                                    <IconButton size="small" onClick={() => unmark(option)} title="Bỏ dòng này">
                                      <DeleteIcon fontSize="small" />
                                    </IconButton>
                                  )}
                                </TableCell>
                                <TableCell sx={{ color: '#64748b' }}>{index + 1}</TableCell>
                                <TableCell>
                                  <Typography sx={{ fontSize: 14 }}>{option.name}</Typography>
                                </TableCell>
                                <TableCell align="right">{option.system}</TableCell>
                                <TableCell align="right">
                                  <TextField
                                    variant="standard"
                                    value={counts[option.componentId] ?? ''}
                                    onChange={(event) => changeCount(option, event.target.value)}
                                    onKeyDown={(event) => {
                                      if (event.key === 'Enter') focusSearch()
                                    }}
                                    inputRef={(element) => { rowInputs.current[option.key] = element }}
                                    slotProps={{ htmlInput: { inputMode: 'numeric', style: { textAlign: 'right' } } }}
                                    sx={{ width: 70 }}
                                  />
                                </TableCell>
                                <TableCell align="right" sx={{ fontWeight: 700, color: diffColor(difference) }}>
                                  {formatDiff(difference)}
                                </TableCell>
                              </TableRow>
                              {option.kind === 'device' && added && needed > 0 && (() => {
                                const pickedDone = missingPicked(option) === needed
                                const showPicker = !pickedDone || Boolean(openPickers[option.key])
                                const missingCodes = option.units
                                  .filter((unit) => missingPicks[unit.itemId])
                                  .map((unit) => unit.itemCode)
                                return (
                                  <TableRow>
                                    <TableCell />
                                    <TableCell colSpan={5} sx={{ bgcolor: 'action.hover', py: 1 }}>
                                      {!showPicker ? (
                                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                                          <Typography sx={{ fontSize: 13, color: '#166534' }}>
                                            Đã chọn đủ {countedOf(option)}/{option.system} cái có trong tủ · Báo mất {needed} cái:{' '}
                                            <strong>{missingCodes.join(', ')}</strong>
                                          </Typography>
                                          <Button
                                            size="small"
                                            onClick={() => setOpenPickers((current) => ({ ...current, [option.key]: true }))}
                                            sx={{ textTransform: 'none', py: 0, fontWeight: 700 }}
                                          >
                                            Chọn lại
                                          </Button>
                                        </Box>
                                      ) : (
                                        <>
                                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 0.5 }}>
                                            <Typography sx={{ fontSize: 13, color: '#334155' }}>
                                              Thiếu {needed} cái. Chọn {countedOf(option)} cái có trong tủ (mẹo: bấm Chọn tất cả rồi bỏ tích {needed} cái mất):
                                            </Typography>
                                            <Button size="small" onClick={() => setFound(option.units, true)} sx={{ textTransform: 'none', py: 0 }}>
                                              Chọn tất cả
                                            </Button>
                                            <Button size="small" color="inherit" onClick={() => setFound(option.units, false)} sx={{ textTransform: 'none', py: 0 }}>
                                              Bỏ chọn hết
                                            </Button>
                                            {pickedDone && (
                                              <Button
                                                size="small"
                                                onClick={() => setOpenPickers((current) => ({ ...current, [option.key]: false }))}
                                                sx={{ textTransform: 'none', py: 0, ml: 'auto', fontWeight: 700 }}
                                              >
                                                Thu gọn
                                              </Button>
                                            )}
                                          </Box>
                                          <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2 }}>
                                            {option.units.map((unit) => {
                                              const found = !missingPicks[unit.itemId]
                                              return (
                                                <FormControlLabel
                                                  key={unit.itemId}
                                                  control={
                                                    <Checkbox
                                                      size="small"
                                                      color="success"
                                                      checked={found}
                                                      onChange={(event) => setFound([unit], event.target.checked)}
                                                    />
                                                  }
                                                  label={
                                                    <Typography sx={{ fontSize: 13 }}>
                                                      {unit.itemCode}
                                                      {unit.serialNumber ? ` · S/N ${unit.serialNumber}` : ''}
                                                    </Typography>
                                                  }
                                                />
                                              )
                                            })}
                                          </Box>
                                          <Typography sx={{ fontSize: 12, color: '#b45309', mt: 0.5 }}>
                                            {pickingHint(option)}
                                          </Typography>
                                        </>
                                      )}
                                    </TableCell>
                                  </TableRow>
                                )
                              })()}
                              {option.kind === 'device' && added && difference > 0 && (
                                <TableRow>
                                  <TableCell />
                                  <TableCell colSpan={5} sx={{ bgcolor: '#fffbeb', py: 1 }}>
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                                      <Typography sx={{ fontSize: 13, color: '#92400e', flex: 1, minWidth: 240 }}>
                                        Đếm dư {difference} cái so với tồn kho ({option.system}). Linh kiện có mã chỉ ghi nhận tối đa {option.system} ở ô Thực tế; {difference} cái dư cần chuyển xuống mục &quot;Linh kiện thừa&quot; bên dưới để quản lý kho xử lý.
                                      </Typography>
                                      <Button
                                        size="small"
                                        variant="outlined"
                                        color="warning"
                                        onClick={() => recordDeviceSurplus(option)}
                                        sx={{ textTransform: 'none', fontWeight: 700 }}
                                      >
                                        Chốt Thực tế = {option.system} &amp; ghi {difference} cái thừa
                                      </Button>
                                    </Box>
                                  </TableCell>
                                </TableRow>
                              )}
                            </Fragment>
                          )
                        })}
                        {shownOptions.length === 0 && (
                          <TableRow>
                            <TableCell colSpan={6} align="center" sx={{ py: 6, color: 'text.secondary' }}>
                              {totalCount === 0 ? 'Tủ đang trống.' : 'Chọn linh kiện hoặc quét mã ở ô phía trên để bắt đầu đếm.'}
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>

                  <AuditExtrasEditor
                    auditId={auditId}
                    extras={extras}
                    components={allComponents.filter((c) => !audit?.roomCode || (c.roomCodes || []).includes(audit.roomCode))}
                    onChange={changeExtras}
                    onBeforeOpenBorrow={dirty ? saveDraft : undefined}
                  />

                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', px: 2, py: 1.5, borderTop: '1px solid #eef0f6' }}>
                    <TextField
                      size="small"
                      placeholder="Ghi chú (không bắt buộc)"
                      value={note}
                      onChange={(event) => {
                        setNote(event.target.value)
                        setDirty(true)
                      }}
                      sx={{ flex: 1, minWidth: 200 }}
                    />
                    <Typography variant="body2" color="text.secondary">
                      {surplusOptions.length > 0 && `Có ${surplusOptions.length} linh kiện có mã nhập vượt tồn kho — hãy chốt bằng tồn kho và ghi phần dư vào mục Linh kiện thừa. `}
                      {uncheckedOptions.length > 0 && `Còn ${uncheckedOptions.length} loại chưa kiểm (hãy Lưu tạm nếu chưa xong). `}
                      {dirty && 'Có thay đổi chưa lưu'}
                      {!dirty && draftSavedAt && `Đã lưu lúc ${formatDateTime(draftSavedAt)}`}
                    </Typography>
                    <Button color="error" onClick={() => setConfirm('cancel')} disabled={saving} sx={{ textTransform: 'none', fontWeight: 700 }}>
                      Hủy phiên
                    </Button>
                    <Button
                      variant="outlined"
                      onClick={saveDraft}
                      disabled={saving || savingDraft || !dirty}
                      sx={{ textTransform: 'none', fontWeight: 700 }}
                    >
                      {savingDraft ? 'Đang lưu...' : 'Lưu tạm'}
                    </Button>
                    <Button
                      variant="contained"
                      startIcon={<DoneIcon />}
                      onClick={() => setConfirm('complete')}
                      disabled={saving || checkedCount === 0 || uncheckedOptions.length > 0 || pickingOptions.length > 0 || surplusOptions.length > 0}
                      sx={{ textTransform: 'none', fontWeight: 700, bgcolor: '#1F3A5F' }}
                    >
                      Gửi kết quả
                    </Button>
                  </Box>
                </Paper>
              </>
            )}

            {countingByStaff && (
              <Alert severity="info" sx={{ mb: 2 }}>
                Nhân viên lab đang kiểm kê. Khi họ gửi kết quả, bạn sẽ duyệt ở đây.
              </Alert>
            )}

            {(submitted || (audit.status === 'Completed' && (audit.submittedCounts || []).length > 0)) && (
              <SectionCard
                title={submitted ? 'Kết quả đếm chờ duyệt' : `Kết quả kiểm kê đã chốt (${(audit.submittedCounts || []).length})`}
                subtitle={
                  submitted
                    ? `Gửi bởi ${audit.auditorName || 'nhân viên lab'}${audit.submittedAt ? ` lúc ${formatDateTime(audit.submittedAt)}` : ''}. Tồn kho chưa thay đổi cho tới khi được duyệt.`
                    : audit.reviewedByName
                      ? `Duyệt bởi ${audit.reviewedByName}${audit.reviewedAt ? ` lúc ${formatDateTime(audit.reviewedAt)}` : ''}.`
                      : 'Số liệu đã chốt tại thời điểm kiểm kê.'
                }
              >
                <Box sx={{ p: 2 }}>
                  {(audit.submittedCounts || []).length > 0 && (() => {
                    const submittedCounts = [...(audit.submittedCounts || [])].sort(
                      (a, b) => (b.difference !== 0 ? 1 : 0) - (a.difference !== 0 ? 1 : 0),
                    )
                    const pagedSubmittedCounts = submittedCounts.slice(
                      submittedPage * submittedRowsPerPage,
                      submittedPage * submittedRowsPerPage + submittedRowsPerPage,
                    )
                    return (
                      <Box sx={{ mb: 2 }}>
                        <TableContainer>
                          <Table size="small">
                            <TableHead>
                              <TableRow sx={{ bgcolor: 'action.hover' }}>
                                <TableCell sx={headCellSx}>Linh kiện</TableCell>
                                <TableCell align="right" sx={headCellSx}>Hệ thống</TableCell>
                                <TableCell align="right" sx={headCellSx}>Đếm được</TableCell>
                                <TableCell align="right" sx={headCellSx}>Lệch</TableCell>
                                <TableCell align="right" sx={headCellSx}>Đơn giá</TableCell>
                                <TableCell align="right" sx={headCellSx}>Giá trị lệch</TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {pagedSubmittedCounts.map((line) => (
                                <TableRow key={line.componentId}>
                                  <TableCell sx={{ fontWeight: 600 }}>{line.componentName}</TableCell>
                                  <TableCell align="right">{line.systemQuantity}</TableCell>
                                  <TableCell align="right">{line.countedQuantity}</TableCell>
                                  <TableCell align="right" sx={{ fontWeight: 700, color: diffColor(line.difference) }}>
                                    {formatDiff(line.difference)}
                                  </TableCell>
                                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                                    {line.unitPrice != null ? `${Number(line.unitPrice).toLocaleString('vi-VN')} ₫` : '—'}
                                  </TableCell>
                                  <TableCell align="right" sx={{ fontWeight: 600, whiteSpace: 'nowrap', color: line.differenceValue ? diffColor(line.differenceValue) : 'text.secondary' }}>
                                    {line.differenceValue != null
                                      ? line.differenceValue === 0
                                        ? '0 ₫'
                                        : `${line.differenceValue > 0 ? '+' : '−'}${Math.abs(Number(line.differenceValue)).toLocaleString('vi-VN')} ₫`
                                      : '—'}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </TableContainer>
                        <TablePagination
                          component="div"
                          count={submittedCounts.length}
                          page={submittedPage}
                          onPageChange={(_, nextPage) => setSubmittedPage(nextPage)}
                          rowsPerPage={submittedRowsPerPage}
                          onRowsPerPageChange={(event) => {
                            setSubmittedRowsPerPage(parseInt(event.target.value, 10))
                            setSubmittedPage(0)
                          }}
                          rowsPerPageOptions={[10, 20, 50]}
                          labelRowsPerPage="Số dòng:"
                          labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
                        />
                      </Box>
                    )
                  })()}

                  {submitted && audit.note && (
                    <Alert severity="info" sx={{ mt: 2, whiteSpace: 'pre-wrap' }}>Ghi chú: {audit.note}</Alert>
                  )}

                  {submitted && canReview && (
                    <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', flexWrap: 'wrap', mt: 2 }}>
                      {isOwnCount && (
                        <Typography variant="body2" sx={{ color: '#b45309', mr: 'auto', alignSelf: 'center' }}>
                          Bạn là người đã đếm tủ này, cần một người khác duyệt.
                        </Typography>
                      )}
                      <Button
                        variant="outlined"
                        disabled={saving || isOwnCount}
                        onClick={() => { setReviewText(''); setReview('recount') }}
                        sx={{ textTransform: 'none', fontWeight: 700 }}
                      >
                        Trả về đếm lại
                      </Button>
                      <Button
                        variant="contained"
                        disabled={saving || isOwnCount}
                        onClick={() => { setReviewText(''); setReview('approve') }}
                        sx={{ textTransform: 'none', fontWeight: 700, bgcolor: '#1F3A5F' }}
                      >
                        Duyệt kết quả
                      </Button>
                    </Box>
                  )}
                  {submitted && !canReview && <Alert severity="info" sx={{ mt: 2 }}>Đang chờ quản lý kho duyệt.</Alert>}
                </Box>
              </SectionCard>
            )}

            {(submitted || (audit.status === 'Completed' && (audit.missingItems || []).length > 0)) && (
              <SectionCard
                title={`Linh kiện báo thiếu (${(audit.missingItems || []).length})`}
                subtitle={
                  submitted
                    ? 'Các mã bên dưới sẽ chuyển sang trạng thái Thất lạc sau khi quản lý kho duyệt kết quả.'
                    : 'Các mã bên dưới đã được chuyển sang trạng thái Thất lạc khi duyệt kết quả.'
                }
              >
                <Box sx={{ p: 2 }}>
                  {(audit.missingItems || []).length === 0 ? (
                    <Typography variant="body2" color="text.secondary">Không có linh kiện nào bị báo thiếu.</Typography>
                  ) : (() => {
                    const hasSerial = audit.missingItems.some((item) => Boolean(item.serialNumber))
                    return (
                      <TableContainer>
                        <Table size="small">
                          <TableHead>
                            <TableRow sx={{ bgcolor: 'action.hover' }}>
                              <TableCell sx={headCellSx}>Linh kiện</TableCell>
                              <TableCell sx={headCellSx}>Mã linh kiện</TableCell>
                              {hasSerial && <TableCell sx={headCellSx}>Serial</TableCell>}
                              <TableCell align="right" sx={headCellSx}>Đơn giá</TableCell>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {audit.missingItems.map((item) => (
                              <TableRow key={item.itemId}>
                                <TableCell sx={{ fontWeight: 600 }}>{item.componentName}</TableCell>
                                <TableCell>{item.itemCode}</TableCell>
                                {hasSerial && <TableCell>{item.serialNumber || '—'}</TableCell>}
                                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                                  {item.unitPrice != null ? `${Number(item.unitPrice).toLocaleString('vi-VN')} ₫` : '—'}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </TableContainer>
                    )
                  })()}
                </Box>
              </SectionCard>
            )}

            {audit.status !== 'InProgress' && !submitted && (
              <>
                {(audit.unresolvedExtrasCount || 0) > 0 && (
                  <Alert severity="warning" sx={{ mb: 2 }}>
                    Đã duyệt kết quả đếm. Còn {audit.unresolvedExtrasCount} linh kiện thừa chưa xử lý — hãy lập phiếu nhập kho hoặc khôi phục ở mục &quot;Linh kiện thừa&quot; bên dưới để hoàn tất phiên kiểm kê.
                  </Alert>
                )}
                {audit.reviewNote && (
                  <Alert severity="info" sx={{ mb: 2, whiteSpace: 'pre-wrap' }}>
                    Ghi chú duyệt{audit.reviewedByName ? ` của ${audit.reviewedByName}` : ''}: {audit.reviewNote}
                  </Alert>
                )}
                {(audit.reservationShortages || []).length > 0 && (
                  <Alert severity="warning" sx={{ mb: 2 }}>
                    Lab đang thiếu hàng cho các đơn đã duyệt:{' '}
                    {audit.reservationShortages
                      .map((line) => `${line.componentName} (còn ${line.inStock}, cần ${line.reserved}: ${(line.requestCodes || []).join(', ')})`)
                      .join('; ')}
                  </Alert>
                )}
                {audit.note && (
                  <Alert severity="info" sx={{ mb: 2, whiteSpace: 'pre-wrap' }}>Ghi chú: {audit.note}</Alert>
                )}
                <SectionCard title={`Chênh lệch đã ghi sổ kho (${(audit.differences || []).length})`}>
                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow sx={{ bgcolor: 'action.hover' }}>
                          {['Loại', 'Linh kiện', 'Mã linh kiện', 'Thay đổi', 'Lý do'].map((head) => (
                            <TableCell key={head} sx={headCellSx}>{head}</TableCell>
                          ))}
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {(audit.differences || []).map((line) => (
                          <TableRow key={line.transactionId}>
                            <TableCell>{line.type === 'Retire' ? 'Thất lạc' : TRANSACTION_TYPES[line.type] || line.type}</TableCell>
                            <TableCell>{line.componentName}</TableCell>
                            <TableCell>
                              {line.itemCode || '—'}
                              {line.serialNumber ? ` · S/N ${line.serialNumber}` : ''}
                            </TableCell>
                            <TableCell sx={{ fontWeight: 700, color: diffColor(line.quantityChange) }}>
                              {formatDiff(line.quantityChange)}
                            </TableCell>
                            <TableCell>{line.reason || '—'}</TableCell>
                          </TableRow>
                        ))}
                        {(audit.differences || []).length === 0 && (
                          <TableRow>
                            <TableCell colSpan={5} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                              Không có chênh lệch, số đếm khớp hệ thống.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </SectionCard>
              </>
            )}

            {audit.status !== 'InProgress' && (audit.extras || []).length > 0 && (
              <SectionCard
                title="Linh kiện thừa"
                subtitle={
                  audit.status === 'Completed'
                    ? 'Có trong kho mà danh sách không có. Xử lý từng linh kiện thừa bên dưới.'
                    : 'Có trong kho mà danh sách không có. Duyệt kết quả kiểm kê xong mới lập phiếu nhập kho hoặc khôi phục để tránh lệch kho nếu trả về đếm lại.'
                }
              >
                <AuditExtrasReview
                  audit={audit}
                  canResolve={canRestore && audit.status === 'Completed'}
                  receipts={extraReceipts}
                  onError={setError}
                  onResolved={async (message) => {
                    setNotice(message)
                    await applyAudit(await inventoryService.getInventoryAudit(auditId))
                  }}
                />
              </SectionCard>
            )}

          </>
        )}
      </>

      <Dialog open={Boolean(leaveTarget)} onClose={() => !savingDraft && setLeaveTarget(null)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 800 }}>Bạn chưa lưu tạm</DialogTitle>
        <DialogContent>
          <Typography variant="body2">Thoát bây giờ sẽ mất những gì vừa đếm từ lần lưu trước.</Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, flexWrap: 'wrap', gap: 1 }}>
          <Button onClick={() => setLeaveTarget(null)} disabled={savingDraft}>Ở lại</Button>
          <Button color="error" onClick={leaveWithoutSaving} disabled={savingDraft}>Thoát không lưu</Button>
          <Button variant="contained" onClick={saveAndLeave} disabled={savingDraft} sx={{ bgcolor: '#1F3A5F' }}>
            {savingDraft ? 'Đang lưu...' : 'Lưu tạm rồi thoát'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(confirm)} onClose={() => !saving && setConfirm(null)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 800 }}>
          {confirm === 'cancel' ? 'Hủy phiên kiểm kê?' : 'Gửi kết quả kiểm kê?'}
        </DialogTitle>
        <DialogContent>
          {confirm === 'cancel' ? (
            <Typography variant="body2">Phiên kiểm kê sẽ bị hủy, tồn kho không thay đổi.</Typography>
          ) : (
            <Typography variant="body2">
              Tồn kho chỉ thay đổi sau khi quản lý kho duyệt.
            </Typography>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirm(null)} disabled={saving}>Đóng</Button>
          <Button
            variant="contained"
            color={confirm === 'cancel' ? 'error' : 'primary'}
            onClick={confirm === 'cancel' ? cancel : complete}
            disabled={saving}
          >
            {saving ? 'Đang xử lý...' : 'Xác nhận'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(review)} onClose={() => !saving && setReview(null)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 800 }}>
          {review === 'approve' ? 'Duyệt kết quả kiểm kê?' : 'Trả về đếm lại?'}
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2 }}>
            {review === 'approve'
              ? 'Vật tư lệch được điều chỉnh theo số đếm, linh kiện báo thiếu chuyển sang Thất lạc, mọi thay đổi ghi vào sổ kho.'
              : 'Nhân viên lab sẽ đếm lại từ đầu. Tồn kho không thay đổi.'}
          </Typography>
          <TextField
            fullWidth
            multiline
            minRows={2}
            label={review === 'approve' ? 'Ghi chú (không bắt buộc)' : 'Lý do đếm lại *'}
            value={reviewText}
            onChange={(event) => setReviewText(event.target.value)}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setReview(null)} disabled={saving}>Đóng</Button>
          <Button
            variant="contained"
            onClick={submitReview}
            disabled={saving || (review === 'recount' && !reviewText.trim())}
          >
            {saving ? 'Đang xử lý...' : review === 'approve' ? 'Duyệt' : 'Trả về đếm lại'}
          </Button>
        </DialogActions>
      </Dialog>
    </PortalLayout>
  )
}
