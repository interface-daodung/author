import { Outlet, Link, useLocation } from 'react-router-dom';
import { useState } from 'react';

const navItems = [
  { path: '/', label: 'Thư viện', icon: 'fa-book' },
  { path: '/dashboard', label: 'Bảng điều khiển', icon: 'fa-gauge-high' },
];

export default function Layout() {
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar */}
      <aside
        className={`${
          sidebarOpen ? 'w-64' : 'w-16'
        } flex flex-col transition-all duration-300 border-r bg-surface-alt`}
      >
        {/* Logo */}
        <div className="flex items-center gap-3 px-4 h-16 border-b">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-white font-bold text-sm">
            A
          </div>
          {sidebarOpen && (
            <span className="font-semibold text-lg tracking-tight">Author</span>
          )}
        </div>

        {/* Nav */}
        <nav className="flex-1 py-4 px-2 space-y-1">
          {navItems.map((item) => {
            const active =
              item.path === '/'
                ? location.pathname === '/'
                : location.pathname.startsWith(item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                  active
                    ? 'bg-primary/15 text-primary'
                    : 'text-text-muted hover:text-text-main hover:bg-surface'
                }`}
              >
                <i className={`fa-solid ${item.icon} w-5 text-center`}></i>
                {sidebarOpen && <span className="font-medium">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* Toggle */}
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="p-4 text-text-muted hover:text-text-main transition-colors border-t"
        >
          <i className={`fa-solid ${sidebarOpen ? 'fa-angles-left' : 'fa-angles-right'}`}></i>
        </button>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
