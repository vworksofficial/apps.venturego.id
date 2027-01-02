import { redirect } from 'next/navigation'
import { AdminDashboard } from './admin-dashboard'
import { getStaffSession } from '@/lib/firebase-session'
import { loadAdminDashboardData } from '@/lib/admin-dashboard-data'

export const dynamic = 'force-dynamic'

export default async function AdminPage() {
  const staff = await getStaffSession()
  if (!staff) redirect('/')

  const data = await loadAdminDashboardData()

  return (
    <AdminDashboard
      applications={data.applications}
      email={staff.email ?? ''}
      payments={data.payments}
      paymentProofs={data.paymentProofs}
      todayIso={data.todayIso}
      vkbLedger={data.vkbLedger}
      vkbNeracaSnapshot={data.vkbNeracaSnapshot}
      vkbOther={data.vkbOther}
    />
  )
}
