import { useContext, useEffect, useState } from "react";
import { Alert, Button, Space, Spin } from "antd";
import { Link, Outlet } from "react-router-dom";

import { normalizeApiError } from "@/api/apiError";
import { AuthContext } from "@/features/auth/context/AuthContext";
import { useLmsAccess } from "@/features/auth/context/LmsAccessContext";
import { getTutorClasses } from "./api/tutorClassApi";

import "../../components/layout/tutor-workspace-layout.css";

type Access = "loading" | "allowed" | "denied" | "error";

// DOC-05 puts no LMS role in the token. When LmsAccessProvider is active we check
// authoritative /me/access first to distinguish suspended/unprovisioned accounts,
// and still verify tutor class access via GET /tutor/classes before rendering tutor chrome.
export default function TutorRoute() {
  const auth = useContext(AuthContext);
  const state = auth?.state;
  const logout = auth?.logout;
  const { access: lmsAccess, provided: hasLmsAccess, recheck } = useLmsAccess();
  const sessionKey = state?.status === "authenticated" ? `${state.session.sessionId}:${state.user.userId}` : "anon";
  const [probe, setProbe] = useState<{ key: string; status: Access }>({ key: "", status: "loading" });
  const [attempt, setAttempt] = useState(0);

  const shouldProbeTutorApi = !hasLmsAccess || (lmsAccess.status === "active" && lmsAccess.role === "TUTOR");
  const probeKey = `${sessionKey}:${attempt}`;

  useEffect(() => {
    if (!shouldProbeTutorApi) return;
    const controller = new AbortController();
    getTutorClasses({ page: 1, size: 1, sort: "created_at,desc" }, controller.signal)
      .then(() => { if (!controller.signal.aborted) setProbe({ key: probeKey, status: "allowed" }); })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setProbe({ key: probeKey, status: normalizeApiError(cause).status === 403 ? "denied" : "error" });
      });
    return () => controller.abort();
  }, [probeKey, shouldProbeTutorApi]);

  if (hasLmsAccess) {
    if (lmsAccess.status === "idle" || lmsAccess.status === "loading") {
      return <main className="tutor-page"><div className="tutor-page__loading" role="status"><Spin /></div></main>;
    }
    if (lmsAccess.status === "suspended") {
      return (
        <main className="tutor-page">
          <Alert
            type="error"
            showIcon
            title="LMS account suspended"
            description="Your local LMS access is suspended, so the tutor workspace is unavailable."
            action={<Space><Link to="/">Account overview</Link>{logout && <Button size="small" onClick={() => void logout("signed-out")}>Sign out</Button>}</Space>}
          />
        </main>
      );
    }
    if (lmsAccess.status === "unprovisioned") {
      return (
        <main className="tutor-page">
          <Alert
            type="warning"
            showIcon
            title="LMS access is not provisioned"
            description="Your account does not have an active LMS role provisioned on this instance."
            action={<Space><Link to="/">Account overview</Link>{logout && <Button size="small" onClick={() => void logout("signed-out")}>Sign out</Button>}</Space>}
          />
        </main>
      );
    }
    if (lmsAccess.status === "error") {
      return (
        <main className="tutor-page">
          <Alert
            type="error"
            showIcon
            title="Could not check tutor access"
            description={lmsAccess.message}
            action={<Button onClick={recheck}>Try again</Button>}
          />
        </main>
      );
    }
    if (lmsAccess.role !== "TUTOR") {
      const target = lmsAccess.role === "STUDENT"
        ? { to: "/dashboard", label: "Open Student Workspace" }
        : { to: "/admin", label: "Open Administrator Workspace" };
      return (
        <main className="tutor-page">
          <Alert
            type="warning"
            showIcon
            title="Tutor workspace is not available to your account"
            description="The LMS did not grant this account the tutor role, so class management stays closed."
            action={<Space><Link to={target.to}>{target.label}</Link><Link to="/">Account overview</Link></Space>}
          />
        </main>
      );
    }
  }

  const access: Access = probe.key === probeKey ? probe.status : "loading";

  if (access === "loading") {
    return <main className="tutor-page"><div className="tutor-page__loading" role="status"><Spin /></div></main>;
  }

  if (access === "denied") {
    return (
      <main className="tutor-page">
        <Alert
          type="warning"
          showIcon
          title="Tutor workspace is not available to your account"
          description="The LMS did not grant this account the tutor role, so class management stays closed."
          action={<Link to="/">Account overview</Link>}
        />
      </main>
    );
  }

  if (access === "error") {
    return (
      <main className="tutor-page">
        <Alert
          type="error"
          showIcon
          title="Could not check tutor access"
          description="The class list did not answer, so the tutor workspace stays closed."
          action={<Button onClick={() => setAttempt((value) => value + 1)}>Try again</Button>}
        />
      </main>
    );
  }

  return <Outlet />;
}
