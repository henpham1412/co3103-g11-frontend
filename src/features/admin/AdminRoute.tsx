import { Button, Spin } from 'antd'
import { Link, Outlet } from 'react-router-dom'
import WorkspaceAccessNotice from '@/components/layout/WorkspaceAccessNotice'
import { AdminAccessProvider } from './access/AdminAccessProvider'
import { useAdminAccess } from './access/AdminAccessContext'

export default function AdminRoute() {
  return <AdminAccessProvider><AdminAccessGate /></AdminAccessProvider>
}

function AdminAccessGate() {
  const { access, recheck } = useAdminAccess()
  if (access === 'checking') return <main><div role="status" aria-label="Checking administrator access"><Spin /></div></main>
  if (access === 'denied') return <WorkspaceAccessNotice type="warning" title="Administrator access is not available"
    description="The LMS has not granted active administrator access to this account."
  ><Link to="/">Back to overview</Link></WorkspaceAccessNotice>
  if (access === 'error') return <WorkspaceAccessNotice type="error" title="Could not verify administrator access"
    description="Please try again before opening the administrator workspace."
  ><Button onClick={recheck}>Retry</Button></WorkspaceAccessNotice>
  return <Outlet />
}
