import { Alert, Button, Space, Spin } from 'antd'
import { Link, Outlet } from 'react-router-dom'
import { useLmsAccess } from '@/features/auth/context/LmsAccessContext'
import { useAuth } from '@/hooks/useAuth'

export default function StudentRoute() {
  const { access, provided, recheck } = useLmsAccess()
  const { logout } = useAuth()

  if (!provided) {
    return <Outlet />
  }

  if (access.status === 'idle' || access.status === 'loading') {
    return (
      <main style={{ maxWidth: 720, margin: '48px auto', padding: '0 24px', textAlign: 'center' }}>
        <div role="status" aria-label="Checking LMS access">
          <Spin />
          <p style={{ marginTop: 12 }}>Checking LMS workspace access…</p>
        </div>
      </main>
    )
  }

  if (access.status === 'suspended') {
    return (
      <main style={{ maxWidth: 720, margin: '48px auto', padding: '0 24px' }}>
        <Alert
          type="error"
          showIcon
          title="LMS account suspended"
          description="Your Central Identity sign-in succeeded, but your local LMS access is suspended. Student workspaces are unavailable while this account is suspended."
          action={
            <Space>
              <Link to="/">Account overview</Link>
              <Link to="/profile">Account Profile</Link>
              <Button size="small" onClick={() => void logout('signed-out')}>Sign out</Button>
            </Space>
          }
        />
      </main>
    )
  }

  if (access.status === 'unprovisioned') {
    return (
      <main style={{ maxWidth: 720, margin: '48px auto', padding: '0 24px' }}>
        <Alert
          type="warning"
          showIcon
          title="LMS access is not provisioned"
          description="Your Central Identity account does not have an active LMS role on this instance yet. Contact an administrator to request LMS access."
          action={
            <Space>
              <Link to="/">Account overview</Link>
              <Link to="/profile">Account Profile</Link>
              <Button size="small" onClick={() => void logout('signed-out')}>Sign out</Button>
            </Space>
          }
        />
      </main>
    )
  }

  if (access.status === 'error') {
    return (
      <main style={{ maxWidth: 720, margin: '48px auto', padding: '0 24px' }}>
        <Alert
          type="error"
          showIcon
          title="Could not verify LMS access"
          description={access.message}
          action={
            <Space>
              <Button size="small" type="primary" onClick={recheck}>Retry</Button>
              <Link to="/">Account overview</Link>
            </Space>
          }
        />
      </main>
    )
  }

  if (access.role !== 'STUDENT') {
    const target = access.role === 'TUTOR'
      ? { to: '/tutor/dashboard', label: 'Open Tutor Workspace' }
      : { to: '/admin', label: 'Open Administrator Workspace' }
    return (
      <main style={{ maxWidth: 720, margin: '48px auto', padding: '0 24px' }}>
        <Alert
          type="warning"
          showIcon
          title="Student workspace is not available to your account"
          description="This route is reserved for accounts with the active Student LMS role."
          action={
            <Space>
              <Link to={target.to}>{target.label}</Link>
              <Link to="/">Account overview</Link>
            </Space>
          }
        />
      </main>
    )
  }

  return <Outlet />
}
