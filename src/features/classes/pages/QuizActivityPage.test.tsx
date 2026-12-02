import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "antd";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "@/features/auth/context/AuthContext";
import type { QuizAttempt, QuizSubmitResult, StudentQuizOverview } from "../quiz-types";

const quizApi = vi.hoisted(() => ({
  clearQuizAnswer: vi.fn(),
  getQuizAttempt: vi.fn(),
  getQuizAttemptResult: vi.fn(),
  getStudentQuizOverview: vi.fn(),
  saveQuizAnswer: vi.fn(),
  startOrResumeQuiz: vi.fn(),
  submitQuizAttempt: vi.fn(),
}));

vi.mock("../api/quizApi", () => quizApi);
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    state: { status: "authenticated", user: { userId: "student-1", fullName: "Alex Student" } },
    logout: vi.fn(),
  }),
}));

import QuizActivityPage from "./QuizActivityPage";

function sampleOverview(overrides: Partial<StudentQuizOverview> = {}): StudentQuizOverview {
  return {
    quiz_id: "quiz-1",
    activity_id: "act-1",
    class_id: "class-1",
    class_status: "ACTIVE",
    title: "Quiz 1 - Fundamentals",
    description: "Verify core concepts.",
    time_limit_minutes: 15,
    attempts_allowed: 3,
    attempts_used: 1,
    attempts_remaining: 2,
    grading_method: "HIGHEST",
    opening_time: null,
    deadline: "2099-12-31T23:59:59Z",
    required_score: 70,
    final_score: 0,
    passed: false,
    has_questions: true,
    can_start_or_resume: true,
    eligibility_state: "AVAILABLE",
    in_progress_attempt: null,
    attempts: [
      {
        attempt_id: "att-1",
        attempt_number: 1,
        status: "SUBMITTED",
        score: 0,
        started_at: "2026-11-01T10:00:00Z",
        submitted_at: "2026-11-01T10:02:00Z",
        auto_submitted: false,
      },
    ],
    ...overrides,
  };
}

function renderQuiz(userId = "student-1") {
  return render(
    <App>
      <AuthContext.Provider
        value={{
          state: {
            status: "authenticated",
            user: {
              userId,
              email: `${userId}@example.test`,
              fullName: "Alex Student",
              role: "STUDENT",
            },
            accessToken: "token",
            sessionId: "sess-1",
          },
          login: vi.fn(),
          logout: vi.fn(),
          refreshSession: vi.fn(),
          updateUserProfile: vi.fn(),
        } as never}
      >
        <MemoryRouter initialEntries={["/classes/class-1/lessons/lesson-1/activities/act-1"]}>
          <Routes>
            <Route
              path="/classes/:classId/lessons/:lessonId/activities/:activityId"
              element={<QuizActivityPage />}
            />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </App>,
  );
}

describe("QuizActivityPage (F09)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.sessionStorage.clear();
  });

  it("renders authoritative title, attempts used, real 0% score, past attempts, and result drawer without starting an attempt", async () => {
    quizApi.getStudentQuizOverview.mockResolvedValue(sampleOverview());
    const resultPayload: QuizSubmitResult = {
      attempt_id: "att-1",
      status: "SUBMITTED",
      auto_submitted: false,
      score: 0,
      final_score: 0,
      grading_method: "HIGHEST",
      required_score: 70,
      passed: false,
      attempt_number: 1,
      submitted_at: "2026-11-01T10:02:00Z",
      questions: [
        {
          question_id: "q-1",
          order_index: 0,
          question_type: "MCQ_SINGLE",
          content: "2 + 2 = ?",
          points_awarded: 1,
          points_deducted: 0,
          points_earned: 0,
          is_correct: false,
          selected_option_ids: ["opt-wrong"],
          options: [
            { option_id: "opt-right", content: "4", order_index: 0 },
            { option_id: "opt-wrong", content: "5", order_index: 1 },
          ],
        },
      ],
    };
    quizApi.getQuizAttemptResult.mockResolvedValue(resultPayload);

    renderQuiz();

    expect(await screen.findByRole("heading", { name: "Quiz 1 - Fundamentals" })).toBeInTheDocument();
    expect(screen.getByText("Verify core concepts.")).toBeInTheDocument();
    expect(screen.getByText("1 used / 3 allowed")).toBeInTheDocument();
    expect(screen.getAllByText("0%").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Not passed")).toBeInTheDocument();
    expect(screen.queryByText("Not submitted")).not.toBeInTheDocument();
    expect(quizApi.startOrResumeQuiz).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /View result/i }));
    expect(await screen.findByText(/Question 1: 2 \+ 2 = \?/)).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(quizApi.getQuizAttemptResult).toHaveBeenCalledWith("att-1", expect.any(AbortSignal));
  });

  it("distinguishes unattempted quizzes, exhausted attempts, and archived read-only state", async () => {
    quizApi.getStudentQuizOverview.mockResolvedValueOnce(
      sampleOverview({
        attempts_used: 0,
        attempts_remaining: 3,
        final_score: null,
        passed: null,
        attempts: [],
      }),
    );

    const { unmount } = renderQuiz();
    expect(await screen.findByText("0 used / 3 allowed")).toBeInTheDocument();
    expect(screen.getByText("Not submitted")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Attempt quiz" })).toBeEnabled();
    unmount();

    quizApi.getStudentQuizOverview.mockResolvedValueOnce(
      sampleOverview({
        attempts_used: 3,
        attempts_remaining: 0,
        can_start_or_resume: false,
        eligibility_state: "ATTEMPTS_EXHAUSTED",
      }),
    );
    const second = renderQuiz();
    expect(await screen.findByText("You have used all allowed attempts.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Attempt quiz" })).toBeDisabled();
    second.unmount();

    quizApi.getStudentQuizOverview.mockResolvedValueOnce(
      sampleOverview({
        class_status: "ARCHIVED",
        can_start_or_resume: false,
        eligibility_state: "CLASS_ARCHIVED",
      }),
    );
    renderQuiz();
    expect(await screen.findByText("This class is archived and read-only.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Attempt quiz" })).toBeDisabled();
  });

  it("scopes attempt storage by user and fetches authoritative result when an attempt auto-submits", async () => {
    quizApi.getStudentQuizOverview.mockResolvedValue(
      sampleOverview({
        eligibility_state: "RESUME",
        in_progress_attempt: {
          attempt_id: "att-live",
          attempt_number: 2,
          started_at: "2026-11-02T10:00:00Z",
          end_at: "2026-11-02T10:00:00Z",
          remaining_seconds: 0,
        },
      }),
    );
    const expiredAttempt: QuizAttempt = {
      attempt_id: "att-live",
      quiz_id: "quiz-1",
      attempt_number: 2,
      status: "IN_PROGRESS",
      started_at: "2026-11-02T10:00:00Z",
      end_at: "2026-11-02T10:00:00Z",
      remaining_seconds: 0,
      questions: [
        {
          question_id: "q-1",
          question_type: "MCQ_SINGLE",
          content: "2 + 2 = ?",
          points_awarded: 1,
          order_index: 0,
          options: [{ option_id: "opt-right", content: "4" }],
          selected_option_ids: ["opt-right"],
        },
      ],
    };
    quizApi.getQuizAttempt
      .mockResolvedValueOnce(expiredAttempt)
      .mockResolvedValueOnce({ ...expiredAttempt, status: "SUBMITTED" });
    quizApi.getQuizAttemptResult.mockResolvedValue({
      attempt_id: "att-live",
      status: "SUBMITTED",
      auto_submitted: true,
      score: 100,
      final_score: 100,
      required_score: 70,
      passed: true,
      submitted_at: "2026-11-02T10:05:00Z",
    });

    renderQuiz("student-42");

    const resumeBtn = await screen.findByRole("button", { name: "Resume attempt" });
    fireEvent.click(resumeBtn);

    await waitFor(() => {
      expect(quizApi.getQuizAttemptResult).toHaveBeenCalledWith("att-live");
    });
    expect(await screen.findByText(/Attempt score: 100%/)).toBeInTheDocument();
    expect(screen.getByText(/Auto-submitted/)).toBeInTheDocument();
    expect(window.sessionStorage.getItem("quiz-attempt:student-42:act-1")).toBeNull();
  });
});
