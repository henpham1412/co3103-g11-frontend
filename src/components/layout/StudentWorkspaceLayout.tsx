import brand from "@/assets/brand/g11-mark.svg";
import type { ReactNode } from "react";
import { RightOutlined } from "@ant-design/icons";
import { Avatar, Button } from "antd";
import { Link, useLocation } from "react-router-dom";

import { useAuth } from "@/hooks/useAuth";
import "./student-workspace-layout.css";

interface StudentWorkspaceLayoutProps {
  children: ReactNode;
  currentPage: string;
}

export default function StudentWorkspaceLayout({ children, currentPage }: StudentWorkspaceLayoutProps) {
  const { pathname } = useLocation();
  const { state, logout } = useAuth();
  const user = state.status === "authenticated" ? state.user : null;
  const displayName = user?.fullName ?? "Student";
  const initials = displayName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "S";
  const navigationItems = [
    { label: "Dashboard", path: "/dashboard", icon: <WorkspaceIcon name="layout-dashboard" /> },
    { label: "Classes", path: "/classes", icon: <WorkspaceIcon name="graduation-cap" /> },
    { label: "Assessment History", path: "/assessment-history", icon: <WorkspaceIcon name="clipboard-list" /> },
    { label: "Discussion", path: "/discussion", icon: <WorkspaceIcon name="message-square" /> },
    { label: "Notifications", path: "/notifications", icon: <WorkspaceIcon name="bell" /> },
  ];

  return (
    <div className="student-workspace">
      <aside className="student-workspace__sidebar">
        <Link to="/" className="student-workspace__brand" style={{ textDecoration: "none", color: "inherit" }}>
          <span className="student-workspace__brand-icon"><img src={brand} width={36} height={36} alt="" /></span>
          <span>G11 LMS</span>
        </Link>
        <TypographyLabel>STUDENT</TypographyLabel>
        <nav className="student-workspace__navigation" aria-label="Student navigation">
          {navigationItems.map((item) => (
            <Link key={item.path} className={`student-workspace__nav-item${pathname.startsWith(item.path) ? " student-workspace__nav-item--active" : ""}`} to={item.path}>
              {item.icon}<span>{item.label}</span>
            </Link>
          ))}
        </nav>
        <div className="student-workspace__footer">
          <strong>Private tutoring workspace</strong>
          <span>Self-hosted learning management</span>
        </div>
      </aside>
      <div className="student-workspace__main">
        <header className="student-workspace__topbar">
          <div className="student-workspace__breadcrumb"><span>Student</span><RightOutlined /><strong>{currentPage}</strong></div>
          <div className="student-workspace__account">
            <Avatar size={30}>{initials}</Avatar>
            <span>{displayName}</span>
            <Link to="/profile">Account Profile</Link>
            <Button type="text" size="small" onClick={() => void logout("signed-out")}>Sign out</Button>
          </div>
        </header>
        <div className="student-workspace__content">{children}</div>
      </div>
    </div>
  );
}

function TypographyLabel({ children }: { children: ReactNode }) {
  return <div className="student-workspace__section-label">{children}</div>;
}

function WorkspaceIcon({ name, size = 19 }: {
  name: "layout-dashboard" | "book-open" | "graduation-cap" | "clipboard-list" | "message-square" | "bell";
  size?: number;
}) {
  const common = { "aria-hidden": true as const, width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (name) {
    case "layout-dashboard": return <svg {...common}><rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" /></svg>;
    case "book-open": return <svg {...common}><path d="M12 7v14" /><path d="M3 18V5a2 2 0 0 1 2-2h2a5 5 0 0 1 5 5 5 5 0 0 1 5-5h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-2a5 5 0 0 0-5 2 5 5 0 0 0-5-2H5a2 2 0 0 1-2-2Z" /></svg>;
    case "graduation-cap": return <svg {...common}><path d="m2 10 10-5 10 5-10 5-10-5Z" /><path d="M6 12v5c3.3 3 8.7 3 12 0v-5" /><path d="M22 10v6" /></svg>;
    case "clipboard-list": return <svg {...common}><rect x="8" y="2" width="8" height="4" rx="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><path d="M12 11h4" /><path d="M12 16h4" /><path d="M8 11h.01" /><path d="M8 16h.01" /></svg>;
    case "message-square": return <svg {...common}><path d="M21 15a4 4 0 0 1-4 4H7l-4 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" /></svg>;
    case "bell": return <svg {...common}><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>;
  }
}
