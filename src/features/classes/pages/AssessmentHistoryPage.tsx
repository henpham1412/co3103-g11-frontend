import { useCallback, useEffect, useMemo, useState } from "react";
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

export default function AssessmentHistoryPage() {
  const { message } = App.useApp();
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

  return (
    <StudentWorkspaceLayout currentPage="Assessment History">
      <main style={{ maxWidth: 1200, margin: "0 auto", padding: 32 }}>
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
            style={{ minWidth: 240 }}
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
          <Card>
            {data?.items.length ? (
              <Table
                rowKey={rowKey}
                dataSource={data.items}
                pagination={false}
                columns={[
                  {
                    title: "Type",
                    dataIndex: "type",
                    render: (type: AssessmentHistoryItem["type"]) => (
                      <Tag color={type === "QUIZ" ? "blue" : "orange"}>
                        {type === "QUIZ" ? "Quiz" : "Assignment"}
                      </Tag>
                    ),
                  },
                  {
                    title: "Title",
                    dataIndex: "activity_title",
                    render: (title: string, item: AssessmentHistoryItem) =>
                      item.lesson_id ? (
                        <Link to={`/classes/${item.class_id}/lessons/${item.lesson_id}/activities/${item.activity_id}`}>
                          {title}
                        </Link>
                      ) : (
                        title
                      ),
                  },
                  {
                    title: "Class",
                    dataIndex: "class_id",
                    render: (id: string, item: AssessmentHistoryItem) => (
                      <Space size={6} wrap>
                        <Link to={`/classes/${id}`}>{item.class_title || "View class"}</Link>
                        {item.class_status === "ARCHIVED" && <Tag color="default">Archived</Tag>}
                      </Space>
                    ),
                  },
                  {
                    title: "Attempt / Submission",
                    render: (_: unknown, item: AssessmentHistoryItem) =>
                      item.type === "QUIZ" ? `Attempt ${item.attempt_number ?? "—"}` : "Submission",
                  },
                  {
                    title: "Score",
                    dataIndex: "score",
                    render: (value: number | null, item: AssessmentHistoryItem) => (
                      <div>
                        <div>{value == null ? "—" : `${value}%`}</div>
                        {item.type === "QUIZ" && item.final_score != null && (
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            Final: {item.final_score}%
                            {item.passed != null ? ` · ${item.passed ? "Passed" : "Not passed"}` : ""}
                          </Typography.Text>
                        )}
                      </div>
                    ),
                  },
                  {
                    title: "Status",
                    render: (_: unknown, item: AssessmentHistoryItem) => (
                      <Space size={4} wrap>
                        {statusTag(item)}
                        {item.is_late && (
                          <Tag color="orange">
                            <ClockCircleOutlined /> Late
                          </Tag>
                        )}
                        {item.auto_submitted && <Tag color="orange">Auto-submitted</Tag>}
                      </Space>
                    ),
                  },
                  {
                    title: "Submitted",
                    dataIndex: "submitted_at",
                    render: (value: string | null) =>
                      value ? new Date(value).toLocaleString() : "—",
                  },
                  {
                    title: "Feedback",
                    dataIndex: "feedback",
                    render: (value: string | null) => value ?? "—",
                  },
                  {
                    title: "Details",
                    render: (_: unknown, item: AssessmentHistoryItem) => {
                      if (item.type === "QUIZ" && item.status === "SUBMITTED" && item.attempt_id && item.class_status !== "ARCHIVED") {
                        return (
                          <Button
                            size="small"
                            icon={<EyeOutlined />}
                            onClick={() =>
                              setSelectedQuizResult({
                                attemptId: item.attempt_id!,
                                title: item.activity_title,
                              })
                            }
                          >
                            View result
                          </Button>
                        );
                      }
                      if (item.type === "ASSIGNMENT" && item.submission_id) {
                        return (
                          <Button
                            size="small"
                            icon={<DownloadOutlined />}
                            loading={downloadingSubmissionId === item.submission_id}
                            onClick={() => void handleDownloadSubmission(item)}
                          >
                            Download file
                          </Button>
                        );
                      }
                      return "—";
                    },
                  },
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
