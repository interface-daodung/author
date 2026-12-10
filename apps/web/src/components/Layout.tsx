import { Outlet, Link, useLocation } from 'react-router-dom';
import { useState } from 'react';
import { useThemeStore } from '../lib/theme';

const navItems = [
  { path: '/', label: 'Thư viện', icon: 'fa-book' },
  { path: '/dashboard', label: 'Bảng điều khiển', icon: 'fa-gauge-high' },
];

export default function Layout() {
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const { theme, toggle } = useThemeStore();

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar */}
      <aside
        className={`${
          sidebarOpen ? 'w-64' : 'w-16'
        } flex flex-col transition-all duration-300 border-r`}
        style={{ background: 'var(--color-surface-alt)' }}
      >
        {/* Logo */}
        <div className="flex items-center gap-3 px-4 h-16 border-b">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-bold text-sm"
            style={{
              background: 'linear-gradient(135deg, var(--color-primary), var(--color-accent))',
            }}
          >
            A
          </div>
          {sidebarOpen && (
            <span className="font-semibold text-lg tracking-tight" style={{ color: 'var(--color-text)' }}>
              Author
            </span>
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
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-150"
                style={{
                  background: active
                    ? 'color-mix(in srgb, var(--color-primary) 15%, transparent)'
                    : 'transparent',
                  color: active ? 'var(--color-primary)' : 'var(--color-text-muted)',
                }}
                onMouseEnter={(e) => {
                  if (!active) e.currentTarget.style.color = 'var(--color-text)';
                }}
                onMouseLeave={(e) => {
                  if (!active) e.currentTarget.style.color = 'var(--color-text-muted)';
                }}
              >
                <i className={`fa-solid ${item.icon} w-5 text-center`}></i>
                {sidebarOpen && <span className="font-medium">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* Theme toggle + collapse */}
        <div className="p-3 border-t flex items-center justify-between">
          <button
            onClick={toggle}
            className="p-2 rounded-lg transition-colors"
            style={{ color: 'var(--color-text-muted)' }}
            title={theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}
          >
            <i className={`fa-solid ${theme === 'dark' ? 'fa-sun' : 'fa-moon'}`}></i>
          </button>
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-2 rounded-lg transition-colors"
            style={{ color: 'var(--color-text-muted)' }}
          >
            <i className={`fa-solid ${sidebarOpen ? 'fa-angles-left' : 'fa-angles-right'}`}></i>
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
