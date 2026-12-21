import DotStatus from '../../components/common/DotStatus'

const labels = {
  Draft: 'Bản nháp',
  Submitted: 'Chờ GV duyệt',
  Rejected: 'Bị từ chối',
  Approved: 'Đã duyệt',
  Cancelled: 'Đã hủy',
}

const dotColors = {
  Draft: '#94a3b8',
  Submitted: '#d99b26',
  Rejected: '#ef4444',
  Approved: '#16a34a',
  Cancelled: '#94a3b8',
}

export default function ProjectStatus({ status, label }) {
  return (
    <DotStatus
      color={dotColors[status] || '#94a3b8'}
      label={label || labels[status] || status || 'Chưa xác định'}
    />
  )
}
