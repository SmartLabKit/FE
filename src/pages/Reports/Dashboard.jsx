import { useAuth } from '../../context/AuthContext'
import AdminDashboard from './AdminDashboard'
import InventoryManagerDashboard from './InventoryManagerDashboard'
import LabStaffDashboard from './LabStaffDashboard'
import LecturerDashboard from './LecturerDashboard'

export default function Dashboard() {
  const { hasRole } = useAuth()
  if (hasRole('Admin')) return <AdminDashboard />
  if (hasRole('InventoryManager')) return <InventoryManagerDashboard />
  if (hasRole('LabStaff')) return <LabStaffDashboard />
  return <LecturerDashboard />
}
