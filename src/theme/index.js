import { createTheme } from '@mui/material/styles'

/**
 * Thang chuẩn hóa giao diện dùng chung (Bảng màu dịu mắt, Radius Scale, Border, Shadow) cho toàn bộ SmartLabKit.
 */
export const UI_TOKENS = {
  primary: '#245B8E',
  primaryDark: '#1B466E',
  primarySoft: '#E8F0F8',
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
        default: isDark ? '#19202E' : '#E4E8EE',
        paper: isDark ? '#1E2738' : '#F2F4F8',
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
    fontFamily: '"Roboto", "Helvetica", "Arial", sans-serif',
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
      styleOverrides: {
        paper: {
          borderRadius: UI_TOKENS.radius.card,
          border: `1px solid ${UI_TOKENS.borderColor}`,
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
        root: {
          borderRadius: UI_TOKENS.radius.chip,
          fontWeight: 600,
        },
        filledSuccess: {
          backgroundColor: '#E7F3EC',
          color: '#1F5E40',
          border: '1px solid #C3E0CE',
        },
        filledWarning: {
          backgroundColor: '#FDF3E2',
          color: '#8F5212',
          border: '1px solid #F2D7AD',
        },
        filledError: {
          backgroundColor: '#FBEAEA',
          color: '#9C3434',
          border: '1px solid #EFC5C5',
        },
        filledInfo: {
          backgroundColor: '#E8F0F8',
          color: '#1E4F7D',
          border: '1px solid #C6D9ED',
        },
        filledPrimary: {
          backgroundColor: '#E8F0F8',
          color: '#1E4F7D',
          border: '1px solid #C6D9ED',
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
        head: {
          backgroundColor: isDark ? '#242F44' : '#E9EDF3',
          color: isDark ? '#AEBBD4' : '#475569',
          fontWeight: 700,
          borderBottom: `1px solid ${borderColor}`,
        },
        body: {
          borderBottom: `1px solid ${isDark ? '#2A364E' : '#DDE3EC'}`,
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
    MuiTablePagination: {
      defaultProps: {
        labelRowsPerPage: 'Số dòng mỗi trang:',
        labelDisplayedRows: ({ from, to, count }) => `${from}–${to} / ${count !== -1 ? count : `hơn ${to}`}`,
        getItemAriaLabel: (type) =>
          ({ first: 'Trang đầu', last: 'Trang cuối', next: 'Trang sau', previous: 'Trang trước' })[type] || type,
      },
    },
    },
  })
}

export default createSmartLabTheme('light')
