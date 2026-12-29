import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Box,
  Chip,
  CircularProgress,
  Dialog,
  InputAdornment,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  TextField,
  Typography,
} from '@mui/material'
import {
  ArrowForward as ArrowIcon,
  Inventory2 as CabinetIcon,
  Memory as ComponentIcon,
  Search as SearchIcon,
  SubdirectoryArrowLeft as PageIcon,
} from '@mui/icons-material'
import { inventoryService } from '../../../services/inventoryService'
import { shouldBlockLeave } from '../../../utils/leaveGuard'
import type { NavItem } from './types'

interface CommandSearchDialogProps {
  open: boolean
  onClose: () => void
  navItems: NavItem[]
  canSearchCabinets: boolean
  canManageComponents: boolean
}

interface SearchEntry {
  id: string
  group: 'Trang' | 'Linh kiện' | 'Tủ lưu trữ'
  title: string
  subtitle?: string
  path: string
}

function flattenNavItems(items: NavItem[]): SearchEntry[] {
  const out: SearchEntry[] = []
  items.forEach((item) => {
    if (item.children?.length) {
      item.children.forEach((child) => {
        if (child.path && child.path !== '#') {
          out.push({
            id: `nav:${child.path}:${child.label}`,
            group: 'Trang',
            title: child.label,
            subtitle: item.label,
            path: child.path,
          })
        }
      })
    } else if (item.path && item.path !== '#') {
      out.push({
        id: `nav:${item.path}:${item.label}`,
        group: 'Trang',
        title: item.label,
        path: item.path,
      })
    }
  })
  return out
}

export default function CommandSearchDialog({
  open,
  onClose,
  navItems,
  canSearchCabinets,
  canManageComponents,
}: CommandSearchDialogProps) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const [loading, setLoading] = useState(false)
  const [components, setComponents] = useState<any[]>([])
  const [cabinets, setCabinets] = useState<any[]>([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (!open) {
      setQuery('')
      setActiveIndex(0)
      return
    }
    if (loaded) return
    let active = true
    setLoading(true)
    Promise.all([
      inventoryService.getComponents({ page: 1, size: 200 }).catch(() => []),
      canSearchCabinets ? inventoryService.getCabinets().catch(() => []) : Promise.resolve([]),
    ])
      .then(([compRes, cabRes]) => {
        if (!active) return
        const compList = Array.isArray(compRes) ? compRes : compRes?.items || []
        const cabList = Array.isArray(cabRes) ? cabRes : cabRes?.items || []
        setComponents(compList)
        setCabinets(cabList)
        setLoaded(true)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [open, loaded, canSearchCabinets])

  const allEntries = useMemo<SearchEntry[]>(() => {
    const pages = flattenNavItems(navItems)
    const compEntries: SearchEntry[] = components.map((c) => ({
      id: `comp:${c.componentId}`,
      group: 'Linh kiện',
      title: c.componentName || '—',
      subtitle: [c.shortCode || c.componentCode, c.categoryName].filter(Boolean).join(' · '),
      path: canManageComponents
        ? `/class-setup/admin/components/${c.componentId}`
        : `/components/${c.componentId}`,
    }))
    const cabEntries: SearchEntry[] = cabinets.map((cab) => ({
      id: `cab:${cab.cabinetId}`,
      group: 'Tủ lưu trữ',
      title: `${cab.cabinetCode || ''} — ${cab.cabinetName || ''}`.trim(),
      subtitle: [cab.roomCode, cab.roomName].filter(Boolean).join(' · '),
      path: `/class-setup/admin/cabinets/${cab.cabinetId}`,
    }))
    return [...pages, ...compEntries, ...cabEntries]
  }, [navItems, components, cabinets, canManageComponents])

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return allEntries.slice(0, 8)
    return allEntries
      .filter((entry) => `${entry.title} ${entry.subtitle || ''} ${entry.group}`.toLowerCase().includes(q))
      .slice(0, 12)
  }, [allEntries, query])

  useEffect(() => {
    setActiveIndex(0)
  }, [query, open])

  const selectEntry = (entry?: SearchEntry) => {
    if (!entry) return
    onClose()
    if (shouldBlockLeave(entry.path)) return
    navigate(entry.path)
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      slotProps={{
        backdrop: {
          sx: {
            backdropFilter: 'blur(6px)',
            backgroundColor: (theme) => (theme.palette.mode === 'dark' ? 'rgba(0, 0, 0, 0.65)' : 'rgba(15, 23, 42, 0.36)'),
          },
        },
        paper: {
          sx: {
            borderRadius: '16px',
            overflow: 'hidden',
            animation: 'skPaletteIn 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            alignSelf: 'flex-start',
            mt: { xs: 6, sm: 10 },
          },
        },
      }}
    >
      <Box
        sx={{
          p: 1.5,
          bgcolor: (theme) => (theme.palette.mode === 'dark' ? '#121215' : '#F8FAFC'),
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <TextField
          autoFocus
          fullWidth
          variant="standard"
          placeholder="Tìm nhanh trang, linh kiện, mã tủ..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActiveIndex((prev) => (results.length ? (prev + 1) % results.length : 0))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActiveIndex((prev) => (results.length ? (prev - 1 + results.length) % results.length : 0))
            } else if (e.key === 'Enter' && results[activeIndex]) {
              e.preventDefault()
              selectEntry(results[activeIndex])
            }
          }}
          slotProps={{
            input: {
              disableUnderline: true,
              startAdornment: (
                <InputAdornment position="start">
                  {loading ? <CircularProgress size={18} /> : <SearchIcon sx={{ color: 'text.secondary' }} />}
                </InputAdornment>
              ),
              endAdornment: (
                <InputAdornment position="end">
                  <Chip size="small" label="ESC" sx={{ height: 22, fontSize: 11, fontWeight: 700 }} />
                </InputAdornment>
              ),
              sx: { fontSize: 15, px: 0.5 },
            },
          }}
        />
      </Box>

      <List sx={{ maxHeight: 360, overflowY: 'auto', p: 1 }}>
        {results.length === 0 ? (
          <Box sx={{ py: 4, textAlign: 'center' }}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              Không tìm thấy kết quả phù hợp.
            </Typography>
          </Box>
        ) : (
          results.map((entry, idx) => {
            const selected = idx === activeIndex
            const Icon =
              entry.group === 'Linh kiện'
                ? ComponentIcon
                : entry.group === 'Tủ lưu trữ'
                  ? CabinetIcon
                  : PageIcon
            return (
              <ListItemButton
                key={entry.id}
                selected={selected}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => selectEntry(entry)}
                sx={{
                  borderRadius: '10px',
                  mb: 0.25,
                  animation: 'skRowIn 180ms cubic-bezier(0.22, 1, 0.36, 1) both',
                  animationDelay: `${Math.min(idx, 8) * 18}ms`,
                  transition: 'background-color 140ms ease, transform 140ms ease',
                  '&.Mui-selected': {
                    bgcolor: 'primary.light',
                    '&:hover': { bgcolor: 'primary.light' },
                  },
                }}
              >
                <ListItemIcon sx={{ minWidth: 36, color: selected ? 'primary.main' : 'text.secondary' }}>
                  <Icon fontSize="small" />
                </ListItemIcon>
                <ListItemText
                  primary={entry.title}
                  secondary={entry.subtitle}
                  slotProps={{
                    primary: { fontSize: 13.5, fontWeight: 600, noWrap: true },
                    secondary: { fontSize: 12, noWrap: true },
                  }}
                />
                <Chip size="small" label={entry.group} sx={{ fontSize: 11, mr: 1 }} />
                {selected && <ArrowIcon sx={{ fontSize: 16, color: 'primary.main' }} />}
              </ListItemButton>
            )
          })
        )}
      </List>
    </Dialog>
  )
}
