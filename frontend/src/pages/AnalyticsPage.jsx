import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LineChart,
  Line,
  Legend,
} from 'recharts';
import { api } from '../api/client';
import StatusBadge from '../components/StatusBadge';

export default function AnalyticsPage({ refreshKey }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .getAnalytics()
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  if (loading && !data) return <div className="p-8 text-sm text-slate-500">Loading Compliance Analytics...</div>;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Compliance Analytics &amp; Audit Intelligence</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Computed directly from stored database inspections ({data.total_inspections} total | Overall Pass Rate:{' '}
            <strong>{data.pass_percentage}%</strong>).
          </p>
        </div>
        {data.includes_demo_data && (
          <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold">
            Demo Data Included — Clearly Labelled
          </span>
        )}
      </div>

      {/* Charts Grid */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Products with Highest Non-Compliance Rate (%)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.product_failure_rates || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="product_code" tick={{ fontSize: 11 }} />
                <YAxis unit="%" domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="failure_rate" fill="#DC2626" radius={[6, 6, 0, 0]} name="Failure Rate %" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Inspection Pass Percentage Trend</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.trend_over_time || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis unit="%" domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="pass_rate" stroke="#2563EB" strokeWidth={2.5} name="Pass Rate %" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recurring Deviations & Batch Performance */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-bold text-slate-900">
            Recurring Specification Deviations
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-4 py-2.5">Parameter</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5 text-center">Fails</th>
                  <th className="px-4 py-2.5 text-center">Warnings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data.recurring_deviations || []).map((r, idx) => (
                  <tr key={idx}>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{r.product}</td>
                    <td className="px-4 py-2.5 text-slate-700">{r.parameter}</td>
                    <td className="px-4 py-2.5 text-slate-500">{r.category}</td>
                    <td className="px-4 py-2.5 text-center font-bold text-red-600">{r.fail_count}</td>
                    <td className="px-4 py-2.5 text-center font-bold text-amber-600">{r.warning_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-bold text-slate-900">
            Batch-Wise Quality Performance
          </div>
          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5">Batch</th>
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-4 py-2.5">Param Pass %</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data.batch_performance || []).map((b) => (
                  <tr key={b.inspection_code}>
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{b.batch_number}</td>
                    <td className="px-4 py-2.5 text-slate-700">{b.product_name}</td>
                    <td className="px-4 py-2.5 font-semibold">{b.pass_rate}%</td>
                    <td className="px-4 py-2.5"><StatusBadge value={b.overall_status} size="xs" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Audit Logs */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-bold text-slate-900">
          Security &amp; Compliance Audit Trail (Latest 25 Events)
        </div>
        <div className="overflow-x-auto max-h-64 overflow-y-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">Actor</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data.audit_logs || []).map((lg) => (
                <tr key={lg.id}>
                  <td className="px-4 py-2 text-slate-500 whitespace-nowrap">
                    {lg.created_at ? new Date(lg.created_at).toLocaleString() : '—'}
                  </td>
                  <td className="px-4 py-2 font-medium text-slate-800">{lg.actor_email}</td>
                  <td className="px-4 py-2 text-slate-600">{lg.actor_role}</td>
                  <td className="px-4 py-2 font-mono text-[11px] font-semibold text-blue-700">{lg.action}</td>
                  <td className="px-4 py-2 text-slate-600">{lg.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
