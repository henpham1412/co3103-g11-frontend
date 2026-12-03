import { chartColors } from "@/components/polish/chartPalette";
import { CourseCover } from "@/components/polish/CourseCover";
import { useCallback, useState } from "react";
import { ArrowRightOutlined, BookOutlined, HistoryOutlined } from "@ant-design/icons";
import { Alert, Button, Pagination, Select, Skeleton, Tag } from "antd";
import { Link } from "react-router-dom";
import StudentWorkspaceLayout from "@/components/layout/StudentWorkspaceLayout";
import { DashboardEmpty, DashboardHero, DashboardMetric, MetricChart } from "@/components/polish/DashboardVisuals";
import { getStudentClassesPage } from "../api/classApi";
import { getAssessmentHistory } from "../api/quizApi";
import { useProgressResource } from "../hooks/useProgressResource";
import type { StudentClassSummary } from "../types";

const PAGE_SIZE = 12;

export default function StudentDashboardPage() {
  const [page, setPage] = useState(1);
  const [selectedClass, setSelectedClass] = useState<string>();
  const loadClasses = useCallback((signal: AbortSignal) => getStudentClassesPage({ page, size: PAGE_SIZE }, signal), [page]);
  const loadHistory = useCallback((signal: AbortSignal) => getAssessmentHistory(signal, { page: 1, size: 1 }), []);
  const classes = useProgressResource(String(page), loadClasses);
  const history = useProgressResource("assessment-total", loadHistory);
  const enrolled = classes.data?.items.filter(item => item.membership_status === "ACTIVE") ?? [];
  const pending = classes.data?.items.filter(item => item.membership_status === "PENDING") ?? [];
  const ready = enrolled.find(item => item.class_status === "ACTIVE" && item.progress?.status === "IN_PROGRESS" && item.progress.eligible_lessons > 0);
  const chartClass = enrolled.find(item => item.class_id === selectedClass) ?? enrolled[0];
  const progress = chartClass?.progress;

  return <StudentWorkspaceLayout currentPage="Dashboard">
    <main className="polish-dashboard">
      <DashboardHero title="My learning" description="Pick up where you left off, check your progress, or find your next class."
        action={<>
          {ready ? <Link className="learning-cta" to={"/classes/" + ready.class_id + "/progress"}>Continue learning <ArrowRightOutlined /></Link> :
            <Link className="learning-cta" to="/classes">Browse classes <ArrowRightOutlined /></Link>}
          <Link className="learning-cta learning-cta--quiet" to="/assessment-history"><HistoryOutlined /> Assessment History</Link>
        </>} />

      <section className="dashboard-metrics dashboard-metrics--student" aria-label="Learning overview">
        <DashboardMetric label="Classes and requests" icon={<BookOutlined />} value={classes.data?.total_items}
          loading={classes.loading} detail="Enrolled classes and pending requests" />
        <DashboardMetric label="Assessment records" icon={<HistoryOutlined />} value={history.data?.total_items}
          loading={history.loading} tone="lilac" detail="Visible quiz attempts and assignment submissions" />
      </section>
      {history.error && <Alert type="warning" showIcon title="Assessment total is unavailable"
        action={<Button size="small" onClick={history.retry}>Retry total</Button>} />}

      {classes.loading ? <section className="dashboard-panel" aria-label="Loading classes"><Skeleton active /></section>
        : classes.error ? <Alert showIcon type="error" title="Could not load your classes" description={classes.error}
          action={<Button onClick={classes.retry}>Retry</Button>} />
        : <>
          {enrolled.length > 0 && <section className="dashboard-panel">
            <div className="dashboard-heading"><h2>Learning progress</h2>
              <Select aria-label="Class progress" value={chartClass?.class_id}
                onChange={setSelectedClass} options={enrolled.map(item => ({ value: item.class_id, label: item.title }))}
                className="dashboard-class-picker" />
            </div>
            {progress && progress.eligible_lessons > 0 ? <MetricChart key={chartClass?.class_id} kind="ring"
              title={chartClass?.title ?? "Lesson progress"} center={progress.progress_percentage + "%"}
              subtitle="Published lessons" data={[
                { label: "Completed", value: progress.completed_lessons, color: chartColors[0] },
                { label: "Remaining", value: progress.eligible_lessons - progress.completed_lessons, color: chartColors[2] },
              ]} /> : <p>No published lessons are available for this class.</p>}
          </section>}

          <section aria-label="Enrolled classes">
            <div className="dashboard-heading"><h2>Enrolled classes</h2><Link to="/classes">Open class catalog <ArrowRightOutlined /></Link></div>
            {enrolled.length ? <div className="dashboard-course-grid">{enrolled.map(item => <StudentCourse key={item.class_id} item={item} />)}</div> :
              <DashboardEmpty title="No enrolled classes on this page"><Link to="/classes">Find a class</Link></DashboardEmpty>}
          </section>

          {pending.length > 0 && <section className="dashboard-panel" aria-label="Pending memberships">
            <div className="dashboard-heading"><h2>Pending requests</h2></div>
            <ul className="dashboard-queue">{pending.map(item => <li key={item.class_id}>
              <Link to={"/classes/" + item.class_id}>
                <span>{item.title} · {item.class_code}</span>
                <Tag color="gold">Pending approval</Tag>
              </Link>
            </li>)}</ul>
          </section>}

          {classes.data && classes.data.total_items > PAGE_SIZE && <Pagination
            current={page} pageSize={PAGE_SIZE} total={classes.data.total_items} showSizeChanger={false} onChange={setPage} />}
        </>}
    </main>
  </StudentWorkspaceLayout>;
}

function StudentCourse({ item }: { item: StudentClassSummary }) {
  const base = "/classes/" + item.class_id;
  const archived = item.class_status === "ARCHIVED";
  const progress = item.progress;
  const hasLessons = !!progress?.eligible_lessons;
  return <article className="dashboard-course">
    <div className="dashboard-course__image">
      <CourseCover src={item.thumbnail_url} courseKey={item.class_code} />
      <span className="dashboard-course__code">{item.class_code}</span>
    </div>
    <div className="dashboard-course__body">
      <h3><Link to={base}>{item.title}</Link></h3>
      <small>{item.tutor.full_name}</small>
      <div>{archived ? <Tag>Archived</Tag> : progress?.status === "COMPLETED" ? <Tag color="green">Completed</Tag> :
        hasLessons && <Tag color="blue">In progress</Tag>}</div>
      {hasLessons && progress ? <>
        <small>{progress.completed_lessons} of {progress.eligible_lessons} lessons complete</small>
        <div className="dashboard-inline-progress" role="progressbar" aria-label={item.title + " progress"}
          aria-valuenow={progress.progress_percentage} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ transform: "scaleX(" + progress.progress_percentage / 100 + ")" }} />
        </div>
      </> : <small>No published lessons yet</small>}
      <div className="dashboard-course__actions">
        <Link className="dashboard-course__link" to={archived || !hasLessons ? base : base + "/progress"}>
          {archived ? "Review archived class" : !hasLessons ? "Open class outline" :
            progress?.status === "COMPLETED" ? "Review progress" : "Continue learning"} <ArrowRightOutlined />
        </Link>
      </div>
    </div>
  </article>;
}
