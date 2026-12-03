import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/apiError";
import type { ClassOutlineResponse } from "../types";

const getClassOutline = vi.hoisted(() => vi.fn());
const getClassDetails = vi.hoisted(() => vi.fn());

vi.mock("../api/classApi", () => ({
  getClassOutline,
  getClassDetails,
}));

vi.mock("./QuizActivityPage", () => ({
  default: () => <div data-testid="quiz-activity-page">Quiz Activity Workspace</div>,
}));

vi.mock("./AssignmentActivityPage", () => ({
  default: ({ activityTitle, activityDescription, writeEnabled, lifecycleNotice }: { activityTitle: string; activityDescription?: string | null; writeEnabled?: boolean; lifecycleNotice?: React.ReactNode }) => (
    <div data-testid="assignment-activity-page">
      <span>{activityTitle}</span>
      <span>{activityDescription ?? ""}</span>
      {lifecycleNotice}
      <button disabled={!writeEnabled}>Fixture submission</button>
    </div>
  ),
}));

vi.mock("./ClassActivityPlaceholderPage", () => ({
  default: () => <div data-testid="placeholder-activity-page">Placeholder</div>,
}));

import ClassActivityPage from "./ClassActivityPage";

const sampleOutline: ClassOutlineResponse = {
  class_id: "class-1",
  chapters: [
    {
      chapter_id: "ch-1",
      title: "Chapter 1",
      sequence_order: 1,
      status: "PUBLISHED",
      lessons: [
        {
          lesson_id: "lesson-1",
          title: "Lesson 1",
          sequence_order: 1,
          status: "PUBLISHED",
          activities: [
            {
              activity_id: "act-quiz-1",
              title: "Quiz 1",
              description: "First quiz",
              activity_type: "QUIZ",
              sequence_order: 1,
              status: "PUBLISHED",
            },
          ],
        },
        {
          lesson_id: "lesson-2",
          title: "Lesson 2",
          sequence_order: 2,
          status: "PUBLISHED",
          activities: [
            {
              activity_id: "act-asg-2",
              title: "Assignment 1",
              description: "Upload PDF solution",
              activity_type: "ASSIGNMENT",
              sequence_order: 1,
              status: "PUBLISHED",
            },
          ],
        },
      ],
    },
  ],
};

function renderAt(path: string, extraLink?: { to: string; label: string }) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      {extraLink && <Link to={extraLink.to}>{extraLink.label}</Link>}
      <Routes>
        <Route
          path="/classes/:classId/lessons/:lessonId/activities/:activityId"
          element={<ClassActivityPage />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ClassActivityPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getClassDetails.mockResolvedValue({ class_id: "class-1", status: "ACTIVE" });
  });

  it("loads a published QUIZ activity via the authorized class outline", async () => {
    getClassOutline.mockResolvedValueOnce(sampleOutline);

    renderAt("/classes/class-1/lessons/lesson-1/activities/act-quiz-1");

    expect(await screen.findByTestId("quiz-activity-page")).toBeInTheDocument();
    expect(getClassOutline).toHaveBeenCalledWith("class-1", expect.any(AbortSignal));
  });

  it("loads a published ASSIGNMENT activity with its metadata", async () => {
    getClassOutline.mockResolvedValueOnce(sampleOutline);

    renderAt("/classes/class-1/lessons/lesson-2/activities/act-asg-2");

    const view = await screen.findByTestId("assignment-activity-page");
    expect(view).toHaveTextContent("Assignment 1");
    expect(view).toHaveTextContent("Upload PDF solution");
  });

  it("rejects an activity that belongs to a different lesson in the same class", async () => {
    getClassOutline.mockResolvedValueOnce(sampleOutline);

    // act-asg-2 belongs to lesson-2, not lesson-1
    renderAt("/classes/class-1/lessons/lesson-1/activities/act-asg-2");

    expect(await screen.findByText("This activity is not available in the lesson.")).toBeInTheDocument();
    expect(screen.queryByTestId("assignment-activity-page")).not.toBeInTheDocument();
  });

  it("rejects an outline response whose class_id does not match the route", async () => {
    getClassOutline.mockResolvedValueOnce({ ...sampleOutline, class_id: "other-class" });

    renderAt("/classes/class-1/lessons/lesson-1/activities/act-quiz-1");

    expect(await screen.findByText("This activity is not available in the lesson.")).toBeInTheDocument();
    expect(screen.queryByTestId("quiz-activity-page")).not.toBeInTheDocument();
  });

  it("surfaces backend authorization errors without rendering an activity", async () => {
    getClassOutline.mockRejectedValueOnce(
      new ApiError({
        status: 403,
        error: "Forbidden",
        code: "FORBIDDEN",
        message: "You are not enrolled in this class.",
        timestamp: "2026-12-01T00:00:00Z",
        path: "/classes/class-1/outline",
      }),
    );

    renderAt("/classes/class-1/lessons/lesson-1/activities/act-quiz-1");

    expect(await screen.findByText("You are not enrolled in this class.")).toBeInTheDocument();
    expect(screen.queryByTestId("quiz-activity-page")).not.toBeInTheDocument();
  });

  it("aborts in-flight requests and prevents stale activity rendering across route changes", async () => {
    let resolveFirst: ((value: ClassOutlineResponse) => void) | undefined;
    let firstSignal: AbortSignal | undefined;
    getClassOutline.mockImplementationOnce((_classId: string, signal?: AbortSignal) => {
      firstSignal = signal;
      return new Promise<ClassOutlineResponse>((resolve) => {
        resolveFirst = resolve;
      });
    });
    getClassOutline.mockResolvedValueOnce(sampleOutline);

    renderAt("/classes/class-1/lessons/lesson-1/activities/act-quiz-1", {
      to: "/classes/class-1/lessons/lesson-2/activities/act-asg-2",
      label: "Switch to Assignment",
    });

    expect(screen.getByRole("status")).toBeInTheDocument();

    // Navigate before the first request completes
    fireEvent.click(screen.getByRole("link", { name: "Switch to Assignment" }));
    expect(firstSignal?.aborted).toBe(true);

    // Late resolution of the aborted request must not overwrite or render Quiz
    resolveFirst?.(sampleOutline);

    await waitFor(() => {
      expect(screen.getByTestId("assignment-activity-page")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("quiz-activity-page")).not.toBeInTheDocument();
  });

  it("clears previously loaded activity when navigating to a route that fails to load", async () => {
    getClassOutline.mockResolvedValueOnce(sampleOutline);
    getClassOutline.mockRejectedValueOnce(
      new ApiError({
        status: 404,
        error: "Not Found",
        code: "NOT_FOUND",
        message: "Class not found.",
        timestamp: "2026-12-01T00:00:00Z",
        path: "/classes/class-2/outline",
      }),
    );

    renderAt("/classes/class-1/lessons/lesson-1/activities/act-quiz-1", {
      to: "/classes/class-2/lessons/lesson-9/activities/act-missing",
      label: "Open Missing Class",
    });

    expect(await screen.findByTestId("quiz-activity-page")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Open Missing Class" }));

    expect(await screen.findByText("Class not found.")).toBeInTheDocument();
    expect(screen.queryByTestId("quiz-activity-page")).not.toBeInTheDocument();
  });
});

it("renders authorized assignment reads and blocks writes when class verification fails, then retries", async () => {
  getClassDetails.mockRejectedValueOnce(new Error("Network offline"));
  getClassDetails.mockResolvedValueOnce({ class_id: "class-1", status: "ACTIVE" });
  getClassOutline.mockResolvedValueOnce(sampleOutline);
  renderAt("/classes/class-1/lessons/lesson-2/activities/act-asg-2");
  expect(await screen.findByText("Could not verify class status")).toBeInTheDocument();
  const submit = screen.getByRole("button", { name: "Fixture submission" });
  expect(submit).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Retry class status" }));
  await waitFor(() => expect(submit).toBeEnabled());
});

it("rejects an active response for another class even when the outline loads", async () => {
  getClassDetails.mockResolvedValueOnce({ class_id: "other-class", status: "ACTIVE" });
  getClassOutline.mockResolvedValueOnce(sampleOutline);
  renderAt("/classes/class-1/lessons/lesson-2/activities/act-asg-2");
  expect(await screen.findByText("Could not verify class status")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Fixture submission" })).toBeDisabled();
});
