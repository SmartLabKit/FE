import { createTheme } from '@mui/material/styles'
import DualSortIcon from '../components/common/DualSortIcon'
import OriginZoomTransition from '../components/common/OriginZoomTransition'

/**
 * Thang chuẩn hóa giao diện dùng chung (Bảng màu dịu mắt, Radius Scale, Border, Shadow) cho toàn bộ SmartLabKit.
 */
export const UI_TOKENS = {
  primary: '#0B4F96',
  primaryDark: '#083A70',
  primarySoft: 'rgba(11, 79, 150, 0.08)',
  borderColor: '#CBD5E1',
  borderDashedColor: '#CBD5E1',
  brand: {
    base: '#0B4F96',
    light: {
      primary: '#0B4F96',
      hover: '#083A70',
      tint: 'rgba(11, 79, 150, 0.08)',
      button: '#0B4F96',
      buttonHover: '#083A70',
      chart: '#0B4F96',
    },
    dark: {
      primary: '#60A5FA',
      hover: '#93C5FD',
      tint: 'rgba(59, 130, 246, 0.12)',
      button: '#2563EB',
      buttonHover: '#3B82F6',
      chart: '#3B82F6',
    },
  },
  surfaces: {
    light: {
      sidebar: '#FFFFFF',
      main: '#F8FAFC',
      card: '#FFFFFF',
      input: '#F8FAFC',
      border: '#E2E8F0',
      borderHover: '#CBD5E1',
      textPrimary: '#0F172A',
      textSecondary: '#475569',
      textMuted: '#64748B',
    },
    dark: {
      sidebar: '#09090B',
      main: '#0F0F12',
      card: '#18181B',
      input: '#121215',
      border: 'rgba(255, 255, 255, 0.08)',
      borderHover: 'rgba(255, 255, 255, 0.18)',
      textPrimary: '#FAFAFA',
      textSecondary: '#A1A1AA',
      textMuted: '#71717A',
    },
  },
  radius: {
    card: 14,
    subPanel: 10,
    control: 9,
    chip: 8,
    pill: 9999,
  },
  shadow: {
    none: 'none',
    subtle: '0 1px 3px rgba(15, 23, 42, 0.08), 0 1px 2px rgba(15, 23, 42, 0.04)',
    popover: '0 6px 20px rgba(15, 23, 42, 0.07)',
  },
}

export function createSmartLabTheme(mode = 'light') {
  const isDark = mode === 'dark'
  const surface = isDark ? UI_TOKENS.surfaces.dark : UI_TOKENS.surfaces.light
  const brand = isDark ? UI_TOKENS.brand.dark : UI_TOKENS.brand.light
  const borderColor = surface.border
  const borderHoverColor = surface.borderHover
  const popoverShadow = isDark
    ? '0 16px 40px rgba(0, 0, 0, 0.55)'
    : UI_TOKENS.shadow.popover

  return createTheme({
    palette: {
      mode,
      primary: {
        main: brand.primary,
        dark: brand.hover,
        light: brand.tint,
        contrastText: isDark ? '#09090B' : '#FFFFFF',
      },
      success: { main: isDark ? '#4ADE80' : '#15803D' },
      warning: { main: isDark ? '#FBBF24' : '#B45309' },
      error: {
        main: isDark ? '#F87171' : '#DC2626',
        dark: '#B91C1C',
        contrastText: '#FFFFFF',
      },
      info: { main: isDark ? '#60A5FA' : '#0B4F96' },
      background: {
        default: surface.main,
        paper: surface.card,
      },
      text: {
        primary: surface.textPrimary,
        secondary: surface.textSecondary,
        disabled: surface.textMuted,
      },
      action: isDark
        ? {
            hover: 'rgba(255, 255, 255, 0.05)',
            selected: brand.tint,
            disabled: '#71717A',
            disabledBackground: 'rgba(255, 255, 255, 0.06)',
          }
        : {
            hover: 'rgba(15, 23, 42, 0.04)',
            selected: brand.tint,
            disabled: '#94A3B8',
            disabledBackground: '#E2E8F0',
          },
      divider: borderColor,
    },
  shape: {
    borderRadius: UI_TOKENS.radius.control,
  },
  // Một font (Roboto, tải trong index.html) và 7 cỡ chữ: 11 · 12 · 13 · 14 · 16 · 20 · 24
  typography: {
    fontFamily: '"Lexend", "Inter", "Helvetica", "Arial", sans-serif',
    h3: { fontSize: '1.5rem' },
    h4: { fontSize: '1.5rem' },
    h5: { fontSize: '1.25rem' },
    h6: { fontSize: '1rem' },
    subtitle1: { fontSize: '0.875rem' },
    subtitle2: { fontSize: '0.8125rem' },
    body1: { fontSize: '0.875rem' },
    body2: { fontSize: '0.8125rem' },
    caption: { fontSize: '0.75rem' },
  },
  components: {
    MuiPaper: {
      defaultProps: {
        elevation: 0,
      },
      styleOverrides: {
        root: {
          borderRadius: UI_TOKENS.radius.card,
          backgroundImage: 'none',
        },
        outlined: {
          border: `1px solid ${borderColor}`,
          boxShadow: isDark ? UI_TOKENS.shadow.none : UI_TOKENS.shadow.subtle,
        },
        elevation1: {
          border: `1px solid ${borderColor}`,
          boxShadow: isDark ? UI_TOKENS.shadow.none : UI_TOKENS.shadow.subtle,
        },
      },
    },
    MuiCard: {
      defaultProps: {
        elevation: 0,
      },
      styleOverrides: {
        root: {
          borderRadius: UI_TOKENS.radius.card,
          border: `1px solid ${borderColor}`,
          boxShadow: isDark ? UI_TOKENS.shadow.none : UI_TOKENS.shadow.subtle,
        },
      },
    },
    MuiDialog: {
      defaultProps: {
        slots: {
          transition: OriginZoomTransition,
        },
        slotProps: {
          backdrop: {
            sx: {
              backgroundColor: isDark ? 'rgba(0, 0, 0, 0.68)' : 'rgba(15, 23, 42, 0.34)',
              backdropFilter: 'blur(5px)',
            },
          },
        },
      },
      styleOverrides: {
        paper: {
          borderRadius: UI_TOKENS.radius.card,
          border: `1px solid ${borderColor}`,
          boxShadow: popoverShadow,
        },
      },
    },
    MuiMenu: {
      styleOverrides: {
        paper: {
          borderRadius: UI_TOKENS.radius.subPanel,
          border: `1px solid ${borderColor}`,
          boxShadow: popoverShadow,
          maxHeight: 280,
          overflowY: 'auto',
        },
      },
    },
    MuiPopover: {
      styleOverrides: {
        paper: {
          borderRadius: UI_TOKENS.radius.subPanel,
          border: `1px solid ${borderColor}`,
          boxShadow: popoverShadow,
        },
      },
    },
    MuiAvatar: {
      styleOverrides: {
        colorDefault: {
          backgroundColor: brand.button,
          color: '#FFFFFF',
        },
      },
    },
    MuiBadge: {
      styleOverrides: {
        colorPrimary: {
          backgroundColor: brand.button,
          color: '#FFFFFF',
        },
      },
    },
    MuiButton: {
      defaultProps: {
        disableElevation: true,
      },
      styleOverrides: {
        root: {
          textTransform: 'none',
          borderRadius: UI_TOKENS.radius.control,
          boxShadow: UI_TOKENS.shadow.none,
          '&:hover': {
            boxShadow: UI_TOKENS.shadow.none,
          },
        },
        containedPrimary: {
          backgroundColor: brand.button,
          color: '#FFFFFF',
          '&:hover': {
            backgroundColor: brand.buttonHover,
          },
        },
        containedError: {
          backgroundColor: '#DC2626',
          color: '#FFFFFF',
          '&:hover': {
            backgroundColor: '#B91C1C',
          },
        },
        outlinedPrimary: {
          borderColor: isDark ? 'rgba(96, 165, 250, 0.4)' : 'rgba(11, 79, 150, 0.4)',
          color: brand.primary,
          '&:hover': {
            borderColor: brand.hover,
            color: brand.hover,
            backgroundColor: brand.tint,
          },
        },
        textPrimary: {
          color: brand.primary,
          '&:hover': {
            color: brand.hover,
            backgroundColor: brand.tint,
          },
        },
      },
    },
    MuiLink: {
      styleOverrides: {
        root: {
          color: brand.primary,
          '&:hover': {
            color: brand.hover,
          },
        },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          borderRadius: '50%',
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: UI_TOKENS.radius.control,
          backgroundColor: surface.input,
          '& .MuiOutlinedInput-notchedOutline': {
            borderColor,
          },
          '&:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: borderHoverColor,
          },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderColor: brand.primary,
          },
          '& input::placeholder, & textarea::placeholder': {
            color: surface.textMuted,
            opacity: 1,
          },
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: ({ ownerState }) => {
          const tones = isDark
            ? {
                success: { backgroundColor: 'rgba(34, 197, 94, 0.12)', color: '#86EFAC', border: '1px solid rgba(34, 197, 94, 0.28)' },
                warning: { backgroundColor: 'rgba(245, 158, 11, 0.12)', color: '#FCD34D', border: '1px solid rgba(245, 158, 11, 0.30)' },
                error: { backgroundColor: 'rgba(239, 68, 68, 0.12)', color: '#FCA5A5', border: '1px solid rgba(239, 68, 68, 0.28)' },
                info: { backgroundColor: 'rgba(59, 130, 246, 0.12)', color: '#93C5FD', border: '1px solid rgba(59, 130, 246, 0.28)' },
                primary: { backgroundColor: 'rgba(59, 130, 246, 0.12)', color: '#93C5FD', border: '1px solid rgba(59, 130, 246, 0.28)' },
                default: { backgroundColor: 'rgba(255, 255, 255, 0.06)', color: '#E4E4E7', border: '1px solid rgba(255, 255, 255, 0.12)' },
              }
            : {
                success: { backgroundColor: '#E7F3EC', color: '#1F5E40', border: '1px solid #C3E0CE' },
                warning: { backgroundColor: '#FDF3E2', color: '#8F5212', border: '1px solid #F2D7AD' },
                error: { backgroundColor: '#FBEAEA', color: '#9C3434', border: '1px solid #EFC5C5' },
                info: { backgroundColor: 'rgba(11, 79, 150, 0.08)', color: '#0B4F96', border: '1px solid rgba(11, 79, 150, 0.22)' },
                primary: { backgroundColor: 'rgba(11, 79, 150, 0.08)', color: '#0B4F96', border: '1px solid rgba(11, 79, 150, 0.22)' },
                default: { backgroundColor: '#F1F5F9', color: '#475569', border: '1px solid #CBD5E1' },
              }
          const tone = ownerState.variant !== 'outlined' ? tones[ownerState.color || 'default'] : null
          return {
            borderRadius: UI_TOKENS.radius.chip,
            fontWeight: 600,
            ...(tone || {}),
          }
        },
      },
    },
    MuiAlert: {
      defaultProps: { closeText: 'Đóng' },
      styleOverrides: {
        root: {
          borderRadius: UI_TOKENS.radius.subPanel,
        },
        standardSuccess: isDark
          ? { backgroundColor: 'rgba(34, 197, 94, 0.10)', color: '#BBF7D0', border: '1px solid rgba(34, 197, 94, 0.28)' }
          : { backgroundColor: '#EDF6F0', color: '#1F5E40', border: '1px solid #CBE4D4' },
        standardInfo: isDark
          ? { backgroundColor: 'rgba(59, 130, 246, 0.12)', color: '#BFDBFE', border: '1px solid rgba(59, 130, 246, 0.28)' }
          : { backgroundColor: 'rgba(11, 79, 150, 0.06)', color: '#0B4F96', border: '1px solid rgba(11, 79, 150, 0.2)' },
        standardWarning: isDark
          ? { backgroundColor: 'rgba(245, 158, 11, 0.10)', color: '#FDE68A', border: '1px solid rgba(245, 158, 11, 0.28)' }
          : { backgroundColor: '#FEF6E7', color: '#8F5212', border: '1px solid #F4DCB5' },
        standardError: isDark
          ? { backgroundColor: 'rgba(239, 68, 68, 0.10)', color: '#FECACA', border: '1px solid rgba(239, 68, 68, 0.28)' }
          : { backgroundColor: '#FDF0F0', color: '#9C3434', border: '1px solid #F0CACA' },
      },
    },
    MuiTabs: {
      styleOverrides: {
        indicator: {
          height: 2.5,
          borderRadius: 999,
          backgroundColor: brand.primary,
          transition: 'all 320ms cubic-bezier(0.22, 1, 0.36, 1)',
        },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          color: surface.textSecondary,
          '&.Mui-selected': {
            color: brand.primary,
          },
        },
      },
    },
    MuiDivider: {
      styleOverrides: {
        root: {
          borderColor,
        },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: {
          '&.Mui-selected': {
            backgroundColor: brand.tint,
            '&:hover': {
              backgroundColor: isDark ? 'rgba(59, 130, 246, 0.16)' : 'rgba(11, 79, 150, 0.10)',
            },
          },
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        sizeSmall: {
          padding: '8px 10px',
        },
        head: {
          backgroundColor: isDark ? '#141417' : '#F8FAFC',
          color: isDark ? '#A1A1AA' : '#64748B',
          fontWeight: 700,
          fontSize: '0.8125rem',
          borderBottom: `1px solid ${borderColor}`,
        },
        body: {
          borderBottom: `1px solid ${isDark ? 'rgba(255, 255, 255, 0.06)' : '#D8E0EB'}`,
        },
      },
    },
    MuiTableSortLabel: {
      defaultProps: {
        IconComponent: DualSortIcon,
      },
      styleOverrides: {
        root: {
          borderRadius: 6,
          padding: '2px 5px',
          margin: '-2px -5px',
          transition: 'background-color 140ms ease, color 140ms ease',
          '&:hover': {
            backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(15, 23, 42, 0.045)',
          },
          '&.Mui-active': {
            color: brand.primary,
          },
          '& .MuiTableSortLabel-icon': {
            transform: 'none !important',
            opacity: 0,
            width: 18,
            height: 18,
            minWidth: 18,
            marginLeft: 4,
            marginRight: 0,
            transition: 'opacity 140ms ease',
          },
          '&:hover .MuiTableSortLabel-icon, &:focus-visible .MuiTableSortLabel-icon': {
            opacity: 0.78,
          },
          '&.Mui-active .MuiTableSortLabel-icon': {
            opacity: 0,
            color: brand.primary,
          },
          '&.Mui-active:hover .MuiTableSortLabel-icon, &.Mui-active:focus-visible .MuiTableSortLabel-icon': {
            opacity: 1,
          },
          '&.Mui-active .MuiTableSortLabel-iconDirectionAsc .sort-chevron-down': {
            opacity: 0.24,
          },
          '&.Mui-active .MuiTableSortLabel-iconDirectionDesc .sort-chevron-up': {
            opacity: 0.24,
          },
        },
      },
    },
    MuiAutocomplete: {
      defaultProps: {
        openText: 'Mở danh sách',
        closeText: 'Đóng danh sách',
        clearText: 'Xóa',
        noOptionsText: 'Không có lựa chọn phù hợp',
        loadingText: 'Đang tải...',
      },
    },
    MuiTableContainer: {
      styleOverrides: {
        root: {
          maxWidth: '100%',
          overflowX: 'auto',
          WebkitOverflowScrolling: 'touch',
        },
      },
    },
    MuiTablePagination: {
      defaultProps: {
        labelRowsPerPage: 'Số dòng mỗi trang:',
        labelDisplayedRows: ({ from, to, count }) => `${from}–${to} / ${count !== -1 ? count : `hơn ${to}`}`,
        getItemAriaLabel: (type) =>
          ({ first: 'Trang đầu', last: 'Trang cuối', next: 'Trang sau', previous: 'Trang trước' })[type] || type,
      },
      styleOverrides: {
        toolbar: {
          flexWrap: 'wrap',
          rowGap: 4,
          paddingLeft: 12,
          paddingRight: 12,
        },
      },
    },
    },
  })
}

export default createSmartLabTheme('light')
