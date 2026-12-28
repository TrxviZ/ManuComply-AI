import React, { useEffect, useState } from 'react';
import {
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  AlertTriangle,
  FileText,
  UserCheck,
  RefreshCw,
  FileUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  Legend,
} from 'recharts';
import { api } from '../api/client';
import StatusBadge from '../components/StatusBadge';

export default function DashboardPage({ onNavigate, onOpenInspection, onOpenReport, refreshKey }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    setError('');
    api
      .getDashboard()
      .then((res) => setData(res))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [refreshKey]);

  if (loading && !data) {
    return <div className="p-8 text-sm text-slate-500">Loading Executive Dashboard...</div>;
  }
  if (error) {
    return (
      <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
        Failed to load dashboard: {error}
      </div>
    );
  }
  if (!data) return null;

  const { kpis } = data;
  const kpiCards = [
    { label: 'Total Inspections', value: kpis.total_inspections, icon: ClipboardCheck, tone: 'text-slate-900', bg: 'bg-slate-100' },
    { label: 'Passed Inspections', value: kpis.passed_inspections, icon: CheckCircle2, tone: 'text-emerald-700', bg: 'bg-emerald-50' },
    { label: 'Failed Inspections', value: kpis.failed_inspections, icon: XCircle, tone: 'text-red-700', bg: 'bg-red-50' },
    { label: 'Pending / Draft', value: kpis.pending_inspections, icon: Clock, tone: 'text-amber-700', bg: 'bg-amber-50' },
    { label: 'Compliance Rate', value: `${kpis.compliance_percentage}%`, icon: ShieldCheck, tone: 'text-blue-700', bg: 'bg-blue-50' },
    { label: 'Critical Deviations', value: kpis.critical_deviations, icon: AlertTriangle, tone: 'text-red-700', bg: 'bg-red-50' },
    { label: 'Reports Generated', value: kpis.reports_generated, icon: FileText, tone: 'text-indigo-700', bg: 'bg-indigo-50' },
    { label: 'Pending Approvals', value: kpis.pending_approvals, icon: UserCheck, tone: 'text-blue-700', bg: 'bg-blue-50' },
  ];

  const nonZeroPie = (data.pass_fail_distribution || []).filter((d) => d.value > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Executive Compliance Dashboard</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time manufacturing quality metrics computed from stored inspection records.
            {data.includes_demo_data && (
              <span className="ml-2 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                Includes Labelled Demo Data
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={load}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button
            onClick={() => onNavigate('upload')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center gap-1.5 shadow-sm"
          >
            <FileUp className="w-3.5 h-3.5" /> New Inspection Upload
          </button>
        </div>
      </div>

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{c.label}</span>
                <div className={`w-8 h-8 rounded-lg ${c.bg} flex items-center justify-center`}>
                  <Icon className={`w-4 h-4 ${c.tone}`} />
                </div>
              </div>
              <div className={`mt-2 text-2xl font-bold ${c.tone}`}>{c.value}</div>
            </div>
          );
        })}
      </div>

      {/* Critical Deviation Alerts Banner */}
      {data.critical_alerts && data.critical_alerts.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-red-800 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" /> Active Critical &amp; Deviation Alerts
            </h2>
            <button
              onClick={() => onNavigate('approvals')}
              className="text-xs font-semibold text-red-700 hover:underline"
            >
              Open Approval Center →
            </button>
          </div>
          <div className="grid md:grid-cols-2 gap-2">
            {data.critical_alerts.slice(0, 4).map((al) => (
              <button
                key={al.inspection_id}
                onClick={() => onOpenInspection(al.inspection_id)}
                className="text-left bg-white p-3 rounded-lg border border-red-200 hover:border-red-400 transition-colors flex items-start justify-between gap-2"
              >
                <div>
                  <div className="text-xs font-bold text-slate-900">{al.inspection_code}</div>
                  <div className="text-xs text-slate-600 mt-0.5">{al.message}</div>
                </div>
                <StatusBadge value={al.severity} size="xs" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Charts Row */}
      <div className="grid lg:grid-cols-3 gap-4">
        {/* Inspection Trend Chart */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Inspection Trend Over Time</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.trend_data || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="passed" stackId="1" stroke="#16A34A" fill="#DCFCE7" name="Passed" />
                <Area type="monotone" dataKey="failed" stackId="1" stroke="#DC2626" fill="#FEE2E2" name="Failed" />
                <Area type="monotone" dataKey="incomplete" stackId="1" stroke="#D97706" fill="#FEF3C7" name="Incomplete" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Pass/Fail Distribution Chart */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Pass / Fail Distribution</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={nonZeroPie}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={3}
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {nonZeroPie.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Defect Category Chart + Recent Reports */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Defect Categories Breakdown</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.defect_categories || []} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="category" width={120} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563EB" radius={[0, 6, 6, 0]} name="Deviations" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Recent Compliance Reports</h3>
            <button
              onClick={() => onNavigate('reports')}
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              View All →
            </button>
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {(data.recent_reports || []).map((r) => (
              <div key={r.inspection_id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    {r.report_id} • {r.product_name}
                  </div>
                  <div className="text-[11px] text-slate-500">Batch {r.batch_number}</div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge value={r.overall_status} size="xs" />
                  <button
                    onClick={() => onOpenReport(r.inspection_id)}
                    className="px-2.5 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md"
                  >
                    Preview
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Inspection Activity */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Recent Inspection Activity</h3>
          <button
            onClick={() => onNavigate('inspections')}
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            Full Inspection History →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Batch</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Validation</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Approval</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data.recent_activity || []).map((row) => (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-900">{row.inspection_code}</td>
                  <td className="px-4 py-3 text-slate-700">{row.product_name}</td>
                  <td className="px-4 py-3 font-mono text-slate-600">{row.batch_number}</td>
                  <td className="px-4 py-3 text-slate-500">{row.inspection_date}</td>
                  <td className="px-4 py-3"><StatusBadge value={row.overall_status} size="xs" /></td>
                  <td className="px-4 py-3"><StatusBadge value={row.highest_severity} size="xs" /></td>
                  <td className="px-4 py-3"><StatusBadge value={row.approval_status} size="xs" /></td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => onOpenInspection(row.id)}
                      className="text-blue-600 hover:text-blue-800 font-semibold"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
