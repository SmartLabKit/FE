import { createTheme } from '@mui/material/styles'
import DualSortIcon from '../components/common/DualSortIcon'
import OriginZoomTransition from '../components/common/OriginZoomTransition'

/**
 * Thang chuẩn hóa giao diện dùng chung (Bảng màu dịu mắt, Radius Scale, Border, Shadow) cho toàn bộ SmartLabKit.
 */
export const UI_TOKENS = {
  primary: '#1F3A5F',
  primaryDark: '#162B47',
  primarySoft: '#EDF2F7',
  borderColor: '#E2E8F0',
  borderDashedColor: '#CBD5E1',
  radius: {
    card: 14,
    subPanel: 10,
    control: 9,
    chip: 8,
    pill: 9999,
  },
  shadow: {
    none: 'none',
    subtle: '0 1px 2px rgba(15, 23, 42, 0.03)',
    popover: '0 6px 20px rgba(15, 23, 42, 0.07)',
  },
}

export function createSmartLabTheme(mode = 'light') {
  const isDark = mode === 'dark'
  const borderColor = isDark ? '#2F3C56' : UI_TOKENS.borderColor

  return createTheme({
    palette: {
      mode,
      primary: {
        main: isDark ? '#5B95E0' : UI_TOKENS.primary,
        dark: isDark ? '#467EC8' : UI_TOKENS.primaryDark,
        light: isDark ? 'rgba(91, 149, 224, 0.14)' : UI_TOKENS.primarySoft,
      },
      success: { main: isDark ? '#4EA874' : '#2B6E50' },
      warning: { main: isDark ? '#D9A54C' : '#B46917' },
      error: { main: isDark ? '#D96B70' : '#B84444' },
      info: { main: isDark ? '#5B95E0' : '#2B649B' },
      background: {
        default: isDark ? '#19202E' : '#F4F6F9',
        paper: isDark ? '#1E2738' : '#FFFFFF',
      },
      text: {
        primary: isDark ? '#B5C2D9' : '#1E293B',
        secondary: isDark ? '#8291AE' : '#64748B',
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
          border: `1px solid ${UI_TOKENS.borderColor}`,
          boxShadow: UI_TOKENS.shadow.none,
        },
        elevation1: {
          border: `1px solid ${UI_TOKENS.borderColor}`,
          boxShadow: UI_TOKENS.shadow.subtle,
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
          border: `1px solid ${UI_TOKENS.borderColor}`,
          boxShadow: UI_TOKENS.shadow.none,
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
              backgroundColor: isDark ? 'rgba(9, 13, 22, 0.54)' : 'rgba(15, 23, 42, 0.34)',
              backdropFilter: 'blur(5px)',
            },
          },
        },
      },
      styleOverrides: {
        paper: {
          borderRadius: UI_TOKENS.radius.card,
          border: `1px solid ${borderColor}`,
          boxShadow: UI_TOKENS.shadow.popover,
        },
      },
    },
    MuiMenu: {
      styleOverrides: {
        paper: {
          borderRadius: UI_TOKENS.radius.subPanel,
          border: `1px solid ${UI_TOKENS.borderColor}`,
          boxShadow: UI_TOKENS.shadow.popover,
          maxHeight: 280,
          overflowY: 'auto',
        },
      },
    },
    MuiPopover: {
      styleOverrides: {
        paper: {
          borderRadius: UI_TOKENS.radius.subPanel,
          border: `1px solid ${UI_TOKENS.borderColor}`,
          boxShadow: UI_TOKENS.shadow.popover,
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
          '& .MuiOutlinedInput-notchedOutline': {
            borderColor: UI_TOKENS.borderColor,
          },
          '&:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: UI_TOKENS.borderDashedColor,
          },
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: ({ ownerState }) => {
          const tones = isDark
            ? {
                success: { backgroundColor: 'rgba(22, 163, 74, 0.14)', color: '#86efac', border: '1px solid rgba(22, 163, 74, 0.30)' },
                warning: { backgroundColor: 'rgba(217, 119, 6, 0.14)', color: '#fcd34d', border: '1px solid rgba(217, 119, 6, 0.32)' },
                error: { backgroundColor: 'rgba(220, 38, 38, 0.14)', color: '#fca5a5', border: '1px solid rgba(220, 38, 38, 0.30)' },
                info: { backgroundColor: 'rgba(59, 130, 246, 0.14)', color: '#93c5fd', border: '1px solid rgba(59, 130, 246, 0.30)' },
                primary: { backgroundColor: 'rgba(59, 130, 246, 0.14)', color: '#93c5fd', border: '1px solid rgba(59, 130, 246, 0.30)' },
                default: { backgroundColor: 'rgba(148, 163, 184, 0.12)', color: '#cbd5e1', border: '1px solid rgba(148, 163, 184, 0.25)' },
              }
            : {
                success: { backgroundColor: '#E7F3EC', color: '#1F5E40', border: '1px solid #C3E0CE' },
                warning: { backgroundColor: '#FDF3E2', color: '#8F5212', border: '1px solid #F2D7AD' },
                error: { backgroundColor: '#FBEAEA', color: '#9C3434', border: '1px solid #EFC5C5' },
                info: { backgroundColor: '#E8F0F8', color: '#1E4F7D', border: '1px solid #C6D9ED' },
                primary: { backgroundColor: '#E8F0F8', color: '#1E4F7D', border: '1px solid #C6D9ED' },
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
        standardSuccess: {
          backgroundColor: '#EDF6F0',
          color: '#1F5E40',
          border: '1px solid #CBE4D4',
        },
        standardInfo: {
          backgroundColor: '#EDF3F9',
          color: '#1E4F7D',
          border: '1px solid #CADCEF',
        },
        standardWarning: {
          backgroundColor: '#FEF6E7',
          color: '#8F5212',
          border: '1px solid #F4DCB5',
        },
        standardError: {
          backgroundColor: '#FDF0F0',
          color: '#9C3434',
          border: '1px solid #F0CACA',
        },
      },
    },
    MuiTabs: {
      styleOverrides: {
        indicator: {
          height: 2.5,
          borderRadius: 999,
          transition: 'all 320ms cubic-bezier(0.22, 1, 0.36, 1)',
        },
      },
    },
    MuiTab: {
      styleOverrides: { root: { textTransform: 'none' } },
    },
    MuiDivider: {
      styleOverrides: {
        root: {
          borderColor,
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        sizeSmall: {
          padding: '8px 10px',
        },
        head: {
          backgroundColor: isDark ? '#242F44' : '#F8FAFC',
          color: isDark ? '#AEBBD4' : '#64748B',
          fontWeight: 700,
          fontSize: '0.8125rem',
          borderBottom: `1px solid ${borderColor}`,
        },
        body: {
          borderBottom: `1px solid ${isDark ? '#2A364E' : '#F1F5F9'}`,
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
            backgroundColor: isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.045)',
          },
          '&.Mui-active': {
            color: isDark ? '#93C5FD' : '#1F3A5F',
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
            color: isDark ? '#93C5FD' : '#1F3A5F',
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
