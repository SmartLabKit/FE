import { InfoOutlined as InfoIcon } from '@mui/icons-material'
import { Chip } from '@mui/material'

/** Nút bật/tắt chữ hướng dẫn dưới các ô nhập liệu để giao diện gọn mặc định. */
export default function FieldGuideToggle({ show, onToggle, sx }) {
  return (
    <Chip
      size="small"
      icon={<InfoIcon />}
      label={show ? 'Ẩn hướng dẫn' : 'Hướng dẫn'}
      variant={show ? 'filled' : 'outlined'}
      color={show ? 'primary' : 'default'}
      onClick={onToggle}
      sx={{ cursor: 'pointer', fontWeight: 600, fontSize: 11.5, ...sx }}
    />
  )
}
