import { NavLink } from "react-router-dom";
import { Card } from "@/components/ui";
import { LayoutDashboard, Package, SaveAll, ShoppingBag } from "lucide-react";
import { SaveIndicator } from "@/components/SaveIndicator";
import type { SaveState } from "@/types";
import { useState } from "react";

const links = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/orders", label: "Đơn hàng", icon: ShoppingBag },
  { to: "/products", label: "Sản phẩm", icon: Package },
  { to: "/backup", label: "Backup & Settings", icon: SaveAll },
];

export function AppShell({
  children,
  saveState,
}: {
  children: React.ReactNode;
  saveState: SaveState;
}) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-blue-50 to-indigo-100">
      <div className="mx-auto w-full max-w-[2200px] px-6 py-6">
        <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
          {/* SIDEBAR */}
          <aside
            className={`
          sticky top-6 h-[calc(100vh-48px)]
          overflow-hidden rounded-3xl
          bg-slate-900 shadow-2xl
          transition-all duration-300
          ${collapsed ? "w-20" : "w-[260px]"}
        `}
          >
            <div className="flex h-full flex-col">
              {/* LOGO */}
              <div className="border-b border-slate-800 p-5">
                <div className="flex items-center justify-between">
                  {!collapsed && (
                    <div>
                      <h1 className="text-xl font-bold text-white">
                        ORDER CRM
                      </h1>

                      <p className="mt-1 text-xs text-slate-400">
                        Facebook • TikTok • Livestream
                      </p>
                    </div>
                  )}

                  <button
                    onClick={() => setCollapsed(!collapsed)}
                    className="
                  rounded-xl
                  bg-slate-800
                  px-3 py-2
                  text-white
                  transition
                  hover:bg-slate-700
                "
                  >
                    {collapsed ? "☰" : "←"}
                  </button>
                </div>
              </div>

              {/* MENU */}
              <div className="flex-1 p-4">
                <div className="space-y-2">
                  {links.map(({ to, label, icon: Icon }) => (
                    <NavLink
                      key={to}
                      to={to}
                      className={({ isActive }) =>
                        `
                    flex items-center gap-3
                    rounded-2xl px-4 py-3
                    text-sm font-medium
                    transition-all duration-200

                    ${
                      isActive
                        ? "bg-blue-600 text-white shadow-lg shadow-blue-600/30"
                        : "text-slate-300 hover:bg-slate-800 hover:text-white"
                    }
                  `
                      }
                    >
                      <Icon className="h-5 w-5 shrink-0" />

                      {!collapsed && <span>{label}</span>}
                    </NavLink>
                  ))}
                </div>
              </div>

              {/* FOOTER */}
              {!collapsed && (
                <div className="border-t border-slate-800 p-4">
                  <div className="rounded-2xl bg-slate-800 p-3">
                    <p className="text-xs text-slate-400">
                      Hệ thống quản lý bán hàng
                    </p>

                    <p className="mt-1 text-sm font-semibold text-white">
                      Version 2026
                    </p>
                  </div>
                </div>
              )}
            </div>
          </aside>

          {/* CONTENT */}
          <main className="min-w-0 space-y-6">
            {/* TOP HEADER */}
            <Card className="overflow-hidden rounded-3xl border-0 bg-white shadow-lg">
              <div className="flex flex-col gap-4 p-6 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <div className="inline-flex rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-600">
                    LIVE DATABASE
                  </div>

                  <h2 className="mt-3 text-3xl font-bold text-slate-900">
                    Quản lý đơn hàng
                  </h2>

                  <p className="mt-2 text-slate-500">
                    Đồng bộ dữ liệu thời gian thực với Supabase
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 shadow-sm">
                  <SaveIndicator saveState={saveState} />
                </div>
              </div>
            </Card>

            {/* CONTENT AREA */}
            <div className="space-y-6">{children}</div>
          </main>
        </div>
      </div>
    </div>
  );
}
