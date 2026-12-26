import type { ReactNode } from "react";
import { ChevronRight, LogOut, ShieldCheck, type LucideIcon } from "lucide-react";
import type { ActiveTab, Role } from "../../types/portal";

export type NavEntry =
  | { group: string }
  | {
      tab: ActiveTab;
      label: string;
      icon: LucideIcon;
      count?: number;
      disabled?: boolean;
      title?: string;
    };

export const ROLE_LABELS: Record<Role, string> = {
  STUDENT: "Student",
  RECRUITER: "Recruiter",
  EXAMINER: "Examiner",
  PLACEMENT_COORDINATOR: "Placement coordinator",
  ADMIN: "Admin",
};

function initialsOf(name: string, email: string) {
  const cleaned = name.replace(/\([^)]*\)/g, " ").replace(/[^A-Za-z\s]/g, " ");
  const parts = cleaned
    .split(/\s+/)
    .filter((p) => p && !/^(dr|prof|mr|mrs|ms)$/i.test(p));
  if (parts.length === 0) {
    return email.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase() || "U";
  }
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2);
  return letters.toUpperCase();
}

type AppShellProps = {
  role: Role;
  userName: string;
  userEmail: string;
  nav: NavEntry[];
  activeTab: ActiveTab;
  onNavigate: (tab: ActiveTab) => void;
  onSignOut: () => void;
  /** Extra items on the right of the top bar, such as the notification bell. */
  topbarExtras?: ReactNode;
  /** Small status chips shown after the breadcrumb (sync state, placed lock). */
  status?: ReactNode;
  children: ReactNode;
};

export default function AppShell({
  role,
  userName,
  userEmail,
  nav,
  activeTab,
  onNavigate,
  onSignOut,
  topbarExtras,
  status,
  children,
}: AppShellProps) {
  const current = nav.find(
    (item): item is Extract<NavEntry, { tab: ActiveTab }> =>
      "tab" in item && item.tab === activeTab,
  );
  const roleLabel = ROLE_LABELS[role];

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">IITM</span>
          <span>
            <span className="brand-name">Placement Portal</span>
            <br />
            <span className="brand-sub">BS Degree Programme</span>
          </span>
        </div>

        <nav className="nav" aria-label="Main">
          {nav.map((item) =>
            "group" in item ? (
              <div key={`g-${item.group}`} className="nav-label">
                {item.group}
              </div>
            ) : (
              <button
                key={item.tab}
                type="button"
                className={`nav-link w-full text-left${item.tab === activeTab ? " active" : ""}`}
                aria-current={item.tab === activeTab ? "page" : undefined}
                disabled={item.disabled}
                title={item.title}
                onClick={() => onNavigate(item.tab)}
              >
                <item.icon />
                <span>{item.label}</span>
                {item.count ? <span className="nav-count">{item.count}</span> : null}
              </button>
            ),
          )}
        </nav>

        <div className="sidebar-foot">
          <div className="sidebar-user">
            <span className="avatar">{initialsOf(userName, userEmail)}</span>
            <span className="min-w-0">
              <span className="sidebar-user-name block truncate">{userName || userEmail}</span>
              <span className="sidebar-user-role block truncate">{userEmail}</span>
            </span>
            <button
              type="button"
              className="sidebar-signout"
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut />
            </button>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="crumbs">
            <span>{roleLabel}</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <strong>{current?.label ?? ""}</strong>
          </div>
          {status ? <div className="row gap-sm">{status}</div> : null}
          <div className="ml-auto row">
            {topbarExtras}
            <span className="role-pill">
              <ShieldCheck className="w-3.5 h-3.5" />
              {roleLabel}
            </span>
          </div>
        </header>

        <main className="content">{children}</main>
      </div>
    </div>
  );
}
