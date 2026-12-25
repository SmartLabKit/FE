import { useEffect, useRef, useState } from 'react'
import { IconButton, InputAdornment, TextField } from '@mui/material'
import { CalendarTodayOutlined as CalendarIcon } from '@mui/icons-material'

function isoToDisplay(iso) {
  if (!iso || typeof iso !== 'string') return ''
  const match = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return ''
  return `${match[3]}/${match[2]}/${match[1]}`
}

function displayToIso(text) {
  const trimmed = String(text || '').trim()
  if (!trimmed) return ''
  const match = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (!match) return null
  const day = Number(match[1])
  const month = Number(match[2])
  const year = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) return null
  const date = new Date(year, month - 1, day)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/**
 * Drop-in replacement cho <TextField type="date" />:
 * - Luôn hiển thị định dạng ngày Việt Nam DD/MM/YYYY trên mọi trình duyệt/OS.
 * - Giữ nguyên value & onChange chuẩn ISO YYYY-MM-DD (không ảnh hưởng Backend).
 * - Bấm icon lịch để mở bảng chọn ngày native, hoặc gõ trực tiếp DD/MM/YYYY.
 */
export default function VietnameseDateField({
  value = '',
  onChange,
  disabled = false,
  min,
  max,
  slotProps,
  inputProps,
  InputLabelProps,
  InputProps,
  placeholder = 'dd/mm/yyyy',
  ...rest
}) {
  const nativeRef = useRef(null)
  const [text, setText] = useState(() => isoToDisplay(value))
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    if (!focused) {
      setText(isoToDisplay(value))
    }
  }, [value, focused])

  const htmlInputProps = slotProps?.htmlInput || inputProps || {}
  const resolvedMin = min ?? htmlInputProps.min
  const resolvedMax = max ?? htmlInputProps.max

  const emitIso = (nextIso) => {
    onChange?.({ target: { value: nextIso } })
  }

  const openPicker = () => {
    if (disabled) return
    const el = nativeRef.current
    if (!el) return
    try {
      if (typeof el.showPicker === 'function') {
        el.showPicker()
      } else {
        el.focus()
        el.click()
      }
    } catch {
      el.focus()
      el.click()
    }
  }

  const handleTextChange = (e) => {
    const raw = e.target.value
    setText(raw)
    const trimmed = raw.trim()
    if (!trimmed) {
      emitIso('')
      return
    }
    const iso = displayToIso(trimmed)
    if (iso) {
      if (resolvedMin && iso < resolvedMin) return
      if (resolvedMax && iso > resolvedMax) return
      emitIso(iso)
    }
  }

  const handleBlur = (e) => {
    setFocused(false)
    const trimmed = text.trim()
    if (!trimmed) {
      if (value) emitIso('')
      setText('')
    } else {
      const iso = displayToIso(trimmed)
      if (iso && (!resolvedMin || iso >= resolvedMin) && (!resolvedMax || iso <= resolvedMax)) {
        if (iso !== value) emitIso(iso)
        setText(isoToDisplay(iso))
      } else {
        setText(isoToDisplay(value))
      }
    }
    rest.onBlur?.(e)
  }

  return (
    <TextField
      {...rest}
      type="text"
      disabled={disabled}
      placeholder={placeholder}
      value={text}
      onFocus={(e) => {
        setFocused(true)
        rest.onFocus?.(e)
      }}
      onBlur={handleBlur}
      onChange={handleTextChange}
      slotProps={{
        ...slotProps,
        inputLabel: {
          shrink: true,
          ...(InputLabelProps || {}),
          ...(slotProps?.inputLabel || {}),
        },
        htmlInput: {
          inputMode: 'numeric',
          maxLength: 10,
        },
        input: {
          ...(InputProps || {}),
          ...(slotProps?.input || {}),
          endAdornment: (
            <InputAdornment position="end" sx={{ position: 'relative', mr: -0.5 }}>
              <IconButton
                size="small"
                edge="end"
                disabled={disabled}
                tabIndex={-1}
                aria-label="Chọn ngày"
                onClick={openPicker}
                sx={{ color: 'text.secondary', p: 0.5 }}
              >
                <CalendarIcon sx={{ fontSize: 16 }} />
              </IconButton>
              <input
                ref={nativeRef}
                type="date"
                tabIndex={-1}
                aria-hidden="true"
                disabled={disabled}
                value={value || ''}
                min={resolvedMin}
                max={resolvedMax}
                onChange={(e) => {
                  const nextIso = e.target.value
                  setText(isoToDisplay(nextIso))
                  emitIso(nextIso)
                }}
                style={{
                  position: 'absolute',
                  inset: 0,
                  opacity: 0,
                  width: 0,
                  height: 0,
                  pointerEvents: 'none',
                }}
              />
            </InputAdornment>
          ),
        },
      }}
    />
  )
}
