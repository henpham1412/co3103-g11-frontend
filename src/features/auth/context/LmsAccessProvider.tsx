import { useCallback, useEffect, useMemo, useState, type PropsWithChildren } from 'react'
import { normalizeApiError } from '@/api/apiError'
import { useAuth } from '@/hooks/useAuth'
import { getCurrentLmsAccess } from '../api/lmsAccessApi'
import { LmsAccessContext, type LmsAccessState } from './LmsAccessContext'

interface AccessCheckResult {
  key: string
  state: LmsAccessState
}

export function LmsAccessProvider({ children }: PropsWithChildren) {
  const { state } = useAuth()
  const [nonce, setNonce] = useState(0)
  const [result, setResult] = useState<AccessCheckResult | null>(null)

  const sessionKey = state.status === 'authenticated'
    ? `${state.session.sessionId}:${state.user.userId}:${nonce}`
    : null
  const userId = state.status === 'authenticated' ? state.user.userId : null

  useEffect(() => {
    if (!sessionKey || !userId) return
    const controller = new AbortController()
    let active = true

    getCurrentLmsAccess(userId, controller.signal)
      .then(projection => {
        if (!active || controller.signal.aborted) return
        if (projection.access_status === 'ACTIVE' && projection.lms_role) {
          setResult({ key: sessionKey, state: { status: 'active', role: projection.lms_role } })
        } else if (projection.access_status === 'SUSPENDED') {
          setResult({ key: sessionKey, state: { status: 'suspended' } })
        } else {
          setResult({ key: sessionKey, state: { status: 'unprovisioned' } })
        }
      })
      .catch((cause: unknown) => {
        if (!active || controller.signal.aborted) return
        const problem = normalizeApiError(cause, '/me/access')
        setResult({ key: sessionKey, state: { status: 'error', message: problem.message } })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [sessionKey, userId])

  const recheck = useCallback(() => {
    setNonce(value => value + 1)
  }, [])

  const access: LmsAccessState = useMemo(() => {
    if (!sessionKey) return { status: 'idle' }
    if (!result || result.key !== sessionKey) return { status: 'loading' }
    return result.state
  }, [result, sessionKey])

  const value = useMemo(() => ({ access, provided: true, recheck }), [access, recheck])

  return <LmsAccessContext.Provider value={value}>{children}</LmsAccessContext.Provider>
}
