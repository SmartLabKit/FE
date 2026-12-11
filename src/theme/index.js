import { createTheme } from '@mui/material/styles'

/**
 * Thang chuẩn hóa giao diện dùng chung (Radius Scale, Border, Shadow) cho toàn bộ SmartLabKit.
 */
export const UI_TOKENS = {
  primary: '#0B4F96',
  primaryDark: '#093F78',
  primarySoft: '#EFF6FF',
  borderColor: '#E2E8F0',
  borderDashedColor: '#CBD5E1',
  radius: {
    card: 16,
    subPanel: 12,
    control: 10,
    chip: 8,
    pill: 9999,
  },
  shadow: {
    none: 'none',
    subtle: '0 1px 2px rgba(15, 23, 42, 0.04)',
    popover: '0 4px 20px rgba(15, 23, 42, 0.08)',
  },
}

const theme = createTheme({
  palette: {
    primary: {
      main: UI_TOKENS.primary,
      dark: UI_TOKENS.primaryDark,
      light: UI_TOKENS.primarySoft,
    },
    divider: UI_TOKENS.borderColor,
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
        },
      },
    },
    MuiAlert: {
      defaultProps: { closeText: 'Đóng' },
      styleOverrides: {
        root: {
          borderRadius: UI_TOKENS.radius.subPanel,
        },
      },
    },
    MuiTab: {
      styleOverrides: { root: { textTransform: 'none' } },
    },
    MuiDivider: {
      styleOverrides: {
        root: {
          borderColor: UI_TOKENS.borderColor,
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

export default theme
