import React, { useState } from 'react';
import { Search, Bell, Menu, LogOut, UserCircle2, AlertTriangle, ChevronDown } from 'lucide-react';
import StatusBadge from './StatusBadge';

export default function Topbar({
  user,
  health,
  alerts = [],
  globalSearch,
  onGlobalSearchChange,
  onSearchSubmit,
  onOpenMobile,
  onLogout,
  onQuickSwitchRole,
  onSelectAlert,
}) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  return (
    <header className="no-print h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
      <div className="flex items-center gap-3 flex-1 max-w-xl">
        <button
          onClick={onOpenMobile}
          className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit();
          }}
          className="relative flex-1"
        >
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={globalSearch}
            onChange={(e) => onGlobalSearchChange(e.target.value)}
            placeholder="Search inspection code, product, batch number..."
            className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
          />
        </form>
      </div>

      <div className="flex items-center gap-3">
        {health && (
          <div className="hidden sm:block">
            <StatusBadge value={health.ai_mode} size="xs" />
          </div>
        )}

        {/* Notifications */}
        <div className="relative">
          <button
            onClick={() => {
              setNotifOpen((v) => !v);
              setProfileOpen(false);
            }}
            className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            title="Critical Deviation Alerts"
          >
            <Bell className="w-5 h-5" />
            {alerts.length > 0 && (
              <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-red-600 ring-2 ring-white" />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden z-30">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Deviation Alerts ({alerts.length})
                </span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {alerts.length === 0 ? (
                  <div className="p-4 text-sm text-slate-500 text-center">No active deviation alerts.</div>
                ) : (
                  alerts.map((a) => (
                    <button
                      key={a.inspection_id}
                      onClick={() => {
                        setNotifOpen(false);
                        onSelectAlert(a.inspection_id);
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-slate-50 flex gap-3 items-start"
                    >
                      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-semibold text-slate-900">
                          {a.inspection_code} • <span className="text-red-600">{a.severity}</span>
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">{a.message}</div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Profile Menu */}
        <div className="relative">
          <button
            onClick={() => {
              setProfileOpen((v) => !v);
              setNotifOpen(false);
            }}
            className="flex items-center gap-2.5 pl-2 pr-2.5 py-1.5 rounded-lg hover:bg-slate-100 border border-transparent hover:border-slate-200"
          >
            <UserCircle2 className="w-7 h-7 text-navy-900" />
            <div className="hidden md:block text-left">
              <div className="text-xs font-semibold text-slate-900 leading-tight">{user.full_name}</div>
              <div className="text-[11px] text-slate-500 leading-tight">{user.role}</div>
            </div>
            <ChevronDown className="w-4 h-4 text-slate-400" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-64 bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden z-30">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
                <div className="text-sm font-semibold text-slate-900">{user.full_name}</div>
                <div className="text-xs text-slate-500">{user.email}</div>
                <div className="mt-1.5 inline-block px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[11px] font-semibold">
                  {user.role}
                </div>
              </div>
              <div className="p-2 border-b border-slate-100">
                <div className="px-2 py-1 text-[11px] font-semibold uppercase text-slate-400">
                  Demo Role Switch
                </div>
                {[
                  { label: 'Quality Inspector', email: 'inspector@manucomply.ai' },
                  { label: 'Quality Manager', email: 'manager@manucomply.ai' },
                  { label: 'Administrator', email: 'admin@manucomply.ai' },
                ].map((r) => (
                  <button
                    key={r.email}
                    onClick={() => {
                      setProfileOpen(false);
                      onQuickSwitchRole(r.email);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-slate-100 ${
                      user.email === r.email ? 'font-bold text-blue-700 bg-blue-50/50' : 'text-slate-700'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <div className="p-2">
                <button
                  onClick={onLogout}
                  className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg"
                >
                  <LogOut className="w-4 h-4" /> Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
