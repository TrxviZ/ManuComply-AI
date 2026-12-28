import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Send, AlertTriangle, ShieldAlert, Eye } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';

const TABS = [
  { id: 'PENDING_APPROVAL', label: 'Pending Approvals' },
  { id: 'DRAFT', label: 'Inspector Drafts' },
  { id: 'APPROVED', label: 'Approved Reports' },
  { id: 'REJECTED', label: 'Rejected Reports' },
  { id: 'ALL', label: 'All Workflows' },
];

export default function ApprovalsPage({ onOpenInspection, onDataChanged, refreshKey }) {
  const { user, canApprove } = useAuth();
  const [tab, setTab] = useState('PENDING_APPROVAL');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [comments, setComments] = useState({});
  const [overrides, setOverrides] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState('');

  const load = () => {
    setLoading(true);
    api
      .getApprovals(tab)
      .then((res) => setItems(res.approvals || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [tab, refreshKey]);

  const handleSubmit = async (item) => {
    setBusyId(item.id);
    setFeedback('');
    try {
      await api.submitApproval(item.id, comments[item.id] || 'Submitted for Quality Manager review.');
      setFeedback(`Submitted ${item.inspection_code} for Quality Manager approval.`);
      load();
      onDataChanged();
    } catch (e) {
      setFeedback(`Error: ${e.message}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDecide = async (item, decision) => {
    const c = (comments[item.id] || '').trim();
    if (!c) {
      setFeedback(`Please enter reviewer comments for ${item.inspection_code} before deciding.`);
      return;
    }
    setBusyId(item.id);
    setFeedback('');
    try {
      await api.decideApproval(item.id, decision, c, !!overrides[item.id]);
      setFeedback(`${item.inspection_code} marked as ${decision}.`);
      load();
      onDataChanged();
    } catch (e) {
      setFeedback(`Error: ${e.message}`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Approval Workflow Center</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Inspector Submit → Quality Manager Review → Final Compliance Disposition. Failed batches are protected against accidental approval.
        </p>
      </div>

      {!canApprove && (
        <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          Signed in as <strong>{user?.role}</strong>. You can submit Draft inspections; only a <strong>Quality Manager</strong> or <strong>Administrator</strong> can Approve or Reject batches. (Use the top-right Profile Menu to switch demo roles.)
        </div>
      )}

      {feedback && (
        <div className="p-3 rounded-xl bg-slate-900 text-white text-xs font-medium">{feedback}</div>
      )}

      {/* Workflow Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors ${
              tab === t.id
                ? 'bg-navy-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Cards */}
      {loading ? (
        <div className="p-8 text-sm text-slate-500">Loading approval queue...</div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          No inspections found in this workflow stage.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const isFailed = item.overall_status !== 'PASS';
            return (
              <div key={item.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold text-slate-900">{item.inspection_code}</h3>
                      <StatusBadge value={item.overall_status} size="xs" />
                      <StatusBadge value={item.highest_severity} size="xs" />
                      <StatusBadge value={item.approval_status} size="xs" />
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      <strong>{item.product_name}</strong> ({item.product_code}) • Batch{' '}
                      <span className="font-mono">{item.batch_number}</span> • Inspector: {item.inspector_name} • Date:{' '}
                      {item.inspection_date}
                    </p>
                  </div>
                  <button
                    onClick={() => onOpenInspection(item.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" /> View Details
                  </button>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                  <strong>AI Summary:</strong> {item.ai_summary}
                </div>

                {item.reviewed_by && (
                  <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <strong>Disposition by {item.reviewed_by} ({item.reviewed_role}):</strong> {item.approval_comment}{' '}
                    <span className="text-slate-400">
                      ({item.reviewed_at ? new Date(item.reviewed_at).toLocaleString() : ''})
                    </span>
                  </div>
                )}

                {/* Action Box */}
                {(item.approval_status === 'DRAFT' || (canApprove && item.approval_status === 'PENDING_APPROVAL')) && (
                  <div className="pt-2 border-t border-slate-100 space-y-3">
                    <textarea
                      rows={2}
                      value={comments[item.id] || ''}
                      onChange={(e) => setComments((prev) => ({ ...prev, [item.id]: e.target.value }))}
                      placeholder={
                        item.approval_status === 'DRAFT'
                          ? 'Optional submission notes for Quality Manager...'
                          : 'Mandatory reviewer comments (min 10 chars if authorizing concession override)...'
                      }
                      className="w-full p-2.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />

                    {canApprove && item.approval_status === 'PENDING_APPROVAL' && isFailed && (
                      <label className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!!overrides[item.id]}
                          onChange={(e) => setOverrides((prev) => ({ ...prev, [item.id]: e.target.checked }))}
                          className="mt-0.5"
                        />
                        <span>
                          <strong className="inline-flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" /> Failed Batch Guardrail:
                          </strong>{' '}
                          This batch returned <strong>{item.overall_status}</strong> in deterministic checks. Check to explicitly approve under documented concession override.
                        </span>
                      </label>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {item.approval_status === 'DRAFT' && (
                        <button
                          onClick={() => handleSubmit(item)}
                          disabled={busyId === item.id}
                          className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
                        >
                          <Send className="w-3.5 h-3.5" /> Submit for Manager Review
                        </button>
                      )}

                      {canApprove && item.approval_status === 'PENDING_APPROVAL' && (
                        <>
                          <button
                            onClick={() => handleDecide(item, 'APPROVED')}
                            disabled={busyId === item.id || (isFailed && !overrides[item.id])}
                            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve Report
                          </button>
                          <button
                            onClick={() => handleDecide(item, 'REJECTED')}
                            disabled={busyId === item.id}
                            className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject Batch
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
