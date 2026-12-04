import { chartColors } from "@/components/polish/chartPalette";
import { CourseCover } from "@/components/polish/CourseCover";
import { useCallback } from "react";
import { ArrowRightOutlined, BookOutlined, CheckSquareOutlined, TeamOutlined, UserAddOutlined } from "@ant-design/icons";
import { Alert, Button, Skeleton, Tag } from "antd";
import { Link } from "react-router-dom";
import TutorWorkspaceLayout from "@/components/layout/TutorWorkspaceLayout";
import { DashboardEmpty, DashboardHero, DashboardMetric, MetricChart } from "@/components/polish/DashboardVisuals";
import { useProgressResource } from "@/features/classes/hooks/useProgressResource";
import { getTutorClasses, getTutorDashboardSummary } from "../api/tutorClassApi";

export default function TutorDashboardPage() {
  const loadSummary = useCallback((signal: AbortSignal) => getTutorDashboardSummary(signal), []);
  const loadClasses = useCallback((signal: AbortSignal) => getTutorClasses({ page: 1, size: 6, sort: "created_at,desc" }, signal), []);
  const summary = useProgressResource("tutor-dashboard-summary", loadSummary);
  const classes = useProgressResource("tutor-dashboard-classes", loadClasses);
  const data = summary.data;
  const completion = data?.eligible_active_memberships
    ? Math.round(data.completed_memberships * 100 / data.eligible_active_memberships) : undefined;
  const editable = classes.data?.items.find(item => item.status === "ACTIVE");

  return <TutorWorkspaceLayout currentPage="Dashboard">
    <main className="polish-dashboard">
      <DashboardHero title="Teaching overview" variant="tutor"
        description="See what needs your attention and keep your classes moving."
        action={<>
          <Link to="/tutor/classes" className="learning-cta">Manage classes <ArrowRightOutlined /></Link>
          {editable && <Link to={"/tutor/classes/" + editable.class_id + "/content"} className="learning-cta learning-cta--quiet">Manage content</Link>}
        </>} />

      {summary.error && <Alert type="warning" showIcon title="Dashboard totals are unavailable" description={summary.error}
        action={<Button size="small" onClick={summary.retry}>Retry totals</Button>} />}
      <section className="dashboard-metrics" aria-label="Teaching metrics">
        <DashboardMetric label="Active classes" icon={<BookOutlined />} value={data?.active_classes} loading={summary.loading}
          detail={data ? data.archived_classes + " archived" : "Owned classes"} />
        <DashboardMetric label="Active enrollments" icon={<TeamOutlined />} value={data?.active_enrollments}
          loading={summary.loading} detail="Memberships in active classes" tone="mint" />
        <DashboardMetric label="Pending requests" icon={<UserAddOutlined />} value={data?.pending_requests}
          loading={summary.loading} detail="Awaiting enrollment review" tone="lilac" />
        <DashboardMetric label="Awaiting grading" icon={<CheckSquareOutlined />} value={data?.assignments_awaiting_grading}
          loading={summary.loading} detail="Submitted assignments" tone="amber" />
      </section>

      <div className="dashboard-split">
        <section className="dashboard-panel">
          <h2>Student completion</h2>
          {summary.loading ? <Skeleton active /> : data && completion !== undefined ?
            <MetricChart kind="ring" title="Membership completion" center={completion + "%"} subtitle="Eligible memberships"
              data={[{ label: "Complete", value: data.completed_memberships, color: chartColors[1] },
                { label: "In progress", value: data.eligible_active_memberships - data.completed_memberships, color: chartColors[0] }]} /> :
            <p>{summary.error ? "Completion is unavailable." : "No active memberships with eligible lessons."}</p>}
        </section>
        <section className="dashboard-panel">
          <h2>Needs your attention</h2>
          {summary.loading ? <Skeleton active /> : data && (data.pending_requests > 0 || data.assignments_awaiting_grading > 0) ?
            <ul className="dashboard-queue">
              {data.pending_requests > 0 && <li><Link to="/tutor/classes"><span>Review enrollment requests</span><Tag color="purple">{data.pending_requests}</Tag></Link></li>}
              {data.assignments_awaiting_grading > 0 && <li><Link to="/tutor/classes"><span>Review assignment submissions</span><Tag color="gold">{data.assignments_awaiting_grading}</Tag></Link></li>}
            </ul> : summary.error ? <p>Review class queues individually.</p> : <DashboardEmpty title="You're all caught up" />}
        </section>
      </div>

      <section aria-label="Owned classes">
        <div className="dashboard-heading"><h2>Owned classes</h2><Link to="/tutor/classes">View all classes <ArrowRightOutlined /></Link></div>
        {classes.loading ? <div className="dashboard-panel"><Skeleton active /></div> : classes.error ?
          <Alert type="error" showIcon title="Could not load your classes" description={classes.error}
            action={<Button onClick={classes.retry}>Retry classes</Button>} /> :
          classes.data?.items.length ? <div className="dashboard-course-grid">
            {classes.data.items.map(item => <article key={item.class_id} className="dashboard-course">
              <div className="dashboard-course__image"><CourseCover src={item.thumbnail_url} courseKey={item.class_code} />
                <span className="dashboard-course__code">{item.class_code}</span></div>
              <div className="dashboard-course__body">
                <h3><Link to={"/tutor/classes/" + item.class_id}>{item.title}</Link></h3>
                <div><Tag color={item.status === "ACTIVE" ? "green" : "default"}>{item.status === "ACTIVE" ? "Active" : "Archived"}</Tag></div>
                <div className="dashboard-course__actions">
                  <Link className="dashboard-course__link" to={"/tutor/classes/" + item.class_id + (item.status === "ACTIVE" ? "/content" : "")}>
                    {item.status === "ACTIVE" ? "Manage content" : "Review class"} <ArrowRightOutlined />
                  </Link>
                </div>
              </div>
            </article>)}
          </div> : <DashboardEmpty title="You don't own any classes yet"><Link to="/tutor/classes">Open class management</Link></DashboardEmpty>}
      </section>
    </main>
  </TutorWorkspaceLayout>;
}
