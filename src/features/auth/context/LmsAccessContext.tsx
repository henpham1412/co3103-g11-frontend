import { createContext, useContext } from 'react'
import type { LmsRole } from '../api/lmsAccessApi'

export type LmsAccessState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'active'; role: LmsRole }
  | { status: 'suspended' }
  | { status: 'unprovisioned' }
  | { status: 'error'; message: string }

export interface LmsAccessContextValue {
  access: LmsAccessState
  provided: boolean
  recheck(): void
}

export const LmsAccessContext = createContext<LmsAccessContextValue>({
  access: { status: 'idle' },
  provided: false,
  recheck: () => {},
})

export function useLmsAccess(): LmsAccessContextValue {
  return useContext(LmsAccessContext)
}
