import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { centralIdentityClient } from '@/api/centralIdentityClient'
import { wireCurrentUser, wireLoginResponse, wireRegisteredUser } from './fixtures/authWire'
import { wireForgotAcknowledgment, wireResetAcknowledgment } from './fixtures/passwordRecoveryWire'
import { wireProfileAcknowledgment } from './fixtures/profileWire'
import { classProgress } from './fixtures/progress'
import { validUser } from './fixtures/auth'

export const identityApiUrl = (path: string) =>
  `${centralIdentityClient.defaults.baseURL?.replace(/\/$/, '')}${path}`

export const handlers = [
  // The default restored identity is an active Student, not an LMS Administrator.
  http.get('http://localhost:8081/api/v1/me/access', () =>
    HttpResponse.json({
      user_id: validUser.userId,
      provisioned: true,
      access_status: 'ACTIVE',
      lms_role: 'STUDENT',
    })),
  http.get(`http://localhost:8081/api/v1/admin/users/${validUser.userId}`, () =>
    HttpResponse.json({ code: 'FORBIDDEN', message: 'Access denied', details: [] }, { status: 403 })),
  http.get('http://localhost:8081/api/v1/me/classes', () =>
    HttpResponse.json({
      items: [],
      page: 1,
      size: 100,
      total_items: 0,
      total_pages: 0,
    })),
  http.get('http://localhost:8081/api/v1/classes/:classId', ({ params }) =>
    HttpResponse.json({
      class_id: String(params.classId),
      class_code: 'CLS-101',
      title: 'Sample Class',
      description: 'Sample class description',
      prerequisites_description: null,
      thumbnail_url: null,
      enrollment_policy: 'OPEN',
      status: 'ACTIVE',
      tutor: { user_id: 'tutor-1', full_name: 'Sample Tutor' },
      active_member_count: 1,
      max_capacity: 30,
    })),
  http.get('http://localhost:8081/api/v1/classes/:classId/progress', ({ params }) => HttpResponse.json(classProgress(String(params.classId)))),
  http.put('http://localhost:8081/api/v1/classes/:classId/last-visit', () => HttpResponse.json({})),
  http.patch(identityApiUrl('/users/me'), () => HttpResponse.json(wireProfileAcknowledgment)),
  http.post(identityApiUrl('/auth/forgot-password'), () => HttpResponse.json(wireForgotAcknowledgment)),
  http.post(identityApiUrl('/auth/reset-password'), () => HttpResponse.json(wireResetAcknowledgment)),
  http.post(identityApiUrl('/auth/register'), () => HttpResponse.json(wireRegisteredUser, { status: 201 })),
  http.post(identityApiUrl('/auth/login'), () => HttpResponse.json(wireLoginResponse())),
  http.get(identityApiUrl('/users/me'), () => HttpResponse.json(wireCurrentUser)),
]

export const server = setupServer(...handlers)

// A rejected request can be caught by application code. Record it separately
// so an accidental missing handler still fails the test in afterEach.
export const unhandledRequests: string[] = []
server.events.on('request:unhandled', ({ request }) => {
  unhandledRequests.push(`${request.method} ${new URL(request.url).pathname}`)
})
