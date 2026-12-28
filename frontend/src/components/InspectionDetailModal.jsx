import React, { useState } from 'react';
import { X, FileDown, FileSpreadsheet, Send, Bot, Sparkles, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import StatusBadge from './StatusBadge';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function InspectionDetailModal({ inspection, onClose, onUpdated, onOpenAssistant, onOpenReport }) {
  const { canApprove } = useAuth();
  const [comment, setComment] = useState('');
  const [confirmOverride, setConfirmOverride] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  if (!inspection) return null;

  const isFailedOrIncomplete = inspection.overall_status !== 'PASS';

  const handleSubmitForApproval = async () => {
    setBusy(true);
    setErr('');
    try {
      const updated = await api.submitApproval(inspection.id, comment);
      setComment('');
      onUpdated(updated);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDecision = async (decision) => {
    if (!comment.trim()) {
      setErr('Please enter reviewer comments before approving or rejecting.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const updated = await api.decideApproval(inspection.id, decision, comment, confirmOverride);
      setComment('');
      setConfirmOverride(false);
      onUpdated(updated);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshAi = async () => {
    setBusy(true);
    setErr('');
    try {
      const updated = await api.rerunAiAnalysis(inspection.id);
      onUpdated(updated);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-navy-900 text-white flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="text-base font-bold">{inspection.inspection_code}</h3>
              <StatusBadge value={inspection.overall_status} size="xs" />
              <StatusBadge value={inspection.approval_status} size="xs" />
              {inspection.concession_override && (
                <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-red-600 text-white">
                  CONCESSION OVERRIDE
                </span>
              )}
            </div>
            <p className="text-xs text-slate-300 mt-1">
              {inspection.product_name} ({inspection.product_code}) • Batch {inspection.batch_number} • {inspection.inspection_date}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {err && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{err}</div>
          )}

          {/* Meta Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Inspector</div>
              <div className="font-semibold text-slate-900 mt-0.5">{inspection.inspector_name}</div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Source File</div>
              <div className="font-semibold text-slate-900 mt-0.5 truncate" title={inspection.source_filename}>
                {inspection.source_filename}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Highest Severity</div>
              <div className="mt-1"><StatusBadge value={inspection.highest_severity} size="xs" /></div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Summary Counts</div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {inspection.pass_count} Pass / {inspection.fail_count} Fail / {inspection.missing_count} Missing
              </div>
            </div>
          </div>

          {/* Deterministic Validation Table */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-sm font-bold text-slate-900">
                Verified Specification Validation (Deterministic Engine)
              </h4>
              <span className="text-[11px] text-slate-500">Calculated strictly by backend numerical rules</span>
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5">Parameter</th>
                    <th className="px-3 py-2.5">Expected Spec</th>
                    <th className="px-3 py-2.5">Actual Value</th>
                    <th className="px-3 py-2.5">Diff</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Severity</th>
                    <th className="px-3 py-2.5">Deterministic Explanation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(inspection.measurements || []).map((m) => (
                    <tr
                      key={m.id || m.parameter_name}
                      className={m.status === 'FAIL' ? 'bg-red-50/50' : m.status === 'WARNING' ? 'bg-amber-50/40' : ''}
                    >
                      <td className="px-3 py-2.5 font-semibold text-slate-900">{m.parameter_name}</td>
                      <td className="px-3 py-2.5 text-slate-700">{m.expected_spec}</td>
                      <td className="px-3 py-2.5 font-mono font-semibold">
                        {m.actual_value !== null && m.actual_value !== undefined
                          ? `${m.actual_value} ${m.unit}`
                          : 'MISSING'}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-600">
                        {m.difference !== null && m.difference !== undefined
                          ? `${m.difference > 0 ? '+' : ''}${m.difference}`
                          : '—'}
                      </td>
                      <td className="px-3 py-2.5"><StatusBadge value={m.status} size="xs" /></td>
                      <td className="px-3 py-2.5"><StatusBadge value={m.severity} size="xs" /></td>
                      <td className="px-3 py-2.5 text-slate-600 max-w-xs">{m.explanation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* AI Advisory Section (Clearly Distinguished) */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-600" />
                <h4 className="text-sm font-bold text-slate-900">AI Deviation Explanation &amp; Advisory</h4>
                <StatusBadge value={inspection.ai_mode} size="xs" />
              </div>
              <button
                onClick={handleRefreshAi}
                disabled={busy}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 disabled:opacity-50"
              >
                Re-run AI Analysis
              </button>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">{inspection.ai_summary}</p>
            <div className="grid md:grid-cols-2 gap-4 pt-1">
              <div>
                <div className="text-[11px] font-bold uppercase text-slate-500 mb-1">Potential Root Causes</div>
                <ul className="list-disc pl-4 text-xs text-slate-700 space-y-1">
                  {(inspection.ai_root_causes || []).map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase text-slate-500 mb-1">Recommended Corrective Actions</div>
                <ul className="list-disc pl-4 text-xs text-slate-700 space-y-1">
                  {(inspection.ai_recommendations || []).map((r, idx) => (
                    <li key={idx}>{r}</li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="text-[11px] text-slate-500 italic">
              Advisory notice: AI explanations support engineering review only and do not alter deterministic pass/fail results.
            </div>
          </div>

          {/* Workflow Actions */}
          <div className="p-4 rounded-xl border border-slate-200 space-y-3">
            <h4 className="text-sm font-bold text-slate-900">Approval Workflow Actions</h4>
            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Enter submission note or Quality Manager approval/rejection comment..."
              className="w-full p-2.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />

            {canApprove && isFailedOrIncomplete && inspection.approval_status !== 'APPROVED' && (
              <label className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmOverride}
                  onChange={(e) => setConfirmOverride(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <strong className="flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> Failed/Incomplete Batch Concession Confirmation:
                  </strong>
                  I acknowledge this batch failed deterministic checks and explicitly authorize a documented concession override.
                </span>
              </label>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {inspection.approval_status === 'DRAFT' && (
                <button
                  onClick={handleSubmitForApproval}
                  disabled={busy}
                  className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" /> Submit for Manager Review
                </button>
              )}

              {canApprove && inspection.approval_status !== 'APPROVED' && (
                <button
                  onClick={() => handleDecision('APPROVED')}
                  disabled={busy || (isFailedOrIncomplete && !confirmOverride)}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Approve Report
                </button>
              )}

              {canApprove && inspection.approval_status !== 'REJECTED' && (
                <button
                  onClick={() => handleDecision('REJECTED')}
                  disabled={busy}
                  className="px-3.5 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
                >
                  <XCircle className="w-3.5 h-3.5" /> Reject Batch
                </button>
              )}
            </div>

            {/* Approval History */}
            {inspection.approval_logs && inspection.approval_logs.length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <div className="text-[11px] font-bold uppercase text-slate-400 mb-1.5">Workflow Audit Trail</div>
                <div className="space-y-1.5">
                  {inspection.approval_logs.map((lg) => (
                    <div key={lg.id} className="text-xs text-slate-600 flex items-start justify-between gap-2">
                      <div>
                        <span className="font-semibold text-slate-800">{lg.action}</span> by {lg.actor_name} ({lg.actor_role}) — {lg.comment}
                      </div>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap">
                        {lg.timestamp ? new Date(lg.timestamp).toLocaleString() : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                onClose();
                onOpenAssistant(inspection.id);
              }}
              className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg flex items-center gap-1.5"
            >
              <Bot className="w-3.5 h-3.5" /> Ask AI Assistant
            </button>
            <button
              onClick={() => {
                onClose();
                onOpenReport(inspection.id);
              }}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg"
            >
              Preview Full Report
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => api.downloadPdf(inspection.id, inspection.inspection_code)}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-navy-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5"
            >
              <FileDown className="w-3.5 h-3.5" /> PDF
            </button>
            <button
              onClick={() => api.downloadExcel(inspection.id, inspection.inspection_code)}
              className="px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
