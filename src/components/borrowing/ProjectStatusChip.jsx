import DotStatus from '../common/DotStatus'

export default function ProjectStatusChip({ status }) {
  switch (status) {
    case 'Submitted':
    case 'PendingApproval':
    case 'PendingLecturer':
    case 'Pending':
      return <DotStatus color="warning" label="Chờ GV duyệt" />
    case 'Approved':
      return <DotStatus color="success" label="Đã duyệt" />
    case 'Rejected':
      return <DotStatus color="error" label="Bị từ chối" />
    case 'Draft':
      return <DotStatus color="default" label="Bản nháp" />
    default:
      return <DotStatus color="info" label={status || 'Chờ GV duyệt'} />
  }
}
