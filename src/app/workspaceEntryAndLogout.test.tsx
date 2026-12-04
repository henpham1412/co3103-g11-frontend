import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfigProvider } from 'antd'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { lmsClient } from '@/api/lmsClient'
import { tokenStorage } from '@/features/auth/services/tokenStorage'
import AuthTestMotion from '@/test/AuthTestMotion'
import { authSession, validUser } from '@/test/fixtures/auth'
import { wireCurrentUser, wireLoginResponse } from '@/test/fixtures/authWire'
import { identityApiUrl, server } from '@/test/server'
import AppProviders from './providers'
import { router as appRouter } from './router'

const lmsBase = lmsClient.defaults.baseURL?.replace(/\/$/, '') ?? 'http://localhost:8081/api/v1'
const uiReady = { timeout: 5000 }

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

function mountAt(initialPath: string) {
  const memoryRouter = createMemoryRouter(appRouter.routes, { initialEntries: [initialPath] })
  const view = render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <AppProviders>
        <AuthTestMotion>
          <RouterProvider router={memoryRouter} />
        </AuthTestMotion>
      </AppProviders>
    </ConfigProvider>,
  )
  return {
    router: memoryRouter,
    close: () => {
      view.unmount()
      memoryRouter.dispose()
    },
  }
}

describe('Workstream A — Role-aware LMS entry, Student Dashboard, and logout hygiene (F01, F07, F08)', () => {
  it('shows active Student workspace entry and renders the real Student Dashboard with enrolled, pending, empty, and archived classes', async () => {
    tokenStorage.saveSession(authSession())
    server.use(
      http.get(`${lmsBase}/me/access`, () =>
        HttpResponse.json({ user_id: validUser.userId, provisioned: true, access_status: 'ACTIVE', lms_role: 'STUDENT' })),
      http.get(`${lmsBase}/me/assessment-history`, ({ request }) => {
        expect(new URL(request.url).searchParams.get('size')).toBe('1')
        return HttpResponse.json({ items: [], page: 1, size: 1, total_items: 0, total_pages: 0 })
      }),
      http.get(`${lmsBase}/me/classes`, () =>
        HttpResponse.json({
          items: [
            {
              class_id: 'class-demo',
              class_code: 'DEMO101',
              title: 'Java Fundamentals',
              class_status: 'ACTIVE',
              membership_status: 'ACTIVE',
              tutor: { user_id: 'tutor-1', full_name: 'Alice Tutor' },
              progress: { completed_lessons: 2, eligible_lessons: 3, progress_percentage: 67, status: 'IN_PROGRESS' },
            },
            {
              class_id: 'class-fresh',
              class_code: 'FRESH201',
              title: 'Web Basics',
              class_status: 'ACTIVE',
              membership_status: 'ACTIVE',
              tutor: { user_id: 'tutor-2', full_name: 'Bob Tutor' },
              progress: { completed_lessons: 0, eligible_lessons: 0, progress_percentage: 0, status: 'IN_PROGRESS' },
            },
            {
              class_id: 'class-pending',
              class_code: 'PEND301',
              title: 'Algorithms',
              class_status: 'ACTIVE',
              membership_status: 'PENDING',
              tutor: { user_id: 'tutor-2', full_name: 'Bob Tutor' },
              progress: null,
            },
            {
              class_id: 'class-arch',
              class_code: 'ARCH001',
              title: 'Legacy Course',
              class_status: 'ARCHIVED',
              membership_status: 'ACTIVE',
              tutor: { user_id: 'tutor-1', full_name: 'Alice Tutor' },
              progress: { completed_lessons: 1, eligible_lessons: 1, progress_percentage: 100, status: 'COMPLETED' },
            },
          ],
          page: 1,
          size: 12,
          total_items: 4,
          total_pages: 1,
        })),
    )

    const user = userEvent.setup()
    const mounted = mountAt('/')
    try {
      const openStudent = await screen.findByRole('link', { name: 'Open Student Workspace' }, uiReady)
      expect(openStudent).toHaveAttribute('href', '/dashboard')
      expect(within(openStudent).queryByRole('button')).not.toBeInTheDocument()
      openStudent.focus()
      await user.keyboard('{Enter}')

      expect(await screen.findByRole('heading', { name: 'My learning' }, uiReady)).toBeInTheDocument()
      expect(await screen.findByRole('link', { name: 'Java Fundamentals' }, uiReady)).toBeInTheDocument()
      expect(screen.getByText('2 of 3 lessons complete')).toBeInTheDocument()
      expect(screen.getByText('No published lessons yet')).toBeInTheDocument()
      expect(screen.queryByText('0 of 0 lessons complete')).not.toBeInTheDocument()
      const historyMetric = screen.getByText('Assessment records').closest('article')!
      expect(await within(historyMetric).findByText('0', { selector: '.polish-sr' }, uiReady)).toBeInTheDocument()
      expect(screen.getByText('Pending approval')).toBeInTheDocument()
      expect(screen.getByText('Archived')).toBeInTheDocument()
      expect(screen.getAllByRole('link', { name: /Assessment History/i }).length).toBeGreaterThan(0)
    } finally {
      mounted.close()
    }
  })

  it('blocks suspended users from Student workspace with a clear suspended state and no catalog warnings', async () => {
    tokenStorage.saveSession(authSession())
    let catalogCalled = false
    server.use(
      http.get(`${lmsBase}/me/access`, () =>
        HttpResponse.json({ user_id: validUser.userId, provisioned: true, access_status: 'SUSPENDED', lms_role: null })),
      http.get(`${lmsBase}/classes`, () => {
        catalogCalled = true
        return HttpResponse.json({ code: 'FORBIDDEN', message: 'Forbidden', details: [] }, { status: 403 })
      }),
    )

    const mounted = mountAt('/classes')
    try {
      expect(await screen.findByText('LMS account suspended', {}, uiReady)).toBeInTheDocument()
      expect(catalogCalled).toBe(false)
      expect(screen.queryByText(/Class Catalog/i)).not.toBeInTheDocument()
    } finally {
      mounted.close()
    }
  })

  it.each([
    ['SUSPENDED', 'LMS workspace access is suspended'],
    ['UNPROVISIONED', 'LMS access is not provisioned'],
    ['UNAVAILABLE', 'Could not verify LMS workspace access'],
  ])('shows verified overview access state and keeps profile management for %s', async (status, notice) => {
    tokenStorage.saveSession(authSession())
    server.use(
      http.get(`${lmsBase}/me/access`, () =>
        status === 'UNAVAILABLE'
          ? HttpResponse.json({ code: 'UNAVAILABLE', message: 'Try again', details: [] }, { status: 503 })
          : HttpResponse.json({ user_id: validUser.userId, provisioned: status === 'SUSPENDED', access_status: status, lms_role: null })),
    )

    const mounted = mountAt('/')
    try {
      expect(await screen.findByText(notice, {}, uiReady)).toBeInTheDocument()
      expect(screen.getByText('You are signed in to Central Identity.')).toBeVisible()
      expect(screen.queryByText(/learning workspace is ready/i)).not.toBeInTheDocument()
      expect(screen.queryByRole('link', { name: /Open Student Workspace|Open Tutor Workspace|Administrator workspace/i })).not.toBeInTheDocument()
      expect(within(screen.getByRole('link', { name: 'G11 LMS home' })).getByText('G11 LMS')).toBeVisible()
      expect(screen.getByRole('link', { name: 'G11 LMS home' }).querySelector('img')).toHaveAttribute('alt', '')
      await userEvent.setup().click(screen.getByRole('button', { name: 'My profile' }))
      expect(await screen.findByRole('link', { name: 'Account Profile' })).toHaveAttribute('href', '/profile')
    } finally {
      mounted.close()
    }
  })

  it('signs out from the Student workspace with its navigation open', async () => {
    tokenStorage.saveSession(authSession())
    sessionStorage.setItem('quiz-attempt:act-1', 'attempt-stale')
    server.use(
      http.get(`${lmsBase}/me/assessment-history`, () =>
        HttpResponse.json({ items: [], page: 1, size: 1, total_items: 0, total_pages: 0 })),
    )

    const user = userEvent.setup()
    const mounted = mountAt('/dashboard')
    try {
      const menu = await screen.findByRole('button', { name: 'Menu' }, uiReady)
      await user.click(menu)
      expect(menu).toHaveAttribute('aria-expanded', 'true')
      await user.click(screen.getByRole('button', { name: 'Sign out' }))
      await screen.findByRole('heading', { name: 'Sign In to G11 LMS' }, uiReady)
      expect(mounted.router.state.location.pathname).toBe('/login')
      expect(mounted.router.state.location.state).toBeNull()
      expect(tokenStorage.getSession()).toBeNull()
      expect(sessionStorage.getItem('quiz-attempt:act-1')).toBeNull()
    } finally {
      mounted.close()
    }
  })

  it('clears the previous protected route on explicit sign-out so the next account lands safely on overview (F08)', async () => {
    tokenStorage.saveSession(authSession())
    sessionStorage.setItem('quiz-attempt:act-1', 'attempt-stale')
    server.use(
      http.get(`${lmsBase}/me/access`, () =>
        HttpResponse.json({ user_id: validUser.userId, provisioned: true, access_status: 'ACTIVE', lms_role: 'TUTOR' })),
      http.get(`${lmsBase}/tutor/classes`, () =>
        HttpResponse.json({ items: [], page: 1, size: 1, total_items: 0, total_pages: 0 })),
      http.post(identityApiUrl('/auth/login'), () =>
        HttpResponse.json(wireLoginResponse())),
      http.get(identityApiUrl('/users/me'), () =>
        HttpResponse.json(wireCurrentUser)),
    )

    const user = userEvent.setup()
    const mounted = mountAt('/tutor/classes')
    try {
      const signOutButton = await screen.findByRole('button', { name: 'Sign out' }, uiReady)
      await user.click(signOutButton)
      await screen.findByRole('heading', { name: 'Sign In to G11 LMS' }, uiReady)
      await waitFor(() => expect(mounted.router.state.location.pathname).toBe('/login'))
      // Explicit sign-out must not preserve /tutor/classes in location.state.from
      expect(mounted.router.state.location.state).toBeNull()
      // Account-scoped quiz attempt storage must be cleared
      expect(sessionStorage.getItem('quiz-attempt:act-1')).toBeNull()
    } finally {
      mounted.close()
    }
  })
})
