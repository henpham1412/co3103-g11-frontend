import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "antd";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TutorQuizDetails } from "../quiz-types";

const api = vi.hoisted(() => ({
  createTutorQuestion: vi.fn(),
  createTutorQuiz: vi.fn(),
  deleteTutorQuestion: vi.fn(),
  getTutorAttempts: vi.fn(),
  getTutorQuiz: vi.fn(),
  updateTutorQuestion: vi.fn(),
  updateTutorQuizActivity: vi.fn(),
  updateTutorQuizSettings: vi.fn(),
}));

const classApi = vi.hoisted(() => ({ getClassDetails: vi.fn() }));

vi.mock("../api/tutorQuizApi", () => api);
vi.mock("../../classes/api/classApi", () => classApi);
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    state: { status: "authenticated", user: { fullName: "Dr. Alex Morgan", role: "TUTOR" } },
    logout: vi.fn(),
  }),
}));

import TutorQuizPage from "./TutorQuizPage";

function sampleQuiz(overrides: Partial<TutorQuizDetails> = {}): TutorQuizDetails {
  return {
    quiz_id: "quiz-1",
    activity_id: "act-1",
    title: "Week 1 Diagnostic",
    description: "Check understanding",
    sequence_order: 1,
    status: "HIDDEN",
    time_limit_minutes: 20,
    attempts_allowed: 2,
    grading_method: "HIGHEST",
    opening_time: null,
    deadline: "2099-12-31T23:59:59.000Z",
    required_score: 70,
    questions: [
      {
        question_id: "q-1",
        question_type: "MCQ_SINGLE",
        content: "What is O(1)?",
        points_awarded: 10,
        points_deducted: 0,
        order_index: 2,
        options: [
          { option_id: "opt-1", content: "Constant time", is_correct: true, order_index: 0 },
          { option_id: "opt-2", content: "Linear time", is_correct: false, order_index: 1 },
        ],
      },
    ],
    ...overrides,
  };
}

function renderEdit() {
  return render(
    <App>
      <MemoryRouter initialEntries={["/tutor/classes/c-1/content/quiz/act-1"]}>
        <Routes>
          <Route path="/tutor/classes/:classId/content/quiz/:activityId" element={<TutorQuizPage />} />
        </Routes>
      </MemoryRouter>
    </App>,
  );
}

describe("TutorQuizPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    classApi.getClassDetails.mockResolvedValue({ class_id: "c-1", status: "ACTIVE" });
    api.updateTutorQuizSettings.mockResolvedValue(undefined);
    api.updateTutorQuizActivity.mockResolvedValue(undefined);
    api.createTutorQuestion.mockResolvedValue({});
    api.updateTutorQuestion.mockResolvedValue({});
    api.deleteTutorQuestion.mockResolvedValue(undefined);
  });

  it("loads activity metadata and persisted questions and preserves unchanged deadline on publish", async () => {
    api.getTutorQuiz.mockResolvedValue(sampleQuiz());
    api.getTutorAttempts.mockResolvedValue([]);

    renderEdit();

    await waitFor(() => {
      expect(screen.getByDisplayValue("Week 1 Diagnostic")).toBeInTheDocument();
    });
    expect(screen.getByRole("tab", { name: "Questions (1)" })).toBeInTheDocument();

    // Open Questions tab and verify persisted question renders
    fireEvent.click(screen.getByRole("tab", { name: "Questions (1)" }));
    expect(await screen.findByText("What is O(1)?")).toBeInTheDocument();

    // Publish valid quiz on Settings tab without changing deadline
    fireEvent.click(screen.getByRole("tab", { name: "Settings" }));
    const publish = screen.getByRole("switch");
    await waitFor(() => expect(publish).toBeEnabled());
    fireEvent.click(publish);
    fireEvent.click(screen.getByRole("button", { name: "Save Settings" }));

    await waitFor(() => {
      expect(api.updateTutorQuizSettings).toHaveBeenCalledWith(
        "act-1",
        expect.not.objectContaining({ deadline: expect.anything() }),
      );
      expect(api.updateTutorQuizActivity).toHaveBeenCalledWith(
        "act-1",
        expect.objectContaining({ title: "Week 1 Diagnostic", status: "PUBLISHED" }),
      );
    });
  });

  it("surfaces contract error instead of rendering fabricated empty questions", async () => {
    const { ApiError } = await import("@/api/apiError");
    api.getTutorQuiz.mockRejectedValue(
      new ApiError({
        status: 502,
        error: "Bad Gateway",
        code: "INVALID_QUIZ_RESPONSE",
        message: "Quiz details response did not include the question list.",
        timestamp: new Date().toISOString(),
        path: "/activities/act-1/quiz",
      }),
    );

    renderEdit();

    await waitFor(() => {
      expect(screen.getByText(/did not include the question list/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole("tab", { name: /questions/i })).not.toBeInTheDocument();
  });

  it("enforces post-attempt lock banner, disables adding questions, and hides quiz on lock action", async () => {
    api.getTutorQuiz.mockResolvedValue(sampleQuiz({ status: "PUBLISHED" }));
    api.getTutorAttempts.mockResolvedValue([
      {
        attempt_id: "att-1",
        student_id: "stu-1",
        status: "SUBMITTED",
        attempt_number: 1,
        started_at: "2026-11-01T10:00:00Z",
        submitted_at: "2026-11-01T10:05:00Z",
        score: 100,
        passed: true,
        auto_submitted: false,
      },
    ]);

    renderEdit();

    await waitFor(() => {
      expect(screen.getByText(/locked for restricted edits/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("tab", { name: "Questions (1)" }));
    const addBtn = await screen.findByRole("button", { name: /add question/i });
    expect(addBtn).toBeDisabled();

    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Hide quiz" }));
    await waitFor(() => {
      expect(api.updateTutorQuizActivity).toHaveBeenCalledWith("act-1", { status: "HIDDEN" });
      expect(screen.queryByRole("button", { name: "Hide quiz" })).not.toBeInTheDocument();
      expect(api.deleteTutorQuestion).not.toHaveBeenCalled();
    });
  });

  it("clears previous quiz editor, form, and open question modal when navigating to another quiz that fails to load", async () => {
    const { ApiError } = await import("@/api/apiError");
    api.getTutorQuiz.mockImplementation((id: string) => {
      if (id === "act-a") {
        return Promise.resolve(
          sampleQuiz({
            quiz_id: "quiz-a",
            activity_id: "act-a",
            title: "Quiz A Title",
            questions: [
              {
                question_id: "q-a",
                question_type: "MCQ_SINGLE",
                content: "Quiz A Question?",
                points_awarded: 10,
                points_deducted: 0,
                order_index: 0,
                options: [
                  { option_id: "opt-a1", content: "Alpha", is_correct: true, order_index: 0 },
                  { option_id: "opt-a2", content: "Beta", is_correct: false, order_index: 1 },
                ],
              },
            ],
          }),
        );
      }
      return Promise.reject(
        new ApiError({
          status: 404,
          error: "Not Found",
          code: "QUIZ_NOT_FOUND",
          message: "Quiz B not found.",
          timestamp: new Date().toISOString(),
          path: "/activities/act-b/quiz",
        }),
      );
    });
    api.getTutorAttempts.mockResolvedValue([]);

    render(
      <App>
        <MemoryRouter initialEntries={["/tutor/classes/c-1/content/quiz/act-a"]}>
          <Link to="/tutor/classes/c-1/content/quiz/act-b">Open Quiz B</Link>
          <Routes>
            <Route path="/tutor/classes/:classId/content/quiz/:activityId" element={<TutorQuizPage />} />
          </Routes>
        </MemoryRouter>
      </App>,
    );

    // 1. Quiz A loads with its form, questions, and an open Edit Question modal.
    await waitFor(() => {
      expect(screen.getByDisplayValue("Quiz A Title")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("tab", { name: "Questions (1)" }));
    expect(await screen.findByText("Quiz A Question?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /edit/i }));
    expect(await screen.findByText("Edit Question")).toBeInTheDocument();

    // 2. Navigate to Quiz B whose load fails.
    fireEvent.click(screen.getByRole("link", { name: "Open Quiz B" }));

    // 3. Quiz B error is shown and none of Quiz A's editor, form, or modal state survives.
    await waitFor(() => {
      expect(screen.getByText("Quiz B not found.")).toBeInTheDocument();
    });
    expect(screen.queryByDisplayValue("Quiz A Title")).not.toBeInTheDocument();
    expect(screen.queryByText("Quiz A Question?")).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /questions/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /settings/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save Question" })).not.toBeInTheDocument();
    expect(api.updateTutorQuizSettings).not.toHaveBeenCalled();
    expect(api.updateTutorQuizActivity).not.toHaveBeenCalled();
    expect(api.updateTutorQuestion).not.toHaveBeenCalled();
  });

  it("resets option Correct switch state cleanly between consecutive Add Question operations", async () => {
    const baseQuiz = {
      quiz_id: "q-seq",
      activity_id: "act-seq",
      title: "Sequential Questions Quiz",
      description: "",
      sequence_order: 1,
      status: "HIDDEN" as const,
      time_limit_minutes: 15,
      attempts_allowed: 2,
      grading_method: "HIGHEST" as const,
      opening_time: null,
      deadline: "2027-12-31T23:59:00Z",
      required_score: 50,
    };
    const q1 = {
      question_id: "q1",
      question_type: "MCQ_SINGLE" as const,
      content: "First question?",
      points_awarded: 1,
      points_deducted: 0,
      order_index: 0,
      options: [
        { option_id: "o1", content: "Yes", is_correct: true, order_index: 0 },
        { option_id: "o2", content: "No", is_correct: false, order_index: 1 },
      ],
    };
    const q2 = {
      question_id: "q2",
      question_type: "MCQ_SINGLE" as const,
      content: "Second question?",
      points_awarded: 1,
      points_deducted: 0,
      order_index: 1,
      options: [
        { option_id: "o3", content: "Wrong", is_correct: false, order_index: 0 },
        { option_id: "o4", content: "Right", is_correct: true, order_index: 1 },
      ],
    };
    api.getTutorQuiz
      .mockResolvedValueOnce({ ...baseQuiz, questions: [] })
      .mockResolvedValueOnce({ ...baseQuiz, questions: [q1] })
      .mockResolvedValueOnce({ ...baseQuiz, questions: [q1, q2] });
    api.getTutorAttempts.mockResolvedValue([]);
    api.createTutorQuestion.mockResolvedValueOnce(q1).mockResolvedValueOnce(q2);

    render(
      <App>
        <MemoryRouter initialEntries={["/tutor/classes/c-1/content/quiz/act-seq"]}>
          <Routes>
            <Route path="/tutor/classes/:classId/content/quiz/:activityId" element={<TutorQuizPage />} />
          </Routes>
        </MemoryRouter>
      </App>,
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue("Sequential Questions Quiz")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("tab", { name: "Questions (0)" }));

    // Create question 1 with option 0 marked correct
    fireEvent.click(screen.getByRole("button", { name: /add question/i }));
    const modal1 = await screen.findByRole("dialog");
    const switches1 = modal1.querySelectorAll('button[role="switch"]');
    expect(switches1).toHaveLength(2);
    expect(switches1[0]).toHaveAttribute("aria-checked", "false");
    expect(switches1[1]).toHaveAttribute("aria-checked", "false");

    fireEvent.change(modal1.querySelector("#content")!, { target: { value: "First question?" } });
    fireEvent.change(modal1.querySelector("#options_0_content")!, { target: { value: "Yes" } });
    fireEvent.change(modal1.querySelector("#options_1_content")!, { target: { value: "No" } });
    fireEvent.click(switches1[0]);
    expect(switches1[0]).toHaveAttribute("aria-checked", "true");
    fireEvent.submit(modal1.querySelector("form")!);

    await waitFor(() => {
      expect(api.createTutorQuestion).toHaveBeenCalledTimes(1);
    }, { timeout: 10000 });
    expect(await screen.findByText("First question?", {}, { timeout: 10000 })).toBeInTheDocument();

    await waitFor(() => expect(modal1).not.toBeInTheDocument());
    // Open Add Question again after the first dialog closes: both switches must start false.
    fireEvent.click(screen.getByRole("button", { name: /add question/i }));
    const modal2 = await screen.findByRole("dialog", {}, { timeout: 10000 });
    const switches2 = modal2.querySelectorAll('button[role="switch"]');
    expect(switches2).toHaveLength(2);
    expect(switches2[0]).toHaveAttribute("aria-checked", "false");
    expect(switches2[1]).toHaveAttribute("aria-checked", "false");

    fireEvent.change(modal2.querySelector("#content")!, { target: { value: "Second question?" } });
    fireEvent.change(modal2.querySelector("#options_0_content")!, { target: { value: "Wrong" } });
    fireEvent.change(modal2.querySelector("#options_1_content")!, { target: { value: "Right" } });
    fireEvent.click(switches2[1]);
    fireEvent.submit(modal2.querySelector("form")!);

    await waitFor(() => {
      expect(api.createTutorQuestion).toHaveBeenCalledTimes(2);
    }, { timeout: 10000 });
    expect(api.createTutorQuestion).toHaveBeenNthCalledWith(
      2,
      "act-seq",
      expect.objectContaining({
        content: "Second question?",
        options: [
          expect.objectContaining({ content: "Wrong", is_correct: false }),
          expect.objectContaining({ content: "Right", is_correct: true }),
        ],
      }),
    );
  }, 30_000);

  it("renders readable student names, canonical final grade and pass status, and seconds-aware durations (F04, F05, F06)", async () => {
    api.getTutorQuiz.mockResolvedValue(sampleQuiz({ status: "PUBLISHED" }));
    api.getTutorAttempts.mockResolvedValue([
      {
        attempt_id: "att-short",
        student_id: "stu-1",
        student_name: "Alice Learner",
        student_email: "alice@example.test",
        status: "SUBMITTED",
        attempt_number: 1,
        started_at: "2026-11-01T10:00:00Z",
        submitted_at: "2026-11-01T10:00:14Z",
        score: 40,
        final_score: 85,
        required_score: 70,
        grading_method: "HIGHEST",
        passed: true,
        auto_submitted: false,
      },
      {
        attempt_id: "att-live",
        student_id: "stu-2",
        student_name: "Bob Learner",
        student_email: "bob@example.test",
        status: "IN_PROGRESS",
        attempt_number: 1,
        started_at: "2026-11-01T10:05:00Z",
        submitted_at: null,
        score: null,
        final_score: null,
        required_score: null,
        grading_method: "HIGHEST",
        passed: null,
        auto_submitted: false,
      },
    ]);

    renderEdit();
    await waitFor(() => {
      expect(screen.getByDisplayValue("Week 1 Diagnostic")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("tab", { name: "Attempts" }));

    expect(await screen.findByText("Alice Learner")).toBeInTheDocument();
    expect(screen.getByText("alice@example.test")).toBeInTheDocument();
    expect(screen.getByText("14s")).toBeInTheDocument();
    expect(screen.getByText("40%")).toBeInTheDocument();
    expect(screen.getByText("85%")).toBeInTheDocument();
    expect(screen.getByText("Passed")).toBeInTheDocument();
    expect(screen.getByText("Bob Learner")).toBeInTheDocument();
    expect(screen.getAllByText("In progress").length).toBeGreaterThanOrEqual(1);
  });
});
