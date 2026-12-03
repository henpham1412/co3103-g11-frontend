import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  state: { status: "authenticated", user: { fullName: "Nguyen Van A" } },
  logout: vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth }));

import StudentWorkspaceLayout from "./StudentWorkspaceLayout";

describe("StudentWorkspaceLayout", () => {
  beforeEach(() => auth.logout.mockClear());

  it("uses the signed-in user's name and keeps administrative links out of student navigation", () => {
    render(<MemoryRouter initialEntries={["/classes"]}><StudentWorkspaceLayout currentPage="Class Catalog"><div>Page</div></StudentWorkspaceLayout></MemoryRouter>);
    expect(screen.getByText("Nguyen Van A")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Student navigation" })).toHaveTextContent("DashboardClassesAssessment HistoryDiscussionNotifications");
    expect(screen.queryByRole("link", { name: /Users/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Basic Reports/ })).not.toBeInTheDocument();
  });

  it("discloses the five routes and restores focus after Escape", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/classes/example/lessons/lesson"]}>
      <StudentWorkspaceLayout currentPage="Lesson"><main>Lesson body</main></StudentWorkspaceLayout>
    </MemoryRouter>);

    const menu = screen.getByRole("button", { name: "Menu" });
    const nav = screen.getByRole("navigation", { name: "Student navigation" });
    expect(menu).toHaveAttribute("aria-controls", nav.id);
    expect(menu).toHaveAttribute("aria-expanded", "false");
    menu.focus();
    await user.keyboard("{Enter}");
    expect(menu).toHaveAttribute("aria-expanded", "true");
    expect(nav).toHaveAttribute("data-mobile-open", "true");
    expect(within(nav).getAllByRole("link").map(link => link.textContent)).toEqual([
      "Dashboard", "Classes", "Assessment History", "Discussion", "Notifications",
    ]);
    expect(within(nav).getByRole("link", { name: "Classes" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Account Profile" })).toHaveAttribute("href", "/profile");
    expect(screen.getByRole("button", { name: "Sign out" })).toBeEnabled();

    await user.tab();
    expect(within(nav).getByRole("link", { name: "Dashboard" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(menu).toHaveAttribute("aria-expanded", "false");
    expect(menu).toHaveFocus();
  });

  it("closes the disclosure and moves focus to the destination after selecting a link", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={["/dashboard"]}>
      <Routes>
        <Route path="/dashboard" element={<StudentWorkspaceLayout currentPage="Dashboard"><main>Dashboard body</main></StudentWorkspaceLayout>} />
        <Route path="/notifications" element={<StudentWorkspaceLayout currentPage="Notifications"><main>Notifications body</main></StudentWorkspaceLayout>} />
      </Routes>
    </MemoryRouter>);

    await user.click(screen.getByRole("button", { name: "Menu" }));
    await user.click(screen.getByRole("link", { name: "Notifications" }));
    expect(screen.getByRole("button", { name: "Menu" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("region", { name: "Notifications" })).toHaveFocus();
    expect(screen.getByRole("link", { name: "Notifications" })).toHaveAttribute("aria-current", "page");
  });

  it("logs out through the shared FE-1 authentication provider", () => {
    render(<MemoryRouter><StudentWorkspaceLayout currentPage="Classes"><div>Page</div></StudentWorkspaceLayout></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(auth.logout).toHaveBeenCalledWith("signed-out");
  });
});
