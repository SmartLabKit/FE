import DotStatus from './DotStatus'

/** Trạng thái tài khoản: đã kích hoạt (xanh), chờ kích hoạt (vàng), đã khóa (đỏ). */
export default function AccountStatusChip({ account }) {
  if (account.isActive) return <DotStatus color="success" label="Đã kích hoạt" />
  if (account.activationPending) return <DotStatus color="warning" label="Chờ kích hoạt" />
  return <DotStatus color="error" label="Đã khóa" />
}
