import type { ReactNode } from 'react'
import { Alert } from 'antd'
import './workspace-access-notice.css'

type WorkspaceAccessNoticeProps = {
  type: 'error' | 'warning'
  title: string
  description: string
  children: ReactNode
}

export default function WorkspaceAccessNotice({ type, title, description, children }: WorkspaceAccessNoticeProps) {
  return (
    <main className="workspace-access-notice">
      <Alert
        type={type}
        showIcon
        title={title}
        description={description}
        className="workspace-access-notice__alert"
        classNames={{
          icon: 'workspace-access-notice__icon',
          section: 'workspace-access-notice__message',
          actions: 'workspace-access-notice__action-slot',
        }}
        action={<div className="workspace-access-notice__actions">{children}</div>}
      />
    </main>
  )
}
