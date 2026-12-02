import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, Col, Empty, Pagination, Progress, Row, Space, Spin, Tag, Typography } from "antd";
import { ArrowRightOutlined, BookOutlined, HistoryOutlined } from "@ant-design/icons";
import { Link } from "react-router-dom";

import { normalizeApiError } from "@/api/apiError";
import StudentWorkspaceLayout from "@/components/layout/StudentWorkspaceLayout";
import { getStudentClassesPage } from "../api/classApi";
import type { StudentClassesPage, StudentClassSummary } from "../types";

const PAGE_SIZE = 12;

function renderProgressArea(item: StudentClassSummary) {
  if (item.membership_status === "PENDING") {
    return (
      <Typography.Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0 }}>
        Your join request is awaiting tutor approval.
      </Typography.Paragraph>
    );
  }

  const progress = item.progress;
  if (!progress || progress.eligible_lessons === 0) {
    return (
      <Typography.Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0 }}>
        No published lessons are available in this class yet.
      </Typography.Paragraph>
    );
  }

  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <Typography.Text>
          {progress.completed_lessons} of {progress.eligible_lessons} lessons complete
        </Typography.Text>
        <Tag color={progress.status === "COMPLETED" ? "green" : "blue"}>
          {progress.status === "COMPLETED" ? "Completed" : "In progress"}
        </Tag>
      </div>
      <Progress percent={progress.progress_percentage} style={{ marginTop: 6, marginBottom: 0 }} />
    </div>
  );
}

function renderActionButton(item: StudentClassSummary) {
  if (item.membership_status === "PENDING") {
    return (
      <Link to={`/classes/${item.class_id}`}>
        <Button>View class details</Button>
      </Link>
    );
  }

  const archived = item.class_status === "ARCHIVED";
  const hasEligibleLessons = (item.progress?.eligible_lessons ?? 0) > 0;
  const completed = item.progress?.status === "COMPLETED";

  if (archived) {
    return (
      <Link to={`/classes/${item.class_id}`}>
        <Button>Review archived class</Button>
      </Link>
    );
  }

  if (!hasEligibleLessons) {
    return (
      <Link to={`/classes/${item.class_id}`}>
        <Button>Open class outline</Button>
      </Link>
    );
  }

  return (
    <Space wrap>
      <Link to={`/classes/${item.class_id}/progress`}>
        <Button type="primary" icon={<ArrowRightOutlined />}>
          {completed ? "Review progress" : "Continue learning"}
        </Button>
      </Link>
      <Link to={`/classes/${item.class_id}`}>
        <Button>Class outline</Button>
      </Link>
    </Space>
  );
}

export default function StudentDashboardPage() {
  const [page, setPage] = useState(1);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [data, setData] = useState<StudentClassesPage | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const requestKey = `${page}:${reloadNonce}`;
  const loading = loadedKey !== requestKey;

  const retry = useCallback(() => {
    setError(null);
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getStudentClassesPage({ page, size: PAGE_SIZE }, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setData(result);
        setError(null);
        setLoadedKey(requestKey);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(normalizeApiError(cause, "/me/classes").message);
        setLoadedKey(requestKey);
      });
    return () => controller.abort();
  }, [page, reloadNonce, requestKey]);

  const items = data?.items ?? [];
  const enrolledClasses = items.filter((item) => item.membership_status === "ACTIVE");
  const pendingClasses = items.filter((item) => item.membership_status === "PENDING");

  return (
    <StudentWorkspaceLayout currentPage="Dashboard">
      <main style={{ maxWidth: 1200, margin: "0 auto", padding: 32 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap", marginBottom: 24 }}>
          <div>
            <Typography.Title level={2} style={{ marginTop: 0, marginBottom: 4 }}>
              Student Dashboard
            </Typography.Title>
            <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
              Resume your active classes, track pending enrollment requests, and review assessment results.
            </Typography.Paragraph>
          </div>
          <Space wrap>
            <Link to="/classes">
              <Button type="primary" icon={<BookOutlined />}>Browse Class Catalog</Button>
            </Link>
            <Link to="/assessment-history">
              <Button icon={<HistoryOutlined />}>Assessment History</Button>
            </Link>
          </Space>
        </div>

        {loading ? (
          <div role="status" style={{ padding: 48, textAlign: "center" }}>
            <Spin />
            <span style={{ marginLeft: 12 }}>Loading your classes…</span>
          </div>
        ) : error ? (
          <Alert
            type="error"
            showIcon
            title="Could not load your classes"
            description={error}
            action={<Button onClick={retry}>Retry</Button>}
          />
        ) : items.length === 0 ? (
          <Card>
            <Empty
              description="You are not enrolled in any classes yet."
            >
              <Link to="/classes">
                <Button type="primary">Explore Class Catalog</Button>
              </Link>
            </Empty>
          </Card>
        ) : (
          <Space orientation="vertical" size={24} style={{ width: "100%" }}>
            {enrolledClasses.length > 0 && (
              <section aria-labelledby="enrolled-classes-heading">
                <Typography.Title id="enrolled-classes-heading" level={4} style={{ marginTop: 0 }}>
                  Enrolled classes
                </Typography.Title>
                <Row gutter={[16, 16]}>
                  {enrolledClasses.map((item) => (
                    <Col xs={24} md={12} key={item.class_id}>
                      <Card style={{ height: "100%" }}>
                        <Space wrap size={6} style={{ marginBottom: 8 }}>
                          <Tag>{item.class_code}</Tag>
                          <Tag color="green">Enrolled</Tag>
                          {item.class_status === "ARCHIVED" && <Tag color="default">Archived</Tag>}
                        </Space>
                        <Typography.Title level={4} style={{ margin: "4px 0" }}>
                          <Link to={`/classes/${item.class_id}`}>{item.title}</Link>
                        </Typography.Title>
                        <Typography.Text type="secondary">
                          Tutor: {item.tutor.full_name}
                        </Typography.Text>
                        {renderProgressArea(item)}
                        <div style={{ marginTop: 16 }}>
                          {renderActionButton(item)}
                        </div>
                      </Card>
                    </Col>
                  ))}
                </Row>
              </section>
            )}

            {pendingClasses.length > 0 && (
              <section aria-labelledby="pending-requests-heading">
                <Typography.Title id="pending-requests-heading" level={4} style={{ marginTop: 0 }}>
                  Pending enrollment requests
                </Typography.Title>
                <Row gutter={[16, 16]}>
                  {pendingClasses.map((item) => (
                    <Col xs={24} md={12} key={item.class_id}>
                      <Card style={{ height: "100%" }}>
                        <Space wrap size={6} style={{ marginBottom: 8 }}>
                          <Tag>{item.class_code}</Tag>
                          <Tag color="orange">Pending approval</Tag>
                          {item.class_status === "ARCHIVED" && <Tag color="default">Archived</Tag>}
                        </Space>
                        <Typography.Title level={4} style={{ margin: "4px 0" }}>
                          <Link to={`/classes/${item.class_id}`}>{item.title}</Link>
                        </Typography.Title>
                        <Typography.Text type="secondary">
                          Tutor: {item.tutor.full_name}
                        </Typography.Text>
                        {renderProgressArea(item)}
                        <div style={{ marginTop: 16 }}>
                          {renderActionButton(item)}
                        </div>
                      </Card>
                    </Col>
                  ))}
                </Row>
              </section>
            )}

            {data && data.total_items > PAGE_SIZE && (
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <Pagination
                  current={page}
                  pageSize={PAGE_SIZE}
                  total={data.total_items}
                  showSizeChanger={false}
                  onChange={setPage}
                />
              </div>
            )}
          </Space>
        )}
      </main>
    </StudentWorkspaceLayout>
  );
}
