import React, { useEffect, useState } from 'react';
import { FileDown, FileSpreadsheet, Printer, FileText, ShieldCheck, Sparkles } from 'lucide-react';
import { api } from '../api/client';
import StatusBadge from '../components/StatusBadge';

export default function ReportsPage({ initialInspectionId = null, refreshKey }) {
  const [reports, setReports] = useState([]);
  const [selectedId, setSelectedId] = useState(initialInspectionId ? String(initialInspectionId) : '');
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.getReports().then((res) => {
      const list = res.reports || [];
      setReports(list);
      if (initialInspectionId) {
        setSelectedId(String(initialInspectionId));
      } else if (list.length > 0 && !selectedId) {
        setSelectedId(String(list[0].inspection_id));
      }
    });
  }, [initialInspectionId, refreshKey]);

  useEffect(() => {
    if (!selectedId) return;
    setLoading(true);
    api
      .previewReport(Number(selectedId))
      .then((res) => setPreview(res))
      .finally(() => setLoading(false));
  }, [selectedId, refreshKey]);

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Automated Compliance Reports</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Preview, print, or download PDF &amp; Excel compliance reports separating verified data from AI advisories.
          </p>
        </div>
        {preview && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => window.print()}
              className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" /> Print Report
            </button>
            <button
              onClick={() =>
                api.downloadExcel(Number(selectedId), preview.verified_inspection_data.inspection_code)
              }
              className="px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Download Excel
            </button>
            <button
              onClick={() =>
                api.downloadPdf(Number(selectedId), preview.verified_inspection_data.inspection_code)
              }
              className="px-3.5 py-2 text-xs font-semibold text-white bg-navy-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5"
            >
              <FileDown className="w-3.5 h-3.5" /> Download PDF
            </button>
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-4 gap-5">
        {/* Report Selector List */}
        <div className="no-print bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden h-fit">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-500">
            Generated Reports ({reports.length})
          </div>
          <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
            {reports.map((r) => {
              const active = String(r.inspection_id) === String(selectedId);
              return (
                <button
                  key={r.inspection_id}
                  onClick={() => setSelectedId(String(r.inspection_id))}
                  className={`w-full text-left px-4 py-3 transition-colors ${
                    active ? 'bg-blue-50 border-l-4 border-blue-600' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-slate-900">{r.report_id}</span>
                    <StatusBadge value={r.overall_status} size="xs" />
                  </div>
                  <div className="text-xs text-slate-700 mt-0.5 truncate">{r.product_name}</div>
                  <div className="text-[11px] text-slate-500 flex items-center justify-between mt-1">
                    <span>{r.batch_number}</span>
                    <span>{r.approval_status}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Printable Document Preview */}
        <div className="lg:col-span-3">
          {loading || !preview ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
              Loading report preview...
            </div>
          ) : (
            <div className="print-area bg-white rounded-xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
              {/* Company Masthead */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-navy-900 pb-4">
                <div>
                  <div className="flex items-center gap-2 text-navy-900">
                    <FileText className="w-5 h-5 text-blue-600" />
                    <h2 className="text-lg font-extrabold tracking-tight">
                      {preview.report_metadata.company_name}
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{preview.report_metadata.company_location}</p>
                  <p className="text-xs font-semibold text-blue-700 mt-1">
                    OFFICIAL MANUFACTURING QUALITY COMPLIANCE REPORT
                  </p>
                </div>
                <div className="text-right text-xs">
                  <div className="font-mono font-bold text-slate-900">{preview.report_metadata.report_id}</div>
                  <div className="text-slate-500 mt-0.5">Generated: {preview.report_metadata.generated_at}</div>
                  {preview.report_metadata.is_demo_record && (
                    <span className="mt-1 inline-block px-2 py-0.5 text-[10px] font-bold rounded bg-amber-100 text-amber-800">
                      DEMO RECORD
                    </span>
                  )}
                </div>
              </div>

              {/* Section 1: Verified Metadata */}
              <div>
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-navy-900 mb-3">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Part A: Verified Inspection &amp; Specification Data (Deterministic)
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  {[
                    ['Product Name', preview.verified_inspection_data.product_name],
                    ['Product ID / Rev', `${preview.verified_inspection_data.product_code} (${preview.verified_inspection_data.drawing_revision})`],
                    ['Batch Number', preview.verified_inspection_data.batch_number],
                    ['Inspection Date', preview.verified_inspection_data.inspection_date],
                    ['Inspector', preview.verified_inspection_data.inspector_name],
                    ['Supporting File', preview.verified_inspection_data.source_document],
                  ].map(([k, v]) => (
                    <div key={k} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[11px] text-slate-500">{k}</div>
                      <div className="font-semibold text-slate-900 mt-0.5">{v}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                  <span className="font-semibold text-slate-600">Deterministic Verdict:</span>
                  <StatusBadge value={preview.verified_inspection_data.overall_status} />
                  <span className="font-semibold text-slate-600 ml-2">Defect Severity:</span>
                  <StatusBadge value={preview.verified_inspection_data.highest_severity} />
                  <span className="font-semibold text-slate-600 ml-2">Approval Status:</span>
                  <StatusBadge value={preview.approval_status.status} />
                </div>
              </div>

              {/* Measurements Table */}
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-navy-900 text-white">
                    <tr>
                      <th className="px-3 py-2.5">Parameter</th>
                      <th className="px-3 py-2.5">Expected Specification</th>
                      <th className="px-3 py-2.5">Actual Value</th>
                      <th className="px-3 py-2.5">Diff</th>
                      <th className="px-3 py-2.5">Result</th>
                      <th className="px-3 py-2.5">Severity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {preview.verified_inspection_data.measurements.map((m) => (
                      <tr key={m.parameter_name} className={m.status === 'FAIL' ? 'bg-red-50/70' : ''}>
                        <td className="px-3 py-2.5 font-semibold text-slate-900">{m.parameter_name}</td>
                        <td className="px-3 py-2.5 text-slate-700">{m.expected_spec}</td>
                        <td className="px-3 py-2.5 font-mono font-semibold">{m.actual_value}</td>
                        <td className="px-3 py-2.5 font-mono text-slate-600">{m.difference}</td>
                        <td className="px-3 py-2.5"><StatusBadge value={m.status} size="xs" /></td>
                        <td className="px-3 py-2.5"><StatusBadge value={m.severity} size="xs" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Detected Deviations */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                  Detected Deviations
                </h3>
                {preview.verified_inspection_data.detected_deviations.length === 0 ? (
                  <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                    Zero specification deviations detected across all verified parameters.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {preview.verified_inspection_data.detected_deviations.map((d, i) => (
                      <div key={i} className="p-3 rounded-lg bg-red-50/60 border border-red-200 text-xs text-slate-800">
                        <span className="font-bold text-red-700">[{d.status} • {d.severity}] {d.parameter_name}:</span>{' '}
                        {d.explanation}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Part B: AI-Generated Advisory (Visually & Structurally Separated) */}
              <div className="p-4 rounded-xl bg-indigo-50/40 border border-indigo-200 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-900">
                    <Sparkles className="w-4 h-4 text-indigo-600" />
                    Part B: AI-Generated Inspection Summary &amp; Recommendations
                  </div>
                  <StatusBadge value={preview.ai_generated_advisory.ai_mode} size="xs" />
                </div>
                <p className="text-[11px] italic text-indigo-800 bg-white/80 p-2 rounded border border-indigo-100">
                  {preview.ai_generated_advisory.advisory_notice}
                </p>
                <p className="text-xs text-slate-800 leading-relaxed">
                  <strong>Summary:</strong> {preview.ai_generated_advisory.summary}
                </p>
                <div className="grid md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <div className="font-bold text-slate-800 mb-1">Potential Engineering Root Causes</div>
                    <ul className="list-disc pl-4 space-y-1 text-slate-700">
                      {(preview.ai_generated_advisory.root_causes || []).map((c, i) => <li key={i}>{c}</li>)}
                    </ul>
                  </div>
                  <div>
                    <div className="font-bold text-slate-800 mb-1">Recommended Corrective Actions</div>
                    <ul className="list-disc pl-4 space-y-1 text-slate-700">
                      {(preview.ai_generated_advisory.recommended_corrective_actions || []).map((r, i) => <li key={i}>{r}</li>)}
                    </ul>
                  </div>
                </div>
              </div>

              {/* Part C: Approval Sign-Off */}
              <div className="border-t border-slate-200 pt-4 text-xs">
                <h3 className="font-bold uppercase tracking-wider text-slate-700 mb-2">
                  Part C: Approval &amp; Disposition Sign-Off
                </h3>
                <div className="grid sm:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                  <div><span className="text-slate-500">Submitted By:</span> <strong>{preview.approval_status.submitted_by}</strong> ({preview.approval_status.submitted_at})</div>
                  <div><span className="text-slate-500">Reviewed By:</span> <strong>{preview.approval_status.reviewed_by}</strong> [{preview.approval_status.reviewed_role}]</div>
                  <div><span className="text-slate-500">Reviewed At:</span> {preview.approval_status.reviewed_at}</div>
                  <div><span className="text-slate-500">Concession Override:</span> {preview.approval_status.concession_override ? <strong className="text-red-700">YES (Failed Batch Override)</strong> : 'No'}</div>
                  <div className="sm:col-span-2">
                    <span className="text-slate-500">Reviewer Comments:</span> {preview.approval_status.approval_comment}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
