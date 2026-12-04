import { ApiError } from '@/api/apiError'
import { lmsClient } from '@/api/lmsClient'
import { isRecord } from '@/utils/typeGuards'

export type LmsRole = 'STUDENT' | 'TUTOR' | 'ADMINISTRATOR'
export type LmsAccessStatus = 'ACTIVE' | 'SUSPENDED' | 'UNPROVISIONED'

export interface LmsAccessProjection {
  user_id: string
  provisioned: boolean
  access_status: LmsAccessStatus
  lms_role: LmsRole | null
}

const VALID_ROLES: readonly LmsRole[] = ['STUDENT', 'TUTOR', 'ADMINISTRATOR']
const VALID_STATUSES: readonly LmsAccessStatus[] = ['ACTIVE', 'SUSPENDED', 'UNPROVISIONED']

export async function getCurrentLmsAccess(
  expectedUserId: string,
  signal?: AbortSignal,
): Promise<LmsAccessProjection> {
  const response = await lmsClient.get<unknown>('/me/access', {
    signal,
    suppressLmsForbiddenMessage: true,
  })
  return decodeLmsAccess(response.data, expectedUserId)
}

export function decodeLmsAccess(raw: unknown, expectedUserId: string): LmsAccessProjection {
  if (!isRecord(raw)
    || typeof raw.user_id !== 'string'
    || raw.user_id.toLowerCase() !== expectedUserId.toLowerCase()
    || typeof raw.provisioned !== 'boolean'
    || typeof raw.access_status !== 'string'
    || !VALID_STATUSES.includes(raw.access_status as LmsAccessStatus)) {
    throw invalidAccessResponse()
  }

  const accessStatus = raw.access_status as LmsAccessStatus
  const role = raw.lms_role

  if (accessStatus === 'ACTIVE') {
    if (!raw.provisioned || typeof role !== 'string' || !VALID_ROLES.includes(role as LmsRole)) {
      throw invalidAccessResponse()
    }
    return {
      user_id: raw.user_id,
      provisioned: true,
      access_status: 'ACTIVE',
      lms_role: role as LmsRole,
    }
  }

  if (role !== null && role !== undefined) {
    throw invalidAccessResponse()
  }

  return {
    user_id: raw.user_id,
    provisioned: accessStatus === 'SUSPENDED' ? true : raw.provisioned,
    access_status: accessStatus,
    lms_role: null,
  }
}

function invalidAccessResponse(): ApiError {
  return new ApiError({
    status: 502,
    code: 'INVALID_LMS_ACCESS_RESPONSE',
    error: 'Invalid Response',
    message: 'The LMS returned an invalid access status response.',
    timestamp: new Date().toISOString(),
    path: '/me/access',
  })
}
