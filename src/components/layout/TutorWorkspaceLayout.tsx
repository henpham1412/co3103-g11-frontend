import brand from "@/assets/brand/g11-mark.svg";
import type { ReactNode } from "react";
import { Avatar, Button } from "antd";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";

import "./tutor-workspace-layout.css";

export default function TutorWorkspaceLayout({ children, currentPage }: { children: ReactNode; currentPage: string }) {
  const { pathname } = useLocation();
  const { state, logout } = useAuth();
  const user = state.status === "authenticated" ? state.user : null;
  const displayName = user?.fullName ?? "Tutor";
  const initials = displayName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "T";
  const items = [
    { label: "Dashboard", path: "/tutor/dashboard", icon: <WorkspaceIcon name="layout-dashboard" /> },
    { label: "Classes", path: "/tutor/classes", icon: <WorkspaceIcon name="graduation-cap" /> },
    { label: "Discussion", path: "/tutor/discussion", icon: <WorkspaceIcon name="message-square" /> },
    { label: "Notifications", path: "/tutor/notifications", icon: <WorkspaceIcon name="bell" /> },
  ];
  return <div className="tutor-workspace">
    <aside className="tutor-workspace__sidebar">
      <Link to="/" className="tutor-workspace__brand"><span><img src={brand} width={36} height={36} alt="" /></span>G11 LMS</Link>
      <div className="tutor-workspace__section">TUTOR</div>
      <nav aria-label="Tutor navigation">{items.map((item) => <Link key={item.path} to={item.path} className={`tutor-workspace__nav-item${pathname.startsWith(item.path) ? " is-active" : ""}`}>{item.icon}<span>{item.label}</span></Link>)}</nav>
      <div className="tutor-workspace__footer"><strong>Private tutoring workspace</strong><span>Self-hosted learning management</span></div>
    </aside>
    <section className="tutor-workspace__main">
      <header className="tutor-workspace__topbar">
        <div><span>Tutor Workspace</span><b>›</b><strong>{currentPage}</strong></div>
        <div className="tutor-workspace__account"><Avatar size={30}>{initials}</Avatar><span>{displayName}</span><Link to="/profile">Account Profile</Link><Button type="text" size="small" onClick={() => void logout("signed-out")}>Sign out</Button></div>
      </header>
      <div className="tutor-workspace__content">{children}</div>
    </section>
  </div>;
}

function WorkspaceIcon({ name, size = 19 }: { name: "layout-dashboard" | "graduation-cap" | "message-square" | "book-open" | "bell"; size?: number }) {
  const common = { "aria-hidden": true as const, width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (name) {
    case "layout-dashboard": return <svg {...common}><rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" /></svg>;
    case "graduation-cap": return <svg {...common}><path d="m2 10 10-5 10 5-10 5-10-5Z" /><path d="M6 12v5c3.3 3 8.7 3 12 0v-5" /><path d="M22 10v6" /></svg>;
    case "message-square": return <svg {...common}><path d="M21 15a4 4 0 0 1-4 4H7l-4 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" /></svg>;
    case "book-open": return <svg {...common}><path d="M12 7v14" /><path d="M3 18V5a2 2 0 0 1 2-2h2a5 5 0 0 1 5 5 5 5 0 0 1 5-5h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-2a5 5 0 0 0-5 2 5 5 0 0 0-5-2H5a2 2 0 0 1-2-2Z" /></svg>;
    case "bell": return <svg {...common}><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>;
  }
}
