import { useEffect, useMemo, useState, useCallback } from 'react'
import { flushSync } from 'react-dom'
import {
  Box,
  Button,
  Card,
  CardActionArea,
  CardContent,
  Chip,
  CircularProgress,
  IconButton,
  InputBase,
  MenuItem,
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
  Tooltip,
  Typography,
} from '@mui/material'
import {
  Clear as ClearIcon,
  PhotoCameraOutlined as CameraIcon,
  Search as SearchIcon,
} from '@mui/icons-material'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import PortalLayout from '../../components/layout/PortalLayout'
import TrackingTypeBadge from '../../components/common/TrackingTypeBadge'
import ViewModeToggle, { toViewTransitionId, usePersistedViewMode } from '../../components/common/ViewModeToggle'
import { inventoryService } from '../../services/inventoryService'
import { extractErrorMessage } from '../../services/api'
import { useEntityChanged } from '../../hooks/useEntityChanged'
import {
  getComponentImage,
  getComponentShortCode,
  getComponentStockSummary,
  getDisplayCode,
  normalizeSearchText,
} from './componentHelpers'

// Lưu đệm danh mục để khi quay lại từ trang Chi tiết sẽ hiển thị ngay cho Hero Transition mượt
let cachedCatalogData = null

/**
 * ComponentCatalog: Màn hình hiển thị danh mục linh kiện có hình ảnh dạng lưới (Catalog / E-commerce)
 * Dành cho Giảng viên, Sinh viên và Nhân viên xem, lướt và tra cứu trực quan.
 */
export default function ComponentCatalog() {
  const navigate = useNavigate()
  const location = useLocation()
  const { hasRole } = useAuth()
  const hideStock = hasRole?.('Student') && !hasRole?.('Admin') && !hasRole?.('InventoryManager') && !hasRole?.('LabStaff')
  const [components, setComponents] = useState(() => cachedCatalogData?.components || [])
  const [categories, setCategories] = useState(() => cachedCatalogData?.categories || [])
  const [selectedCategory, setSelectedCategory] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(() => !cachedCatalogData)
  const [error, setError] = useState('')
  const [viewMode, setViewMode] = usePersistedViewMode('sk_view_catalog', 'grid')
  const [morphingLayout, setMorphingLayout] = useState(false)
  const [sortOption, setSortOption] = useState('name:asc')
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(12)

  // Tải sẵn chunk trang Chi tiết linh kiện để mở nhanh hơn
  useEffect(() => {
    import('./ComponentDetail.jsx').catch(() => {})
  }, [])

  const runCatalogLayoutTransition = useCallback((updateFn) => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    if (
      reducedMotion ||
      typeof document === 'undefined' ||
      typeof document.startViewTransition !== 'function'
    ) {
      updateFn()
      return
    }

    flushSync(() => setMorphingLayout(true))
    document.documentElement.dataset.catalogMorphing = 'true'
    const transition = document.startViewTransition(() => {
      flushSync(() => {
        updateFn()
      })
    })
    transition.finished.finally(() => {
      delete document.documentElement.dataset.catalogMorphing
      setMorphingLayout(false)
    })
  }, [])

  const openComponentDetail = useCallback(
    (component, rawId) => {
      navigate(`/components/${rawId}`, {
        state: {
          component,
          fromPath: `${location.pathname}${location.search}`,
        },
      })
    },
    [navigate, location.pathname, location.search]
  )

  // Dữ liệu đổi ở nơi khác (người khác thao tác) thì tự tải lại, không cần F5
  const [liveKey, setLiveKey] = useState(0)
  const bumpLive = useCallback(() => setLiveKey((key) => key + 1), [])
  useEntityChanged(bumpLive)

  // Tải danh sách linh kiện và danh mục từ API
  useEffect(() => {
    let active = true
    Promise.all([
      inventoryService.getComponents().catch(() => []),
      inventoryService.getCategories().catch(() => []),
    ])
      .then(([compList, catList]) => {
        if (!active) return
        const nextComponents = Array.isArray(compList) ? compList : []
        const nextCategories = Array.isArray(catList) ? catList : []
        cachedCatalogData = { components: nextComponents, categories: nextCategories }
        setComponents(nextComponents)
        setCategories(nextCategories)
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setError(extractErrorMessage(err, 'Không thể tải danh mục linh kiện.'))
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [liveKey])

  // Danh sách các danh mục duy nhất để hiển thị thanh chọn ngang (Tabs/Chips)
  const categoryChips = useMemo(() => {
    const list = [{ id: '', name: 'Tất cả' }]
    const seen = new Set()

    // Lấy từ categories API
    categories.forEach((cat) => {
      const name = cat.categoryName || cat.name
      if (name && !seen.has(name)) {
        seen.add(name)
        list.push({ id: cat.categoryId || cat.id || name, name })
      }
    })

    // Bổ sung các danh mục xuất hiện trực tiếp trong components
    components.forEach((c) => {
      if (c.categoryName && !seen.has(c.categoryName)) {
        seen.add(c.categoryName)
        list.push({ id: c.categoryId || c.categoryName, name: c.categoryName })
      }
    })

    return list
  }, [categories, components])

  // Lọc linh kiện theo từ khóa tìm kiếm và danh mục được chọn
  const filteredComponents = useMemo(() => {
    return components.filter((comp) => {
      // 1. Lọc theo danh mục
      if (selectedCategory) {
        const catName = comp.categoryName || ''
        const catId = comp.categoryId || comp.CategoryId
        if (catName !== selectedCategory && catId !== selectedCategory) {
          return false
        }
      }

      // 2. Lọc theo tên, mã hệ thống hoặc mã viết tắt (không dấu)
      if (search.trim()) {
        const term = normalizeSearchText(search)
        const target = normalizeSearchText(
          `${comp.componentName || ''} ${comp.componentCode || ''} ${getComponentShortCode(comp)} ${comp.description || ''} ${comp.manufacturer || ''}`
        )
        if (!target.includes(term)) {
          return false
        }
      }

      return true
    })
  }, [components, selectedCategory, search])

  const sortedComponents = useMemo(() => {
    const [field, dir] = sortOption.split(':')
    const sign = dir === 'desc' ? -1 : 1
    return [...filteredComponents].sort((a, b) => {
      if (field === 'available') {
        return (getComponentStockSummary(a).borrowable - getComponentStockSummary(b).borrowable) * sign
      }
      if (field === 'category') {
        const cmp = String(a.categoryName || '').localeCompare(String(b.categoryName || ''), 'vi', { sensitivity: 'base' })
        if (cmp !== 0) return cmp * sign
      }
      return String(a.componentName || '').localeCompare(String(b.componentName || ''), 'vi', { numeric: true, sensitivity: 'base' }) * sign
    })
  }, [filteredComponents, sortOption])

  const pagedComponents = useMemo(() => {
    const maxPage = Math.max(0, Math.ceil(sortedComponents.length / rowsPerPage) - 1)
    const safePage = Math.min(page, maxPage)
    return sortedComponents.slice(safePage * rowsPerPage, (safePage + 1) * rowsPerPage)
  }, [sortedComponents, page, rowsPerPage])

  return (
    <PortalLayout
      headerTitle="Tra cứu linh kiện"
      headerSubtitle="Khám phá danh mục linh kiện, thông số và tồn kho thực tế"
    >
      <Box sx={{ maxWidth: 1440, mx: 'auto', pb: 6 }}>
        {/* Thanh tìm kiếm, lọc danh mục và chuyển đổi chế độ xem trên 1 hàng gọn */}
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 1.25,
            mb: 2,
          }}
        >
          {/* Ô tìm kiếm */}
          <Box
            sx={{
              flex: '1 1 260px',
              display: 'flex',
              alignItems: 'center',
              bgcolor: 'background.paper',
              borderRadius: '9999px',
              border: '1px solid',
              borderColor: 'divider',
              px: 2,
              py: 0.6,
              height: 40,
              boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
              '&:focus-within': {
                borderColor: 'primary.main',
              },
            }}
          >
            <SearchIcon sx={{ color: 'text.secondary', fontSize: 20, mr: 1, flexShrink: 0 }} />
            <InputBase
              fullWidth
              placeholder="Tìm theo tên hoặc mã"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(0) }}
              sx={{
                fontSize: 14,
                color: 'text.primary',
                '& ::placeholder': {
                  color: 'text.secondary',
                  opacity: 0.85,
                },
              }}
            />
            {search && (
              <IconButton size="small" onClick={() => { setSearch(''); setPage(0) }} sx={{ p: 0.25, color: 'text.secondary' }}>
                <ClearIcon sx={{ fontSize: 18 }} />
              </IconButton>
            )}
          </Box>

          <TextField
            select
            size="small"
            label="Danh mục"
            value={selectedCategory}
            onChange={(e) => {
              const nextCategory = e.target.value
              runCatalogLayoutTransition(() => {
                setSelectedCategory(nextCategory)
                setPage(0)
              })
            }}
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
            sx={{
              minWidth: { xs: '100%', sm: 210 },
              '& .MuiOutlinedInput-root': { borderRadius: 2.5, bgcolor: 'background.paper' },
            }}
          >
            {categoryChips.map((chip) => (
              <MenuItem key={chip.id || 'all'} value={chip.id === '' ? '' : chip.name}>
                {chip.id === '' ? 'Tất cả danh mục' : chip.name}
              </MenuItem>
            ))}
          </TextField>

          <TextField
            select
            size="small"
            label="Sắp xếp"
            value={sortOption}
            onChange={(e) => {
              const nextSort = e.target.value
              runCatalogLayoutTransition(() => {
                setSortOption(nextSort)
                setPage(0)
              })
            }}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={{
              minWidth: { xs: 'calc(100% - 52px)', sm: 175 },
              '& .MuiOutlinedInput-root': { borderRadius: 2.5, bgcolor: 'background.paper' },
            }}
          >
            <MenuItem value="name:asc">Tên A–Z</MenuItem>
            <MenuItem value="name:desc">Tên Z–A</MenuItem>
            {!hideStock && <MenuItem value="available:desc">Còn nhiều nhất</MenuItem>}
            {!hideStock && <MenuItem value="available:asc">Còn ít nhất</MenuItem>}
            <MenuItem value="category:asc">Theo danh mục</MenuItem>
          </TextField>

          <ViewModeToggle
            value={viewMode}
            onChange={setViewMode}
            onBeforeChange={() => flushSync(() => setMorphingLayout(true))}
            onAfterChange={() => setMorphingLayout(false)}
            firstMode="grid"
            gridLabel="Dạng lưới"
            tableLabel="Dạng bảng"
            height={40}
          />
        </Box>

        {/* Trạng thái đang tải */}
        {loading && (
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', py: 8 }}>
            <CircularProgress size={36} sx={{ color: '#1F3A5F', mb: 2 }} />
            <Typography variant="body2" color="text.secondary">
              Đang tải danh mục linh kiện...
            </Typography>
          </Box>
        )}

        {/* Thông báo lỗi */}
        {error && (
          <Typography color="error" sx={{ py: 4, textAlign: 'center' }}>
            {error}
          </Typography>
        )}

        {/* Danh sách linh kiện dạng bảng */}
        {!loading && !error && viewMode === 'table' && sortedComponents.length > 0 && (
          <Paper
            key="catalog-table-view"
            variant="outlined"
            sx={{
              borderRadius: 3,
              borderColor: 'divider',
              overflow: 'hidden',
              '& .MuiTableBody-root .MuiTableRow-root': { animation: 'none !important' },
            }}
          >
          <TableContainer>
            <Table size="small" sx={{ '& th, & td': { px: { xs: 1, sm: 1.5 }, py: 1 } }}>
              <TableHead>
                <TableRow sx={{ '& th': { fontWeight: 700, color: 'text.secondary', bgcolor: 'action.hover', whiteSpace: 'nowrap' } }}>
                  <TableCell sx={{ width: { xs: 48, sm: 64 } }}>Ảnh</TableCell>
                  <TableCell>Linh kiện</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Danh mục</TableCell>
                  <TableCell>Loại</TableCell>
                  <TableCell>Phòng lab</TableCell>
                  {!hideStock && <TableCell align="right">Còn</TableCell>}
                </TableRow>
              </TableHead>
              <TableBody>
                {pagedComponents.map((component) => {
                  const rawId = component.componentId || component.id
                  const safeId = String(rawId).replace(/[^a-zA-Z0-9_-]/g, '_')
                  const imgUrl = getComponentImage(component)
                  const { borrowable: borrowableQty, reserved: reservedQty } = getComponentStockSummary(component)
                  const unit = String(component.unit || 'cái').trim().toLowerCase()
                  return (
                    <TableRow
                      key={rawId}
                      hover
                      sx={{
                        cursor: 'pointer',
                        viewTransitionName: morphingLayout ? toViewTransitionId('catalog-item', rawId) : 'none',
                      }}
                      onClick={() => openComponentDetail(component, rawId)}
                    >
                      <TableCell>
                        <Box
                          sx={{
                            width: { xs: 36, sm: 44 },
                            height: { xs: 36, sm: 44 },
                            borderRadius: 1.5,
                            bgcolor: 'action.hover',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            overflow: 'hidden',
                            viewTransitionName: morphingLayout ? toViewTransitionId('catalog-thumb', rawId) : 'none',
                          }}
                        >
                          {imgUrl ? (
                            <Box component="img" src={imgUrl} alt={component.componentName} loading="lazy"
                              sx={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
                          ) : (
                            <CameraIcon sx={{ fontSize: 20, color: '#cbd5e1' }} />
                          )}
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Typography sx={{ fontWeight: 700, fontSize: { xs: 13, sm: 14 }, color: '#1e293b' }}>{component.componentName}</Typography>
                        <Typography sx={{ fontSize: 11.5, color: '#64748b' }}>
                          {getDisplayCode(component)}
                          {component.categoryName ? (
                            <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>
                              {` · ${component.categoryName}`}
                            </Box>
                          ) : null}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ fontSize: 13, color: '#475569', display: { xs: 'none', sm: 'table-cell' } }}>{component.categoryName || '—'}</TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}><TrackingTypeBadge type={component.trackingType} /></TableCell>
                      <TableCell>
                        {component.roomCodes?.length > 0 ? (() => {
                          const visibleCodes = component.roomCodes.slice(0, 1)
                          const extraCount = component.roomCodes.length - visibleCodes.length
                          return (
                            <Stack direction="row" spacing={0.5} alignItems="center" flexWrap="nowrap">
                              {visibleCodes.map((code) => (
                                <Chip key={code} label={code} size="small" variant="outlined" sx={{ fontSize: 11, height: 22 }} />
                              ))}
                              {extraCount > 0 && (
                                <Tooltip title={component.roomCodes.join(', ')} arrow>
                                  <Chip
                                    label={`+${extraCount}`}
                                    size="small"
                                    color="primary"
                                    variant="outlined"
                                    sx={{ fontSize: 11, height: 22, fontWeight: 700, cursor: 'default' }}
                                  />
                                </Tooltip>
                              )}
                            </Stack>
                          )
                        })() : '—'}
                      </TableCell>
                      {!hideStock && (
                        <TableCell align="right" sx={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', color: borrowableQty > 0 ? '#0f172a' : '#94a3b8' }}>
                          {borrowableQty > 0 ? `${borrowableQty.toLocaleString('vi-VN')} ${unit}` : 'Hết hàng'}
                          {reservedQty > 0 && (
                            <Typography component="div" sx={{ fontSize: 11, color: '#b45309', fontWeight: 600 }}>
                              Giữ chỗ: {reservedQty.toLocaleString('vi-VN')}
                            </Typography>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination
            component="div"
            count={sortedComponents.length}
            page={Math.min(page, Math.max(0, Math.ceil(sortedComponents.length / rowsPerPage) - 1))}
            onPageChange={(_, nextPage) => setPage(nextPage)}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={(e) => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0) }}
            rowsPerPageOptions={[12, 24, 48]}
            labelRowsPerPage="Số dòng:"
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
          />
          </Paper>
        )}

        {!loading && !error && viewMode === 'grid' && (
          <>
          <Box
            key="catalog-grid-view"
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: 'repeat(2, 1fr)',
                sm: 'repeat(3, 1fr)',
                md: 'repeat(4, 1fr)',
                lg: 'repeat(4, 1fr)',
              },
              gap: { xs: 1.5, sm: 2.25 },
            }}
          >
            {pagedComponents.map((component) => {
              const rawId = component.componentId || component.id
              const safeId = String(rawId).replace(/[^a-zA-Z0-9_-]/g, '_')
              const imgUrl = getComponentImage(component)
              const { borrowable: borrowableQty, reserved: reservedQty } = getComponentStockSummary(component)
              const isAvailable = borrowableQty > 0
              const unit = String(component.unit || 'cái').trim().toLowerCase()

              return (
                <Card
                  key={rawId}
                  variant="outlined"
                  onMouseMove={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect()
                    e.currentTarget.style.setProperty('--spot-x', `${e.clientX - rect.left}px`)
                    e.currentTarget.style.setProperty('--spot-y', `${e.clientY - rect.top}px`)
                  }}
                  sx={{
                    position: 'relative',
                    borderRadius: 3,
                    borderColor: 'divider',
                    bgcolor: 'background.paper',
                    transition: 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease, border-color 0.2s ease',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                    viewTransitionName: morphingLayout ? toViewTransitionId('catalog-item', rawId) : 'none',
                    '&::after': {
                      content: '""',
                      position: 'absolute',
                      inset: 0,
                      pointerEvents: 'none',
                      opacity: 0,
                      transition: 'opacity 220ms ease',
                      background: (theme) =>
                        theme.palette.mode === 'dark'
                          ? 'radial-gradient(260px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(59, 130, 246, 0.12), transparent 70%)'
                          : 'radial-gradient(260px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(11, 79, 150, 0.08), transparent 70%)',
                    },
                    '&:hover': {
                      transform: 'translateY(-3px)',
                      boxShadow: '0 8px 20px rgba(0, 0, 0, 0.12)',
                      borderColor: 'primary.main',
                      '&::after': { opacity: 1 },
                    },
                  }}
                >
                  <CardActionArea
                    onClick={() => openComponentDetail(component, rawId)}
                    sx={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'stretch',
                      height: '100%',
                      p: 0,
                    }}
                  >
                    {/* Khu vực ảnh linh kiện (Image box) */}
                    <Box
                      sx={{
                        width: '100%',
                        height: { xs: 150, sm: 180, md: 200 },
                        bgcolor: (theme) => (theme.palette.mode === 'dark' ? '#121215' : '#F8FAFC'),
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        p: 1.5,
                        position: 'relative',
                        borderBottom: '1px solid',
                        borderColor: 'divider',
                        viewTransitionName: morphingLayout ? toViewTransitionId('catalog-thumb', rawId) : 'none',
                      }}
                    >
                      {imgUrl ? (
                        <Box
                          component="img"
                          src={imgUrl}
                          alt={component.componentName}
                          loading="lazy"
                          sx={{
                            maxWidth: '100%',
                            maxHeight: '100%',
                            objectFit: 'contain',
                            borderRadius: 1.5,
                            transition: 'transform 0.2s ease',
                            animation: 'skImageReveal 320ms cubic-bezier(0.22, 1, 0.36, 1) both',
                          }}
                        />
                      ) : (
                        // Placeholder icon máy ảnh khi chưa có ảnh (Đúng theo hình 2)
                        <Box
                          sx={{
                            width: '100%',
                            height: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            bgcolor: 'action.hover',
                            borderRadius: 2,
                            color: '#cbd5e1',
                          }}
                        >
                          <CameraIcon sx={{ fontSize: { xs: 36, sm: 44 } }} />
                        </Box>
                      )}
                    </Box>

                    {/* Thông tin linh kiện */}
                    <CardContent sx={{ p: { xs: 1.5, sm: 2 }, flex: 1, display: 'flex', flexDirection: 'column' }}>
                      <Typography
                        sx={{
                          fontWeight: 700,
                          fontSize: { xs: 13.5, sm: 14.5 },
                          color: 'text.primary',
                          lineHeight: 1.35,
                          mb: 0.75,
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                          minHeight: 38,
                        }}
                      >
                        {component.componentName}
                      </Typography>

                      {/* Dòng trạng thái tồn kho: Dấu chấm xanh + Còn x cái (Đúng theo hình 2) */}
                      {!hideStock && (
                      <Box sx={{ mt: 'auto', display: 'flex', alignItems: 'center' }}>
                        <Box
                          component="span"
                          sx={{
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            bgcolor: isAvailable ? '#10b981' : '#94a3b8',
                            display: 'inline-block',
                            mr: 0.75,
                            flexShrink: 0,
                          }}
                        />
                        <Typography
                          sx={{
                            fontSize: 13,
                            fontWeight: 500,
                            color: isAvailable ? '#475569' : '#94a3b8',
                          }}
                        >
                          {isAvailable ? `Còn ${borrowableQty.toLocaleString('vi-VN')} ${unit}` : 'Hết hàng'}
                          {reservedQty > 0 ? ` · Giữ chỗ: ${reservedQty.toLocaleString('vi-VN')}` : ''}
                        </Typography>
                      </Box>
                      )}
                    </CardContent>
                  </CardActionArea>
                </Card>
              )
            })}
          </Box>
          {sortedComponents.length > rowsPerPage && (
            <Paper variant="outlined" sx={{ mt: 2, borderRadius: 2.5, borderColor: 'divider' }}>
              <TablePagination
                component="div"
                count={sortedComponents.length}
                page={Math.min(page, Math.max(0, Math.ceil(sortedComponents.length / rowsPerPage) - 1))}
                onPageChange={(_, nextPage) => setPage(nextPage)}
                rowsPerPage={rowsPerPage}
                onRowsPerPageChange={(e) => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0) }}
                rowsPerPageOptions={[12, 24, 48]}
                labelRowsPerPage="Hiển thị:"
                labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
              />
            </Paper>
          )}
          </>
        )}

        {/* Trạng thái không tìm thấy kết quả */}
        {!loading && !error && filteredComponents.length === 0 && (
          <Box sx={{ py: 8, textAlign: 'center', bgcolor: 'background.paper', borderRadius: 3, border: '1px solid', borderColor: 'divider' }}>
            <Typography variant="body1" sx={{ color: '#475569', fontWeight: 600, mb: 1 }}>
              Không tìm thấy linh kiện nào
            </Typography>
            <Typography variant="body2" sx={{ color: '#94a3b8', mb: 2 }}>
              Thử tìm kiếm với từ khóa khác hoặc chuyển sang danh mục &quot;Tất cả&quot;.
            </Typography>
            <Button
              variant="outlined"
              size="small"
              onClick={() => {
                setSearch('')
                setSelectedCategory('')
              }}
              sx={{ textTransform: 'none', borderRadius: '9999px' }}
            >
              Xem tất cả linh kiện
            </Button>
          </Box>
        )}
      </Box>
    </PortalLayout>
  )
}
