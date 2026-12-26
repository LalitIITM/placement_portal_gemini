import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronRight, LogOut, Search, ShieldCheck, type LucideIcon } from "lucide-react";
import type { ActiveTab, Role } from "../../types/portal";

export type NavEntry =
  | { group: string }
  | {
      tab: ActiveTab;
      label: string;
      icon: LucideIcon;
      count?: number;
      /** The count is work waiting for this user, not just a total. */
      todo?: boolean;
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

export type SearchItem = {
  id: string;
  label: string;
  sub?: string;
  group: string;
  onSelect: () => void;
};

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
  /** Records the top bar search can jump to, on top of the pages in the nav. */
  searchItems?: SearchItem[];
  searchPlaceholder?: string;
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
  searchItems = [],
  searchPlaceholder = "Search",
  children,
}: AppShellProps) {
  const current = nav.find(
    (item): item is Extract<NavEntry, { tab: ActiveTab }> =>
      "tab" in item && item.tab === activeTab,
  );
  const roleLabel = ROLE_LABELS[role];

  const searchRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);

  // Escape closes the top dialog, whichever page opened it.
  useEffect(() => {
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const dialogs = Array.from(document.querySelectorAll<HTMLElement>(".modal-backdrop.open"));
      const z = (el: HTMLElement) => Number(getComputedStyle(el).zIndex) || 0;
      const top = dialogs.sort((a, b) => z(a) - z(b)).pop();
      const close = top?.querySelector<HTMLButtonElement>("[data-close], .modal-head button");
      if (close && !close.disabled) close.click();
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      ) {
        return;
      }
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const pages: SearchItem[] = nav
      .filter((item): item is Extract<NavEntry, { tab: ActiveTab }> => "tab" in item && !item.disabled)
      .map((item) => ({
        id: `page-${item.tab}`,
        label: item.label,
        group: "Pages",
        onSelect: () => onNavigate(item.tab),
      }));
    const terms = q.split(/\s+/);
    return [...pages, ...searchItems]
      .filter((item) => {
        const hay = `${item.label} ${item.sub ?? ""}`.toLowerCase();
        return terms.every((t) => hay.includes(t));
      })
      .slice(0, 12);
  }, [query, nav, searchItems, onNavigate]);

  const choose = (item: SearchItem) => {
    item.onSelect();
    setQuery("");
    setOpen(false);
    searchRef.current?.blur();
  };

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
                className={`nav-link text-left${item.tab === activeTab ? " active" : ""}`}
                aria-current={item.tab === activeTab ? "page" : undefined}
                disabled={item.disabled}
                title={item.title}
                onClick={() => onNavigate(item.tab)}
              >
                <item.icon />
                <span>{item.label}</span>
                {item.count ? <span className={`nav-count${item.todo ? " todo" : ""}`}>{item.count}</span> : null}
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
          <div className="topbar-search-wrap">
            <label className="topbar-search">
              <Search />
              <input
                ref={searchRef}
                type="search"
                placeholder={searchPlaceholder}
                aria-label="Search"
                role="combobox"
                aria-expanded={open && results.length > 0}
                aria-controls="topbar-search-results"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHighlight(0);
                  setOpen(true);
                }}
                onFocus={() => setOpen(true)}
                onBlur={() => window.setTimeout(() => setOpen(false), 120)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setQuery("");
                    setOpen(false);
                    e.currentTarget.blur();
                  } else if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setHighlight((h) => Math.min(h + 1, results.length - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setHighlight((h) => Math.max(h - 1, 0));
                  } else if (e.key === "Enter" && results[highlight]) {
                    e.preventDefault();
                    choose(results[highlight]);
                  }
                }}
              />
              <kbd>/</kbd>
            </label>
            {open && query.trim() !== "" && (
              <div className="search-results" id="topbar-search-results" role="listbox">
                {results.length === 0 ? (
                  <div className="search-empty">Nothing matches "{query.trim()}".</div>
                ) : (
                  results.map((item, i) => (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={i === highlight}
                      className={`search-result${i === highlight ? " active" : ""}`}
                      onMouseEnter={() => setHighlight(i)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => choose(item)}
                    >
                      <span className="min-w-0">
                        <span className="search-result-label">{item.label}</span>
                        {item.sub ? <span className="search-result-sub">{item.sub}</span> : null}
                      </span>
                      <span className="search-result-group">{item.group}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
          <div className="row">
            {topbarExtras}
            <span className="role-pill">
              <ShieldCheck className="w-3.5 h-3.5" />
              {roleLabel}
            </span>
            <button
              type="button"
              className="icon-btn topbar-signout"
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut />
            </button>
          </div>
        </header>

        <main className="content">{children}</main>
      </div>
    </div>
  );
}
