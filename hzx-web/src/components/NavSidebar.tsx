"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ThemeToggle } from "./ThemeToggle";
import { useState } from "react";

interface NavItem {
  href: string;
  label: string;
  icon: string;
}

interface NavGroup {
  label: string;
  icon: string;
  children: NavItem[];
  pathPrefix: string;
}

type NavEntry =
  | { type: "link"; href: string; label: string; icon: string }
  | { type: "group"; label: string; icon: string; pathPrefix: string; children: NavItem[] };

const navStructure: NavEntry[] = [
  { type: "link", href: "/dashboard", label: "仪表盘", icon: "📊" },
  {
    type: "group", label: "采购部", icon: "🏭", pathPrefix: "/procurement",
    children: [
      { href: "/procurement", label: "群监控面板", icon: "📡" },
      { href: "/procurement/products", label: "产品列表", icon: "📦" },
      { href: "/procurement/config", label: "采购部配置", icon: "⚙️" },
    ],
  },
  {
    type: "group", label: "产品部", icon: "📦", pathPrefix: "/product",
    children: [
      { href: "/product", label: "提醒概览", icon: "📢" },
      { href: "/product/logs", label: "任务日志", icon: "📜" },
      { href: "/product/schedules", label: "定时设置", icon: "⏰" },
      { href: "/product/persons", label: "人员管理", icon: "👥" },
      { href: "/product/group-chats", label: "群聊管理", icon: "💬" },
      { href: "/product/abnormal", label: "异常任务清单", icon: "📋" },
      { href: "/product/data", label: "数据中心", icon: "📈" },
    ],
  },
  {
    type: "group", label: "运营部", icon: "⚙️", pathPrefix: "/operations",
    children: [
      { href: "/operations", label: "任务管理", icon: "📋" },
      { href: "/operations/logs", label: "任务日志", icon: "📜" },
    ],
  },
  {
    type: "group", label: "人事部", icon: "👥", pathPrefix: "/hr",
    children: [
      { href: "/hr", label: "人事管理", icon: "👤" },
    ],
  },
  { type: "link", href: "/logs/files", label: "日志", icon: "📜" },
  { type: "link", href: "/settings", label: "设置", icon: "⚙️" },
];

export default function NavSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const groups: Record<string, boolean> = {};
    for (const entry of navStructure) {
      if (entry.type === "group" && pathname.startsWith(entry.pathPrefix)) {
        groups[entry.pathPrefix] = true;
      }
    }
    return groups;
  });

  const toggleGroup = (prefix: string) => {
    setOpenGroups((prev) => ({ ...prev, [prefix]: !prev[prefix] }));
  };

  const isActive = (href: string) => {
    if (href === "/procurement") return pathname === "/procurement" || pathname === "/monitor";
    if (href === "/operations") return pathname === "/operations" || pathname === "/tasks";
    if (href === "/hr") return pathname === "/hr";
    return pathname === href;
  };

  const isGroupActive = (prefix: string) => {
    if (prefix === "/procurement") return pathname.startsWith("/procurement") || pathname.startsWith("/monitor");
    if (prefix === "/operations") return pathname.startsWith("/operations") || pathname.startsWith("/tasks");
    return pathname.startsWith(prefix);
  };

  const groupExpanded = (prefix: string) => {
    return openGroups[prefix] || isGroupActive(prefix);
  };

  return (
    <>
      {/* Mobile menu button */}
      <button
        onClick={() => setMobileOpen(!mobileOpen)}
        className="fixed top-3 left-3 z-50 lg:hidden flex items-center justify-center w-9 h-9 rounded-md"
        style={{ backgroundColor: "var(--bg-tertiary)", color: "var(--text-primary)" }}
        aria-label="Toggle menu"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          {mobileOpen ? (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          ) : (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          )}
        </svg>
      </button>

      {/* Overlay for mobile */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed top-0 left-0 z-40 h-full w-64 transform transition-transform duration-200 ease-in-out overflow-hidden ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0`}
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderRight: "1px solid var(--border-color)",
        }}
      >
        {/* Brand */}
        <div className="p-6">
          <div className="flex items-center gap-3 mb-1">
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold"
              style={{ backgroundColor: "var(--accent-green)", color: "#fff" }}
            >
              H
            </div>
            <div>
              <h1
                className="text-base font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                HZX管理系统
              </h1>
              <p
                className="text-xs"
                style={{ color: "var(--text-secondary)" }}
              >
                V5.2.0
              </p>
            </div>
          </div>
        </div>

        {/* Navigation - scrollable, with bottom padding for copyright */}
        <nav className="px-3 overflow-y-auto" style={{ height: "calc(100% - 150px)" }}>
          <ul className="space-y-1">
            {navStructure.map((entry) => {
              if (entry.type === "link") {
                const active = isActive(entry.href);
                return (
                  <li key={entry.href}>
                    <Link
                      href={entry.href}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-all duration-200 ${
                        active ? "font-semibold" : "font-normal"
                      }`}
                      style={{
                        backgroundColor: active ? "var(--bg-tertiary)" : "transparent",
                        color: active ? "var(--text-primary)" : "var(--text-secondary)",
                        borderLeft: active ? "2px solid var(--endspace-accent)" : "2px solid transparent",
                      }}
                      onMouseEnter={(e) => {
                        if (!active) {
                          e.currentTarget.style.backgroundColor = "var(--hover-bg)";
                          e.currentTarget.style.borderLeftColor = "var(--endspace-accent-dim)";
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (!active) {
                          e.currentTarget.style.backgroundColor = "transparent";
                          e.currentTarget.style.borderLeftColor = "transparent";
                        }
                      }}
                    >
                      <span className="text-lg">{entry.icon}</span>
                      {entry.label}
                    </Link>
                  </li>
                );
              }

              // Group (collapsible)
              const gActive = isGroupActive(entry.pathPrefix);
              const expanded = groupExpanded(entry.pathPrefix);
              return (
                <li key={entry.label}>
                  <button
                    onClick={() => toggleGroup(entry.pathPrefix)}
                    className={`flex items-center justify-between w-full px-3 py-2 rounded-md text-sm transition-all duration-200 ${
                      gActive ? "font-semibold" : "font-normal"
                    }`}
                    style={{
                      backgroundColor: gActive ? "var(--bg-tertiary)" : "transparent",
                      color: gActive ? "var(--text-primary)" : "var(--text-secondary)",
                      borderLeft: gActive ? "2px solid var(--endspace-accent)" : "2px solid transparent",
                    }}
                    onMouseEnter={(e) => {
                      if (!gActive) {
                        e.currentTarget.style.backgroundColor = "var(--hover-bg)";
                        e.currentTarget.style.borderLeftColor = "var(--endspace-accent-dim)";
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!gActive) {
                        e.currentTarget.style.backgroundColor = "transparent";
                        e.currentTarget.style.borderLeftColor = "transparent";
                      }
                    }}
                  >
                    <span className="flex items-center gap-3">
                      <span className="text-lg">{entry.icon}</span>
                      {entry.label}
                    </span>
                    <svg
                      className={`w-4 h-4 transition-transform duration-200 ${
                        expanded ? "rotate-90" : ""
                      }`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </button>

                  {/* Submenu */}
                  <div
                    className={`overflow-hidden transition-all duration-200 ${
                      expanded ? "max-h-64 opacity-100 mt-1" : "max-h-0 opacity-0"
                    }`}
                  >
                    <ul className="ml-2 space-y-1 border-l-2"
                        style={{ borderColor: "var(--border-color)" }}>
                      {entry.children.map((child) => {
                        const childActive = isActive(child.href);
                        return (
                          <li key={child.href}>
                            <Link
                              href={child.href}
                              onClick={() => setMobileOpen(false)}
                              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm transition-all duration-200 ${
                                childActive ? "font-semibold" : "font-normal"
                              }`}
                              style={{
                                backgroundColor: childActive ? "var(--bg-tertiary)" : "transparent",
                                color: childActive ? "var(--text-primary)" : "var(--text-secondary)",
                              }}
                              onMouseEnter={(e) => {
                                if (!childActive) {
                                  e.currentTarget.style.backgroundColor = "var(--hover-bg)";
                                }
                              }}
                              onMouseLeave={(e) => {
                                if (!childActive) {
                                  e.currentTarget.style.backgroundColor = "transparent";
                                }
                              }}
                            >
                              <span className="text-sm">{child.icon}</span>
                              {child.label}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Bottom section */}
        <div className="absolute bottom-0 left-0 right-0 p-4" style={{ borderTop: "1px solid var(--border-color)", backgroundColor: "var(--bg-secondary)", zIndex: 1 }}>
          <div className="flex items-center justify-between px-3">
            <button onClick={() => { setMobileOpen(false); router.push("/developer"); }}
              className="text-xs transition-opacity hover:opacity-70"
              style={{ color: "var(--text-tertiary)", background: "none", border: "none", cursor: "pointer" }}>
              © IT-钟
            </button>
            <ThemeToggle />
          </div>
        </div>
      </aside>
    </>
  );
}
