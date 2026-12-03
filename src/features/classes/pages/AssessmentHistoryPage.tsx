import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Alert, App, Button, Card, Empty, Pagination, Segmented, Select, Space, Spin, Table, Tag, Typography } from "antd";
import { ClockCircleOutlined, DownloadOutlined, EyeOutlined } from "@ant-design/icons";
import { Link } from "react-router-dom";
import { normalizeApiError } from "@/api/apiError";
import StudentWorkspaceLayout from "../../../components/layout/StudentWorkspaceLayout";
import { downloadStudentSubmission, triggerBlobDownload } from "../api/assignmentApi";
import { getStudentClassesPage } from "../api/classApi";
import { getAssessmentHistory, type AssessmentHistoryQuery } from "../api/quizApi";
import QuizResultDrawer from "../components/QuizResultDrawer";
import { useProgressResource } from "../hooks/useProgressResource";
import type { AssessmentHistoryItem } from "../quiz-types";
import type { StudentClassSummary } from "../types";
import "./assessment-history.css";

const PAGE_SIZE = 20;

type TypeFilter = "ALL" | "QUIZ" | "ASSIGNMENT";

function statusTag(item: AssessmentHistoryItem) {
  if (item.type === "ASSIGNMENT") {
    if (item.status === "GRADED") return <Tag color="green">Graded</Tag>;
    return <Tag>Submitted · awaiting grade</Tag>;
  }
  if (item.status === "IN_PROGRESS") return <Tag>In progress</Tag>;
  if (item.score == null) return <Tag>Submitted · awaiting grade</Tag>;
  return <Tag color="green">Submitted · graded</Tag>;
}

// The wide table shares the viewport with the Student sidebar above 760px.
const compactQuery = "(max-width: 1199px)";
const compactSnapshot = () => window.matchMedia(compactQuery).matches;
function subscribeToCompactLayout(listener: () => void) {
  const media = window.matchMedia(compactQuery);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

function AssessmentType({ type }: { type: AssessmentHistoryItem["type"] }) {
  return <Tag color={type === "QUIZ" ? "blue" : "orange"}>{type === "QUIZ" ? "Quiz" : "Assignment"}</Tag>;
}

function AssessmentTitle({ item }: { item: AssessmentHistoryItem }) {
  return item.lesson_id
    ? <Link to={`/classes/${item.class_id}/lessons/${item.lesson_id}/activities/${item.activity_id}`}>{item.activity_title}</Link>
    : item.activity_title;
}

function AssessmentClass({ item }: { item: AssessmentHistoryItem }) {
  return <Space size={6} wrap>
    <Link to={`/classes/${item.class_id}`}>{item.class_title || "View class"}</Link>
    {item.class_status === "ARCHIVED" && <Tag>Archived</Tag>}
  </Space>;
}

function AssessmentStatus({ item }: { item: AssessmentHistoryItem }) {
  return <Space size={4} wrap>
    {statusTag(item)}
    {item.is_late && <Tag color="orange"><ClockCircleOutlined /> Late</Tag>}
    {item.auto_submitted && <Tag color="orange">Auto-submitted</Tag>}
  </Space>;
}

const attemptLabel = (item: AssessmentHistoryItem) =>
  item.type === "QUIZ" ? `Attempt ${item.attempt_number ?? "—"}` : "Submission";
const scoreLabel = (score: number | null) => score == null ? "—" : `${score}%`;
const submittedLabel = (value: string | null) => value ? new Date(value).toLocaleString() : "—";

function FinalGrade({ item }: { item: AssessmentHistoryItem }) {
  if (item.type !== "QUIZ" || item.final_score == null) return null;
  return <Typography.Text type="secondary" className="assessment-history__final">
    <span>Final: {scoreLabel(item.final_score)}</span>
    {item.passed != null && <Tag color={item.passed ? "green" : "red"}>{item.passed ? "Passed" : "Not passed"}</Tag>}
  </Typography.Text>;
}

export default function AssessmentHistoryPage() {
  const { message } = App.useApp();
  const compact = useSyncExternalStore(subscribeToCompactLayout, compactSnapshot, () => false);
  const [page, setPage] = useState(1);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");
  const [classFilter, setClassFilter] = useState<string>("ALL");
  const [classes, setClasses] = useState<StudentClassSummary[]>([]);
  const [selectedQuizResult, setSelectedQuizResult] = useState<{ attemptId: string; title: string } | null>(null);
  const [downloadingSubmissionId, setDownloadingSubmissionId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function loadClasses() {
      const options: StudentClassSummary[] = [];
      let totalPages = 1;
      for (let page = 1; page <= totalPages; page++) {
        const result = await getStudentClassesPage({ page, size: 100 }, controller.signal);
        if (controller.signal.aborted) return;
        options.push(...result.items.filter((item) => item.membership_status === "ACTIVE"));
        totalPages = result.total_pages;
      }
      setClasses(options);
    }
    void loadClasses().catch(() => undefined);
    return () => controller.abort();
  }, []);

  const load = useCallback(
    (signal: AbortSignal) => {
      const query: AssessmentHistoryQuery = { page, size: PAGE_SIZE };
      if (typeFilter !== "ALL") query.type = typeFilter;
      if (classFilter !== "ALL") query.class_id = classFilter;
      return getAssessmentHistory(signal, query);
    },
    [page, typeFilter, classFilter],
  );

  const resourceKey = `${page}:${typeFilter}:${classFilter}`;
  const { data, loading, error, retry } = useProgressResource(resourceKey, load);

  const classOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const cls of classes) {
      seen.set(cls.class_id, `${cls.class_code} · ${cls.title}${cls.class_status === "ARCHIVED" ? " (Archived)" : ""}`);
    }
    for (const item of data?.items ?? []) {
      if (item.class_id && !seen.has(item.class_id)) {
        seen.set(item.class_id, item.class_title || item.class_id);
      }
    }
    return [
      { value: "ALL", label: "All classes" },
      ...Array.from(seen.entries()).map(([value, label]) => ({ value, label })),
    ];
  }, [classes, data]);

  async function handleDownloadSubmission(item: AssessmentHistoryItem) {
    if (!item.submission_id) return;
    setDownloadingSubmissionId(item.submission_id);
    try {
      const { blob, filename } = await downloadStudentSubmission(
        item.submission_id,
        item.file_name ?? undefined,
      );
      triggerBlobDownload(blob, filename);
    } catch (cause: unknown) {
      message.error(`Could not download submission: ${normalizeApiError(cause).message}`);
    } finally {
      setDownloadingSubmissionId(null);
    }
  }

  const rowKey = (item: AssessmentHistoryItem) =>
    item.type === "ASSIGNMENT" && item.submission_id
      ? `asg:${item.submission_id}`
      : `quiz:${item.attempt_id ?? item.activity_id}`;

  function renderAction(item: AssessmentHistoryItem) {
    const attemptId = item.attempt_id;
    if (item.type === "QUIZ" && item.status === "SUBMITTED" && attemptId && item.class_status !== "ARCHIVED") {
      return <Button size="small" icon={<EyeOutlined aria-hidden="true" />}
        onClick={() => setSelectedQuizResult({ attemptId, title: item.activity_title })}>View result</Button>;
    }
    if (item.type === "ASSIGNMENT" && item.submission_id) {
      return <Button size="small" icon={<DownloadOutlined aria-hidden="true" />} loading={downloadingSubmissionId === item.submission_id}
        onClick={() => void handleDownloadSubmission(item)}>Download file</Button>;
    }
    return null;
  }

  return (
    <StudentWorkspaceLayout currentPage="Assessment History">
      <main className="assessment-history">
        <Typography.Title level={2}>Assessment history</Typography.Title>
        <Typography.Paragraph type="secondary">
          Your quiz attempts and assignment submissions across classes.
        </Typography.Paragraph>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
            marginBottom: 16,
          }}
        >
          <Segmented<TypeFilter>
            aria-label="Filter by assessment type"
            value={typeFilter}
            options={[
              { label: "All", value: "ALL" },
              { label: "Quizzes", value: "QUIZ" },
              { label: "Assignments", value: "ASSIGNMENT" },
            ]}
            onChange={(value) => {
              setTypeFilter(value);
              setPage(1);
            }}
          />
          <Select
            aria-label="Filter by class"
            value={classFilter}
            options={classOptions}
            showSearch={{ optionFilterProp: "label" }}
            className="assessment-history__class-filter"
            onChange={(value) => {
              setClassFilter(value);
              setPage(1);
            }}
          />
        </div>

        {loading ? (
          <div role="status"><Spin /> Loading history…</div>
        ) : error ? (
          <Alert
            type="error"
            showIcon
            title="Could not load assessment history"
            description={error}
            action={<Button onClick={retry}>Try again</Button>}
          />
        ) : (
          <Card className="assessment-history__results">
            {data?.items.length ? compact ? (
              <ul className="assessment-history__records" aria-label="Assessment records">
                {data.items.map(item => {
                  const action = renderAction(item);
                  return <li key={rowKey(item)}>
                    <div className="assessment-history__record-type"><AssessmentType type={item.type} /></div>
                    <h3><AssessmentTitle item={item} /></h3>
                    <dl className="assessment-history__record-fields">
                      <div><dt>Class</dt><dd><AssessmentClass item={item} /></dd></div>
                      <div><dt>Attempt / Submission</dt><dd>{attemptLabel(item)}</dd></div>
                      <div><dt>Score</dt><dd>{scoreLabel(item.score)}<FinalGrade item={item} /></dd></div>
                      <div><dt>Status</dt><dd><AssessmentStatus item={item} /></dd></div>
                      <div><dt>Submitted</dt><dd>{submittedLabel(item.submitted_at)}</dd></div>
                      <div className="assessment-history__feedback"><dt>Feedback</dt><dd>{item.feedback ?? "—"}</dd></div>
                    </dl>
                    {action && <div className="assessment-history__action">{action}</div>}
                  </li>;
                })}
              </ul>
            ) : (
              <Table<AssessmentHistoryItem>
                rowKey={rowKey}
                dataSource={data.items}
                pagination={false}
                scroll={{ x: 1030 }}
                columns={[
                  { title: "Type", width: 105, render: (_, item) => <AssessmentType type={item.type} /> },
                  { title: "Title", render: (_, item) => <AssessmentTitle item={item} /> },
                  { title: "Class", render: (_, item) => <AssessmentClass item={item} /> },
                  { title: "Record", width: 95, render: (_, item) => attemptLabel(item) },
                  { title: "Score", width: 103, render: (_, item) => <>{scoreLabel(item.score)}<FinalGrade item={item} /></> },
                  { title: "Status", width: 195, render: (_, item) => <AssessmentStatus item={item} /> },
                  { title: "Submitted", dataIndex: "submitted_at", width: 138, render: submittedLabel },
                  { title: "Feedback", dataIndex: "feedback", render: (value: string | null) => value ?? "—" },
                  { title: "Details", width: 140, render: (_, item) => renderAction(item) ?? "—" },
                ]}
              />
            ) : (
              <Empty description="No assessment history on this page." />
            )}
            {data && data.total_items > 0 && (
              <Pagination
                current={page}
                pageSize={PAGE_SIZE}
                total={data.total_items}
                showSizeChanger={false}
                onChange={setPage}
                style={{ marginTop: 16 }}
              />
            )}
            {page > 1 && !data?.items.length && (
              <Button onClick={() => setPage(1)}>Back to first page</Button>
            )}
          </Card>
        )}
        <QuizResultDrawer
          attemptId={selectedQuizResult?.attemptId ?? null}
          title={selectedQuizResult?.title}
          onClose={() => setSelectedQuizResult(null)}
        />
      </main>
    </StudentWorkspaceLayout>
  );
}
