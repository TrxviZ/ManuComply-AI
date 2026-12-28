import React from 'react';
import {
  LayoutDashboard,
  ClipboardCheck,
  FileUp,
  Bot,
  FileText,
  CheckCircle2,
  BarChart3,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'inspections', label: 'Inspections', icon: ClipboardCheck },
  { id: 'upload', label: 'Document Upload', icon: FileUp },
  { id: 'assistant', label: 'AI Assistant', icon: Bot },
  { id: 'reports', label: 'Compliance Reports', icon: FileText },
  { id: 'approvals', label: 'Approval Center', icon: CheckCircle2 },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({ activeTab, onSelectTab, pendingApprovals = 0, mobileOpen, onCloseMobile }) {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-slate-900/60 z-30 lg:hidden"
          onClick={onCloseMobile}
        />
      )}
      <aside
        className={`no-print fixed lg:static inset-y-0 left-0 z-40 w-64 bg-navy-900 text-slate-200 flex flex-col border-r border-slate-800 transform transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-bold text-white tracking-tight text-sm leading-tight">ManuComply AI</div>
              <div className="text-[11px] text-slate-400">Quality &amp; Compliance OS</div>
            </div>
          </div>
          <button
            onClick={onCloseMobile}
            className="lg:hidden p-1 text-slate-400 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </span>
                {item.id === 'approvals' && pendingApprovals > 0 && (
                  <span
                    className={`px-2 py-0.5 text-[11px] font-bold rounded-full ${
                      active ? 'bg-white/20 text-white' : 'bg-blue-500/20 text-blue-300'
                    }`}
                  >
                    {pendingApprovals}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 text-xs text-slate-400">
          <div className="font-semibold text-slate-300">PrecisionCore Plant QA</div>
          <div className="mt-0.5">Deterministic Validation v1.0</div>
        </div>
      </aside>
    </>
  );
}
