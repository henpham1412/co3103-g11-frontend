import { Alert, Button, Space, Spin } from 'antd'
import { Link, useInRouterContext } from 'react-router-dom'
import { useLmsAccess } from '@/features/auth/context/LmsAccessContext'

function SafeLink({ to, children, primary = false }: { to: string; children: string; primary?: boolean }) {
  const inRouter = useInRouterContext()
  const button = primary ? <Button type="primary">{children}</Button> : <Button>{children}</Button>
  if (!inRouter) {
    return <a href={to}>{children}</a>
  }
  return primary
    ? <Link to={to}>{button}</Link>
    : <Link to={to}>{children}</Link>
}

export default function LmsWorkspaceEntry() {
  const { access, provided, recheck } = useLmsAccess()
  if (!provided || access.status === 'idle') return null

  if (access.status === 'loading') {
    return (
      <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12 }}>
        <Spin size="small" />
        <span>Checking LMS workspace access…</span>
      </div>
    )
  }

  if (access.status === 'active') {
    if (access.role === 'STUDENT') {
      return (
        <Space wrap style={{ marginTop: 12 }}>
          <SafeLink to="/dashboard" primary>Open Student Workspace</SafeLink>
          <SafeLink to="/classes">Class Catalog</SafeLink>
          <SafeLink to="/assessment-history">Assessment History</SafeLink>
        </Space>
      )
    }
    if (access.role === 'TUTOR') {
      return (
        <Space wrap style={{ marginTop: 12 }}>
          <SafeLink to="/tutor/dashboard" primary>Open Tutor Workspace</SafeLink>
          <SafeLink to="/tutor/classes">Manage Classes</SafeLink>
        </Space>
      )
    }
    if (access.role === 'ADMINISTRATOR') {
      return (
        <Space wrap style={{ marginTop: 12 }}>
          <SafeLink to="/admin" primary>Administrator workspace</SafeLink>
        </Space>
      )
    }
  }

  if (access.status === 'suspended') {
    return (
      <Alert
        style={{ marginTop: 12 }}
        type="error"
        showIcon
        title="LMS workspace access is suspended"
        description="You signed in to Central Identity, but your local LMS access is currently suspended. Contact an administrator if you need assistance."
      />
    )
  }

  if (access.status === 'unprovisioned') {
    return (
      <Alert
        style={{ marginTop: 12 }}
        type="warning"
        showIcon
        title="LMS access is not provisioned"
        description="Your Central Identity account does not yet have an active LMS role provisioned on this instance. Contact an administrator to request LMS access."
      />
    )
  }

  if (access.status !== 'error') return null

  return (
    <div role="status" style={{ marginTop: 12 }}>
      <Alert
        type="error"
        showIcon
        title="Could not verify LMS workspace access"
        description={access.message}
        action={<Button size="small" onClick={recheck}>Retry</Button>}
      />
    </div>
  )
}
