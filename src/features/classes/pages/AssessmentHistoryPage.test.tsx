import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { HttpResponse, http } from 'msw'
import { beforeEach, expect, it, vi } from 'vitest'
import { server } from '@/test/server'
import AssessmentHistoryPage from './AssessmentHistoryPage'
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ state: { status: 'authenticated', user: { fullName: 'Student' } }, logout: vi.fn() }) }))
const endpoint = 'http://localhost:8081/api/v1/me/assessment-history'
function row(id: number, status = 'SUBMITTED', score: number | null = 50) { return { attempt_id: `attempt-${id}`, class_id: 'class-123', activity_id: 'activity-1', activity_title: `Quiz ${id}`, attempt_number: id, type: 'QUIZ', status, score, started_at: '2026-11-01T00:00:00Z', submitted_at: status === 'IN_PROGRESS' ? null : '2026-11-01T01:00:00Z', feedback: 'Review topic' } }
function show() { return render(<MemoryRouter><AssessmentHistoryPage /></MemoryRouter>) }
beforeEach(() => { server.use(http.get(endpoint, () => HttpResponse.json({ items: [], page: 1, size: 20, total_items: 0, total_pages: 0 }))) })
it('uses canonical statuses and distinguishes pending grades and actual zero scores', async () => {
  server.use(http.get(endpoint, () => HttpResponse.json({ items: [row(1, 'IN_PROGRESS', null), row(2, 'SUBMITTED', null), row(3, 'SUBMITTED', 0)], page: 1, size: 20, total_items: 3, total_pages: 1 })));
  show(); expect(await screen.findByText('In progress')).toBeInTheDocument();
  expect(screen.getByText('Submitted · awaiting grade')).toBeInTheDocument(); expect(screen.getByText('Submitted · graded')).toBeInTheDocument();
  expect(screen.getByText('0%')).toBeInTheDocument(); expect(screen.getAllByText('Review topic')).toHaveLength(3);
})
it('requests and renders later server pages instead of truncating history to twenty records', async () => {
  const requests: string[] = [];
  server.use(http.get(endpoint, ({ request }) => { const url = new URL(request.url); requests.push(url.search); const page = Number(url.searchParams.get('page')); return HttpResponse.json({ items: [row(page === 1 ? 1 : 21)], page, size: 20, total_items: 21, total_pages: 2 }) }));
  show(); await screen.findByText('Quiz 1'); fireEvent.click(screen.getByTitle('2'));
  expect(await screen.findByText('Quiz 21')).toBeInTheDocument(); expect(screen.queryByText('Quiz 1')).not.toBeInTheDocument();
  expect(requests).toEqual(['?page=1&size=20', '?page=2&size=20']);
})
it('renders empty history independently from errors and supports retry', async () => {
  server.use(http.get(endpoint, () => HttpResponse.json({ code: 'UNAVAILABLE', message: 'Please retry', details: [] }, { status: 503 })));
  show(); expect(await screen.findByText('Could not load assessment history')).toBeInTheDocument();
  expect(screen.queryByText('No assessment history on this page.')).not.toBeInTheDocument();
  server.use(http.get(endpoint, () => HttpResponse.json({ items: [], page: 1, size: 20, total_items: 0, total_pages: 0 })));
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(screen.getByText('No assessment history on this page.')).toBeInTheDocument());
})
it('offers recovery when a later page becomes empty', async () => {
  server.use(http.get(endpoint, ({ request }) => { const page = Number(new URL(request.url).searchParams.get('page')); return HttpResponse.json({ items: page === 1 ? [row(1)] : [], page, size: 20, total_items: page === 1 ? 21 : 1, total_pages: page === 1 ? 2 : 1 }) }));
  show(); await screen.findByText('Quiz 1'); fireEvent.click(screen.getByTitle('2')); await screen.findByText('No assessment history on this page.');
  fireEvent.click(screen.getByRole('button', { name: 'Back to first page' })); expect(await screen.findByText('Quiz 1')).toBeInTheDocument();
})

it('renders assignment history items with submission_id and assignment status', async () => {
  server.use(http.get(endpoint, () => HttpResponse.json({
    items: [
      {
        attempt_id: 'sub-1',
        submission_id: 'sub-1',
        class_id: 'class-123',
        activity_id: 'activity-2',
        activity_title: 'Assignment 1',
        type: 'ASSIGNMENT',
        status: 'GRADED',
        score: 95,
        submitted_at: '2026-11-02T10:00:00Z',
        feedback: 'Excellent work',
        is_late: true,
      },
      {
        attempt_id: 'sub-2',
        submission_id: 'sub-2',
        class_id: 'class-123',
        activity_id: 'activity-3',
        activity_title: 'Assignment 2',
        type: 'ASSIGNMENT',
        status: 'SUBMITTED',
        score: null,
        submitted_at: '2026-11-03T10:00:00Z',
        feedback: null,
        is_late: false,
      },
    ],
    page: 1,
    size: 20,
    total_items: 2,
    total_pages: 1,
  })));
  show();
  expect(await screen.findByText('Assignment 1')).toBeInTheDocument();
  expect(screen.getByText('Assignment 2')).toBeInTheDocument();
  expect(screen.getByText('95%')).toBeInTheDocument();
  expect(screen.getByText('Graded')).toBeInTheDocument();
  expect(screen.getByText('Late')).toBeInTheDocument();
  expect(screen.getByText('Excellent work')).toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: /Download file/i })).toHaveLength(2);
});

it('filters by assessment type and opens the quiz result drawer (F12)', async () => {
  const requests: string[] = [];
  server.use(
    http.get(endpoint, ({ request }) => {
      const url = new URL(request.url);
      requests.push(url.search);
      return HttpResponse.json({
        items: [
          {
            ...row(1, 'SUBMITTED', 100),
            class_title: 'CS101 - Foundations',
            class_status: 'ACTIVE',
            lesson_id: 'lesson-1',
            final_score: 100,
            passed: true,
          },
        ],
        page: 1,
        size: 20,
        total_items: 1,
        total_pages: 1,
      });
    }),
    http.get('http://localhost:8081/api/v1/quiz-attempts/attempt-1/result', () =>
      HttpResponse.json({
        attempt_id: 'attempt-1',
        status: 'SUBMITTED',
        auto_submitted: false,
        score: 100,
        final_score: 100,
        grading_method: 'HIGHEST',
        required_score: 70,
        passed: true,
        attempt_number: 1,
        submitted_at: '2026-11-01T01:00:00Z',
        questions: [],
      })),
  );

  show();
  expect(await screen.findByText('CS101 - Foundations')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Quiz 1' })).toHaveAttribute(
    'href',
    '/classes/class-123/lessons/lesson-1/activities/activity-1',
  );

  fireEvent.click(screen.getByText('Assignments'));
  await waitFor(() => {
    expect(requests).toContain('?page=1&size=20&type=ASSIGNMENT');
  });

  fireEvent.click(screen.getByText('Quizzes'));
  await waitFor(() => {
    expect(requests).toContain('?page=1&size=20&type=QUIZ');
  });

  fireEvent.click(screen.getByRole('button', { name: /View result/i }));
  expect(await screen.findByText('Quiz result · Quiz 1')).toBeInTheDocument();
  expect(await within(screen.getByRole('dialog')).findByText('Passed')).toBeInTheDocument();
});

it('filters by an archived class beyond the first 100 memberships', async () => {
  const classPages: number[] = [];
  const requestedClassIds: Array<string | null> = [];
  const classItem = (id: string, code: string, title: string) => ({
    class_id: id,
    class_code: code,
    title,
    class_status: 'ACTIVE',
    membership_status: 'ACTIVE',
  });
  const firstPage = Array.from({ length: 99 }, (_, index) =>
    classItem(`class-${index}`, `CS${index}`, `Course ${index}`),
  );
  server.use(
    http.get('http://localhost:8081/api/v1/me/classes', ({ request }) => {
      const page = Number(new URL(request.url).searchParams.get('page'));
      classPages.push(page);
      const items = page === 1
        ? [...firstPage, { ...classItem('pending', 'PEND', 'Pending Course'), membership_status: 'PENDING' }]
        : [{ ...classItem('archived', 'CS101', 'Capstone'), class_status: 'ARCHIVED' }];
      return HttpResponse.json({ items, page, size: 100, total_items: 101, total_pages: 2 });
    }),
    http.get(endpoint, ({ request }) => {
      const classId = new URL(request.url).searchParams.get('class_id');
      requestedClassIds.push(classId);
      const items = classId === 'archived'
        ? [{ ...row(101), class_id: classId, class_title: 'Capstone', class_status: 'ARCHIVED' }]
        : [];
      return HttpResponse.json({ items, page: 1, size: 20, total_items: items.length, total_pages: items.length });
    }),
  );

  show();
  await waitFor(() => expect(classPages).toEqual([1, 2]));

  const filter = screen.getByRole('combobox', { name: 'Filter by class' });
  fireEvent.mouseDown(filter);
  fireEvent.change(filter, { target: { value: 'Capstone' } });
  await screen.findByText('CS101 · Capstone (Archived)');
  fireEvent.change(filter, { target: { value: 'Pending Course' } });
  expect(await screen.findAllByText('No data')).not.toHaveLength(0);
  fireEvent.change(filter, { target: { value: 'Capstone' } });
  fireEvent.click(await screen.findByText('CS101 · Capstone (Archived)'));

  expect(await screen.findByText('Quiz 101')).toBeInTheDocument();
  expect(requestedClassIds).toEqual([null, 'archived']);
});

it('renders one accessible compact record list without a second data request', async () => {
  const matchMedia = window.matchMedia
  vi.stubGlobal('matchMedia', (query: string) => ({
    ...matchMedia(query), matches: query === '(max-width: 1199px)',
  }))
  let reads = 0
  server.use(http.get(endpoint, () => {
    reads++
    return HttpResponse.json({
      items: [
        { ...row(1, 'SUBMITTED', 0), final_score: 0, passed: false, class_title: 'First Class', class_status: 'ACTIVE' },
        { ...row(2, 'SUBMITTED', 80), class_title: 'Archived Class', class_status: 'ARCHIVED' },
        { ...row(3, 'GRADED', 91), type: 'ASSIGNMENT', attempt_id: null, submission_id: 'submission-1' },
      ],
      page: 1, size: 20, total_items: 3, total_pages: 1,
    })
  }))
  const ui = show()
  try {
    const list = within(await screen.findByRole('list', { name: 'Assessment records' }))
    expect(list.getAllByRole('listitem')).toHaveLength(3)
    expect(list.getByText('Final: 0%')).toBeInTheDocument()
    expect(list.getByText('Not passed')).toBeInTheDocument()
    expect(list.getByText('First Class')).toBeInTheDocument()
    expect(list.getAllByText('Review topic')).toHaveLength(3)
    expect(list.getAllByRole('button', { name: 'View result' })).toHaveLength(1)
    expect(list.getByRole('button', { name: 'Download file' })).toBeEnabled()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(reads).toBe(1)
  } finally {
    ui.unmount()
    vi.stubGlobal('matchMedia', matchMedia)
  }
})
