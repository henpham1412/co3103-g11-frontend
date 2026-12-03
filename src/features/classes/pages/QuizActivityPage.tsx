import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { Alert, App, Button, Card, Checkbox, Col, Empty, Modal, Progress, Radio, Row, Spin, Table, Tag, Typography } from "antd";
import { ArrowLeftOutlined, CheckCircleOutlined, ClockCircleOutlined, EyeOutlined } from "@ant-design/icons";
import { Link, useParams } from "react-router-dom";
import { normalizeApiError } from "@/api/apiError";
import { AuthContext } from "@/features/auth/context/AuthContext";
import StudentWorkspaceLayout from "../../../components/layout/StudentWorkspaceLayout";
import {
  clearQuizAnswer,
  getQuizAttempt,
  getQuizAttemptResult,
  getStudentQuizOverview,
  saveQuizAnswer,
  startOrResumeQuiz,
  submitQuizAttempt,
} from "../api/quizApi";
import QuizResultDrawer from "../components/QuizResultDrawer";
import type { QuizAttempt, QuizAttemptSummary, QuizQuestion, QuizSubmitResult, StudentQuizOverview } from "../quiz-types";

type View = "overview" | "workspace";

function attemptStorageKey(userId: string | undefined, activityId: string) {
  return `quiz-attempt:${userId ?? "anonymous"}:${activityId}`;
}

interface QuizActivityPageProps {
  activityTitle?: string;
  activityDescription?: string | null;
  classStatus?: "ACTIVE" | "ARCHIVED";
  writeEnabled?: boolean;
  lifecycleNotice?: React.ReactNode;
}

export default function QuizActivityPage({
  activityTitle,
  activityDescription,
  classStatus,
  writeEnabled,
  lifecycleNotice,
}: QuizActivityPageProps) {
  const { classId = "", activityId = "" } = useParams();
  const auth = useContext(AuthContext);
  const userId = auth?.state.status === "authenticated" ? auth.state.user.userId : undefined;

  const [overview, setOverview] = useState<StudentQuizOverview>();
  const [attempt, setAttempt] = useState<QuizAttempt>();
  const [lastResult, setLastResult] = useState<QuizSubmitResult>();
  const [selectedResultAttemptId, setSelectedResultAttemptId] = useState<string | null>(null);
  const [view, setView] = useState<View>("overview");
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<{ status: number; text: string }>();

  const loadOverview = useCallback(async (signal?: AbortSignal) => {
    const data = await getStudentQuizOverview(activityId, signal);
    setOverview(data);
    setError(undefined);
    const key = attemptStorageKey(userId, activityId);
    const savedAttemptId = window.sessionStorage.getItem(key);
    if (savedAttemptId && data.in_progress_attempt?.attempt_id !== savedAttemptId) {
      window.sessionStorage.removeItem(key);
    }
  }, [activityId, userId]);

  useEffect(() => {
    const controller = new AbortController();
    // Synchronize caller-scoped quiz overview from authoritative LMS API.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setOverview(undefined);
    setAttempt(undefined);
    setView("overview");
    setError(undefined);
    loadOverview(controller.signal)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          const failure = normalizeApiError(cause);
          setError({ status: failure.status, text: failure.message });
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [loadOverview]);

  async function beginOrResumeAttempt() {
    if (!overview || !canWrite || !overview.can_start_or_resume) return;
    setError(undefined);
    setStarting(true);
    try {
      if (overview.in_progress_attempt) {
        const existing = await getQuizAttempt(overview.in_progress_attempt.attempt_id);
        if (existing.status === "IN_PROGRESS") {
          setAttempt(existing);
          window.sessionStorage.setItem(attemptStorageKey(userId, activityId), existing.attempt_id);
          setView("workspace");
          return;
        }
        // Attempt was already finalized server-side — refresh authoritative overview.
        window.sessionStorage.removeItem(attemptStorageKey(userId, activityId));
        await loadOverview();
        return;
      }
      const next = await startOrResumeQuiz(overview.quiz_id);
      setAttempt(next);
      window.sessionStorage.setItem(attemptStorageKey(userId, activityId), next.attempt_id);
      setView("workspace");
    } catch (cause) {
      const failure = normalizeApiError(cause);
      setError({ status: failure.status, text: failure.message });
    } finally {
      setStarting(false);
    }
  }

  async function refreshAfterSubmit(submitted: QuizSubmitResult) {
    window.sessionStorage.removeItem(attemptStorageKey(userId, activityId));
    setLastResult(submitted);
    setAttempt(undefined);
    setView("overview");
    try {
      await loadOverview();
    } catch (cause) {
      const failure = normalizeApiError(cause);
      setError({ status: failure.status, text: failure.message });
    }
  }

  const effectiveTitle = overview?.title || activityTitle || "Quiz";
  const effectiveDescription = overview?.description ?? activityDescription ?? null;
  const effectiveArchived = overview?.class_status === "ARCHIVED" || classStatus === "ARCHIVED";
  const canWrite = !effectiveArchived && (writeEnabled ?? (overview?.class_id === classId && overview.class_status === "ACTIVE"));
  const pageTitle = view === "workspace" ? "Quiz workspace" : "Quiz overview";

  return (
    <StudentWorkspaceLayout currentPage={`Class Catalog > Class Detail > ${pageTitle}`}>
      <main style={{ maxWidth: 1120, margin: "0 auto", padding: 32 }}>
        <Link to={`/classes/${classId}`}><ArrowLeftOutlined /> Back to class</Link>
        {lifecycleNotice}
        {loading ? (
          <div role="status" style={{ padding: 48, textAlign: "center" }}>
            <Spin /> <span>Loading quiz…</span>
          </div>
        ) : error && !overview ? (
          <QuizError status={error.status} text={error.text} />
        ) : !overview ? (
          <Empty description="Quiz not found." />
        ) : view === "workspace" && attempt ? (
          <QuizWorkspace
            title={effectiveTitle}
            attempt={attempt}
            canWrite={canWrite}
            onAttemptChange={setAttempt}
            onSubmit={(submitted) => void refreshAfterSubmit(submitted)}
          />
        ) : (
          <QuizOverview
            overview={overview}
            title={effectiveTitle}
            description={effectiveDescription}
            archived={effectiveArchived}
            canWrite={canWrite}
            error={error}
            lastResult={lastResult}
            starting={starting}
            onStart={() => void beginOrResumeAttempt()}
            onViewResult={(attemptId) => setSelectedResultAttemptId(attemptId)}
          />
        )}
        <QuizResultDrawer
          attemptId={selectedResultAttemptId}
          title={effectiveTitle}
          onClose={() => setSelectedResultAttemptId(null)}
        />
      </main>
    </StudentWorkspaceLayout>
  );
}

function QuizOverview({
  overview,
  title,
  description,
  archived,
  canWrite,
  error,
  lastResult,
  starting,
  onStart,
  onViewResult,
}: {
  overview: StudentQuizOverview;
  title: string;
  description: string | null;
  archived: boolean;
  canWrite: boolean;
  error?: { status: number; text: string };
  lastResult?: QuizSubmitResult;
  starting: boolean;
  onStart: () => void;
  onViewResult: (attemptId: string) => void;
}) {
  const opening = overview.opening_time ? new Date(overview.opening_time) : undefined;
  const deadline = new Date(overview.deadline);
  const isResume = overview.eligibility_state === "RESUME";
  const isExpiredInProgress = overview.eligibility_state === "EXPIRED_IN_PROGRESS";
  const isNotOpen = overview.eligibility_state === "NOT_OPEN";
  const isDeadlinePassed = overview.eligibility_state === "DEADLINE_PASSED";
  const isExhausted = overview.eligibility_state === "ATTEMPTS_EXHAUSTED";
  const isArchived = archived || overview.eligibility_state === "CLASS_ARCHIVED";
  const isUnavailable = overview.eligibility_state === "UNAVAILABLE";

  const actionDisabled = !canWrite || isArchived || !overview.can_start_or_resume;
  const actionLabel = isResume ? "Resume attempt" : "Attempt quiz";

  return (
    <section style={{ marginTop: 24 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <Typography.Title level={2} style={{ margin: 0 }}>{title}</Typography.Title>
        {isArchived && <Tag color="default">Archived</Tag>}
      </div>
      {description && <Typography.Paragraph style={{ marginTop: 8 }}>{description}</Typography.Paragraph>}
      {error && <QuizError status={error.status} text={error.text} />}
      {lastResult && (
        <Alert
          type="success"
          showIcon
          style={{ marginBottom: 16 }}
          title="Your latest attempt was submitted."
          description={[
            lastResult.score != null ? `Attempt score: ${lastResult.score}%` : "Awaiting grading",
            lastResult.final_score != null ? `Final grade: ${lastResult.final_score}%` : null,
            lastResult.auto_submitted ? "Auto-submitted" : null,
          ].filter(Boolean).join(" · ")}
        />
      )}
      <Card>
        <Row gutter={[24, 24]}>
          <Col xs={24} sm={12}>
            <Typography.Text type="secondary">Time limit</Typography.Text>
            <div><ClockCircleOutlined /> {overview.time_limit_minutes} minutes</div>
          </Col>
          <Col xs={24} sm={12}>
            <Typography.Text type="secondary">Attempts</Typography.Text>
            <div>{overview.attempts_used} used / {overview.attempts_allowed} allowed</div>
          </Col>
          <Col xs={24} sm={12}>
            <Typography.Text type="secondary">Final grade</Typography.Text>
            <div>
              {overview.final_score == null ? (
                "Not submitted"
              ) : (
                <>
                  <strong>{overview.final_score}%</strong>
                  {overview.passed != null && (
                    <Tag color={overview.passed ? "green" : "red"} style={{ marginLeft: 8 }}>
                      {overview.passed ? "Passed" : "Not passed"}
                    </Tag>
                  )}
                </>
              )}
            </div>
          </Col>
          <Col xs={24} sm={12}>
            <Typography.Text type="secondary">Passing grade</Typography.Text>
            <div>{overview.required_score == null ? "Not specified" : `${overview.required_score}%`}</div>
          </Col>
          <Col xs={24} sm={12}>
            <Typography.Text type="secondary">Grading</Typography.Text>
            <div>{overview.grading_method}</div>
          </Col>
          <Col xs={24} sm={12}>
            <Typography.Text type="secondary">Opens</Typography.Text>
            <div>{opening ? opening.toLocaleString() : "Immediately"}</div>
          </Col>
          <Col xs={24} sm={12}>
            <Typography.Text type="secondary">Deadline</Typography.Text>
            <div>{deadline.toLocaleString()}</div>
          </Col>
        </Row>

        {overview.attempts.length > 0 && (
          <div style={{ marginTop: 24 }}>
            <Typography.Title level={5}>Past attempts</Typography.Title>
            <Table<QuizAttemptSummary>
              rowKey="attempt_id"
              size="small"
              pagination={false}
              dataSource={overview.attempts}
              columns={[
                {
                  title: "Attempt",
                  dataIndex: "attempt_number",
                  render: (num: number) => <Tag>Attempt {num}</Tag>,
                },
                {
                  title: "Status",
                  dataIndex: "status",
                  render: (status: QuizAttemptSummary["status"], item) => (
                    <>
                      <Tag color={status === "SUBMITTED" ? "green" : "blue"}>
                        {status === "SUBMITTED" ? "Submitted" : "In progress"}
                      </Tag>
                      {item.auto_submitted && <Tag color="orange">Auto-submitted</Tag>}
                    </>
                  ),
                },
                {
                  title: "Score",
                  dataIndex: "score",
                  render: (score: number | null) => (score == null ? "—" : `${score}%`),
                },
                {
                  title: "Submitted",
                  dataIndex: "submitted_at",
                  render: (value: string | null) => (value ? new Date(value).toLocaleString() : "Not submitted"),
                },
                ...(!isArchived
                  ? [{
                      title: "Result",
                      render: (_: unknown, item: QuizAttemptSummary) =>
                        item.status === "SUBMITTED" ? (
                          <Button
                            size="small"
                            icon={<EyeOutlined />}
                            onClick={() => onViewResult(item.attempt_id)}
                          >
                            View result
                          </Button>
                        ) : "—",
                    }]
                  : []),
              ]}
            />
          </div>
        )}

        <Alert style={{ marginTop: 24 }} type="info" showIcon title="Correct answers are not shown during an attempt." />
        {isArchived && (
          <Alert
            style={{ marginTop: 16 }}
            type="warning"
            showIcon
            title="This class is archived and read-only."
            description="Starting or resuming quiz attempts is disabled while this class is archived."
          />
        )}
        {!isArchived && isNotOpen && (
          <Alert style={{ marginTop: 16 }} type="warning" showIcon title={`This quiz opens ${opening?.toLocaleString()}.`} />
        )}
        {!isArchived && isDeadlinePassed && (
          <Alert style={{ marginTop: 16 }} type="warning" showIcon title="This quiz is past its deadline." />
        )}
        {!isArchived && isExhausted && (
          <Alert style={{ marginTop: 16 }} type="warning" showIcon title="You have used all allowed attempts." />
        )}
        {!isArchived && isExpiredInProgress && (
          <Alert
            style={{ marginTop: 16 }}
            type="warning"
            showIcon
            title="Your in-progress attempt has expired and is awaiting automatic submission."
          />
        )}
        {!isArchived && isUnavailable && (
          <Alert style={{ marginTop: 16 }} type="warning" showIcon title="This quiz is currently unavailable." />
        )}
        {!isArchived && isResume && overview.in_progress_attempt && (
          <Alert
            style={{ marginTop: 16 }}
            type="info"
            showIcon
            title={`Attempt ${overview.in_progress_attempt.attempt_number} is currently in progress.`}
          />
        )}

        <Button
          type="primary"
          size="large"
          loading={starting}
          disabled={actionDisabled}
          onClick={onStart}
          style={{ marginTop: 24 }}
        >
          {actionLabel}
        </Button>
      </Card>
    </section>
  );
}

function QuizWorkspace({
  title,
  attempt,
  canWrite,
  onAttemptChange,
  onSubmit,
}: {
  title: string;
  attempt: QuizAttempt;
  canWrite: boolean;
  onAttemptChange: (attempt: QuizAttempt) => void;
  onSubmit: (result: QuizSubmitResult) => void;
}) {
  const { message } = App.useApp();
  const deadlineAnchorRef = useRef<number | null>(null);
  const warnedRef = useRef(false);

  const [remaining, setRemaining] = useState(() =>
    typeof attempt.remaining_seconds === "number" && Number.isFinite(attempt.remaining_seconds)
      ? Math.max(0, Math.floor(attempt.remaining_seconds))
      : Math.max(0, Math.floor((new Date(attempt.end_at).getTime() - Date.now()) / 1000)),
  );
  const [active, setActive] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [expired, setExpired] = useState(() => remaining === 0);
  const [submitting, setSubmitting] = useState(false);

  const question = attempt.questions[active];
  const answered = attempt.questions.filter((item) => (item.selected_option_ids?.length ?? 0) > 0).length;

  useEffect(() => {
    const nextInitial =
      typeof attempt.remaining_seconds === "number" && Number.isFinite(attempt.remaining_seconds)
        ? Math.max(0, Math.floor(attempt.remaining_seconds))
        : Math.max(0, Math.floor((new Date(attempt.end_at).getTime() - Date.now()) / 1000));
    deadlineAnchorRef.current = Date.now() + nextInitial * 1000;
  }, [attempt.attempt_id, attempt.end_at, attempt.remaining_seconds]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (deadlineAnchorRef.current == null) return;
      const next = Math.max(0, Math.ceil((deadlineAnchorRef.current - Date.now()) / 1000));
      setRemaining(next);
      if (next === 0) setExpired(true);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [attempt.attempt_id]);

  useEffect(() => {
    if (!expired) return;
    let activeRequest = true;
    let timer: number | undefined;
    if (!warnedRef.current) {
      warnedRef.current = true;
      message.warning("Time's up. Waiting for the server to complete your attempt.");
    }
    const poll = async () => {
      try {
        const latest = await getQuizAttempt(attempt.attempt_id);
        if (!activeRequest) return;
        if (latest.status === "SUBMITTED") {
          const authoritativeResult = await getQuizAttemptResult(attempt.attempt_id);
          if (!activeRequest) return;
          onSubmit(authoritativeResult);
          return;
        }
        onAttemptChange(latest);
        timer = window.setTimeout(() => void poll(), 2000);
      } catch {
        if (activeRequest) timer = window.setTimeout(() => void poll(), 2000);
      }
    };
    void poll();
    return () => {
      activeRequest = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
    // The parent owns these callbacks; they intentionally remain stable for one attempt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expired, attempt.attempt_id, message]);

  async function choose(questionItem: QuizQuestion, selected: string[]) {
    if (!canWrite || expired) return;
    const previous = attempt;
    setSaveState("saving");
    onAttemptChange({
      ...attempt,
      questions: attempt.questions.map((item) =>
        item.question_id === questionItem.question_id ? { ...item, selected_option_ids: selected } : item,
      ),
    });
    try {
      if (selected.length) await saveQuizAnswer(attempt.attempt_id, questionItem.question_id, selected);
      else await clearQuizAnswer(attempt.attempt_id, questionItem.question_id);
      setSaveState("saved");
    } catch (cause) {
      onAttemptChange(previous);
      setSaveState("error");
      message.error(normalizeApiError(cause).message);
    }
  }

  async function submit() {
    if (!canWrite || expired || submitting) return;
    setSubmitting(true);
    try {
      onSubmit(await submitQuizAttempt(attempt.attempt_id));
    } catch (cause) {
      message.error(normalizeApiError(cause).message);
    } finally {
      setSubmitting(false);
    }
  }

  if (!question) return <Empty description="This quiz has no questions yet." />;
  const selected = question.selected_option_ids ?? [];
  return (
    <section style={{ marginTop: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "center" }}>
        <div>
          <Typography.Title level={2} style={{ marginBottom: 4 }}>{title}</Typography.Title>
          <Typography.Text type="secondary">{answered} of {attempt.questions.length} answered</Typography.Text>
        </div>
        <Tag color={remaining <= 60 ? "red" : "blue"}>
          <ClockCircleOutlined /> {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}
        </Tag>
      </div>
      <Typography.Text type={saveState === "error" ? "danger" : "secondary"}>
        {saveState === "saving" ? "Saving…" : saveState === "error" ? "Save failed" : "Saved"}
      </Typography.Text>
      <Progress percent={attempt.questions.length ? Math.round((answered / attempt.questions.length) * 100) : 0} showInfo={false} />
      <Card title={`Question ${active + 1} of ${attempt.questions.length}`} style={{ marginTop: 20 }}>
        <Typography.Paragraph>{question.content}</Typography.Paragraph>
        {question.question_type === "MCQ_MULTIPLE" ? (
          <Checkbox.Group
            disabled={!canWrite || expired}
            value={selected}
            onChange={(values) => void choose(question, values.map(String))}
            options={question.options.map((option) => ({ label: option.content, value: option.option_id }))}
          />
        ) : (
          <Radio.Group
            disabled={!canWrite || expired}
            value={selected[0]}
            onChange={(event) => void choose(question, [event.target.value])}
            options={question.options.map((option) => ({ label: option.content, value: option.option_id }))}
          />
        )}
      </Card>
      <div style={{ display: "flex", gap: 8, justifyContent: "space-between", marginTop: 20 }}>
        <Button disabled={expired || active === 0} onClick={() => setActive((value) => value - 1)}>Previous</Button>
        <div>
          {attempt.questions.map((item, index) => (
            <Button
              disabled={expired}
              key={item.question_id}
              type={index === active ? "primary" : "default"}
              icon={item.selected_option_ids?.length ? <CheckCircleOutlined /> : undefined}
              onClick={() => setActive(index)}
            >
              {index + 1}
            </Button>
          ))}
        </div>
        {active < attempt.questions.length - 1 ? (
          <Button disabled={expired} type="primary" onClick={() => setActive((value) => value + 1)}>Next</Button>
        ) : (
          <Button disabled={!canWrite || expired} type="primary" onClick={() => setConfirmOpen(true)}>Finish attempt…</Button>
        )}
      </div>
      <Modal
        open={confirmOpen && canWrite && !expired}
        title="Submit attempt?"
        onCancel={() => setConfirmOpen(false)}
        onOk={() => {
          setConfirmOpen(false);
          void submit();
        }}
        okText="Submit"
        confirmLoading={submitting}
      >
        <p>You have answered {answered} of {attempt.questions.length} questions.</p>
        <p>Unanswered questions score zero. You cannot resume this attempt after submitting.</p>
      </Modal>
    </section>
  );
}

function QuizError({ status, text }: { status: number; text: string }) {
  const title = status === 401
    ? "Please sign in again"
    : status === 403
      ? "You do not have access to this quiz"
      : status === 404
        ? "Quiz unavailable"
        : status === 409
          ? "Quiz unavailable or attempt limit reached"
          : status === 429
            ? "Too many requests"
            : status === 503
              ? "Quiz service unavailable"
              : "Could not load quiz";
  return <Alert type="error" showIcon title={title} description={text} style={{ marginTop: 24 }} />;
}
