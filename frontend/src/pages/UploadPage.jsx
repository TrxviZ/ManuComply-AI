import React, { useEffect, useState, useRef } from 'react';
import {
  UploadCloud,
  FileCheck2,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Send,
  FileDown,
  FileSpreadsheet,
  Bot,
  Wand2,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';

export default function UploadPage({ onDataChanged, onOpenAssistant, onOpenReport }) {
  const { user } = useAuth();
  const fileInputRef = useRef(null);
  const [products, setProducts] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [validating, setValidating] = useState(false);
  const [submittingApproval, setSubmittingApproval] = useState(false);
  const [error, setError] = useState('');

  // Extraction state
  const [extractResult, setExtractResult] = useState(null);

  // Editable verification form
  const [productId, setProductId] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [inspectionDate, setInspectionDate] = useState(new Date().toISOString().slice(0, 10));
  const [inspectorName, setInspectorName] = useState(user?.full_name || '');
  const [sourceFilename, setSourceFilename] = useState('manual_entry');
  const [notes, setNotes] = useState('');
  const [measurements, setMeasurements] = useState([]);

  // Created & deterministically validated inspection record
  const [validatedRecord, setValidatedRecord] = useState(null);

  useEffect(() => {
    api.getProducts().then((res) => {
      const list = res.products || [];
      setProducts(list);
      if (list.length > 0 && !productId) {
        applyProductTemplate(list[0]);
      }
    });
  }, []);

  const applyProductTemplate = (prod, presetValues = {}) => {
    setProductId(String(prod.id));
    setMeasurements(
      (prod.specs || []).map((sp) => ({
        parameter_name: sp.parameter_name,
        expected_spec: sp.expected_spec_display,
        unit: sp.unit,
        actual_value:
          presetValues[sp.parameter_name] !== undefined && presetValues[sp.parameter_name] !== null
            ? String(presetValues[sp.parameter_name])
            : '',
      }))
    );
  };

  const handleProductChange = (newId) => {
    const found = products.find((p) => String(p.id) === String(newId));
    if (found) {
      applyProductTemplate(found);
    }
  };

  const processFile = async (file) => {
    if (!file) return;
    setError('');
    setValidatedRecord(null);
    setUploading(true);
    try {
      const res = await api.uploadDocument(file);
      setExtractResult(res);
      const ex = res.extracted;
      setSourceFilename(res.filename);
      setProductId(ex.product_id ? String(ex.product_id) : productId);
      setBatchNumber(ex.batch_number || '');
      setInspectionDate(ex.inspection_date || new Date().toISOString().slice(0, 10));
      setInspectorName(ex.inspector_name || user?.full_name || '');
      setNotes(ex.notes || '');
      setMeasurements(
        (ex.measurements || []).map((m) => ({
          parameter_name: m.parameter_name,
          expected_spec: m.expected_spec,
          unit: m.unit,
          actual_value: m.actual_value !== null && m.actual_value !== undefined ? String(m.actual_value) : '',
        }))
      );
    } catch (e) {
      setError(e.message || 'Document upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const loadMasterPromptSample = () => {
    const shaft = products.find((p) => p.product_code === 'ISS-2026') || products[0];
    if (!shaft) return;
    setError('');
    setValidatedRecord(null);
    setExtractResult({
      filename: 'industrial_steel_shaft_sample.csv',
      file_type: 'CSV',
      extraction_status: 'EXTRACTED',
      ai_mode: 'DETERMINISTIC_PARSER',
      raw_preview:
        'Product: Industrial Steel Shaft (ISS-2026)\nDiameter: 20.18 mm (Spec: 20.00 ± 0.10 mm)\nLength: 150.20 mm (Spec: 150.00 ± 0.50 mm)\nHardness: 62 HRC (Spec: 60–65 HRC)\nSurface Roughness: 1.2 μm (Spec: Max 1.6 μm)',
      missing_fields: [],
      warnings: [],
    });
    setSourceFilename('industrial_steel_shaft_sample.csv');
    setBatchNumber(`BATCH-ISS-${Math.floor(1000 + Math.random() * 8999)}`);
    setInspectionDate(new Date().toISOString().slice(0, 10));
    setInspectorName(user?.full_name || 'Karthik Subramanian');
    setNotes('Loaded Master Prompt reference scenario: Industrial Steel Shaft with oversize diameter (20.18 mm).');
    applyProductTemplate(shaft, {
      Diameter: 20.18,
      Length: 150.2,
      Hardness: 62,
      'Surface Roughness': 1.2,
    });
  };

  const handleValidate = async (e) => {
    e.preventDefault();
    setError('');
    if (!productId) return setError('Select a product specification.');
    if (!batchNumber.trim()) return setError('Batch number is required.');
    if (!inspectorName.trim()) return setError('Inspector name is required.');

    setValidating(true);
    try {
      const payload = {
        product_id: Number(productId),
        batch_number: batchNumber.trim(),
        inspection_date: inspectionDate,
        inspector_name: inspectorName.trim(),
        source_filename: sourceFilename,
        notes,
        measurements: measurements.map((m) => ({
          parameter_name: m.parameter_name,
          actual_value: m.actual_value.trim() === '' ? null : Number(m.actual_value),
        })),
      };
      const created = await api.validateAndCreateInspection(payload);
      setValidatedRecord(created);
      onDataChanged();
    } catch (err) {
      setError(err.message || 'Validation failed.');
    } finally {
      setValidating(false);
    }
  };

  const handleSubmitRecord = async () => {
    if (!validatedRecord) return;
    setSubmittingApproval(true);
    try {
      const updated = await api.submitApproval(
        validatedRecord.id,
        'Verified extracted values and deterministic validation output. Submitted for Quality Manager review.'
      );
      setValidatedRecord(updated);
      onDataChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingApproval(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">AI Inspection Document Upload &amp; Validation</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Upload PDF, Excel, CSV, or scanned inspection images → verify extracted fields → run deterministic specification checks.
          </p>
        </div>
        <button
          type="button"
          onClick={loadMasterPromptSample}
          className="px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg flex items-center gap-1.5"
        >
          <Wand2 className="w-3.5 h-3.5" /> Load Reference Shaft Demo (FAIL Test)
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {/* Step 1: Drag & Drop Upload Zone */}
      <div className="grid lg:grid-cols-3 gap-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            if (e.dataTransfer.files?.[0]) processFile(e.dataTransfer.files[0]);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`lg:col-span-2 cursor-pointer rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
            dragActive
              ? 'border-blue-500 bg-blue-50/70'
              : 'border-slate-300 bg-white hover:border-blue-400 hover:bg-slate-50/50'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.csv,.xlsx,.xls,.jpg,.jpeg,.png"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.[0]) processFile(e.target.files[0]);
              e.target.value = '';
            }}
          />
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
            <UploadCloud className="w-6 h-6" />
          </div>
          <h2 className="mt-3 text-sm font-bold text-slate-900">
            {uploading ? 'Extracting document content...' : 'Drag & drop inspection sheet here, or click to browse'}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Supports PDF, Excel (.xlsx), CSV, and Scanned Images (JPG, PNG) — up to 4 MB on Vercel (15 MB locally).
          </p>
          <p className="mt-2 text-[11px] text-slate-400">
            Tip: Sample inspection files are included in the project&apos;s <code className="font-mono text-slate-600">sample_docs/</code> folder.
          </p>
        </div>

        {/* Extraction Status Panel */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Extraction Status</h3>
              {extractResult && <StatusBadge value={extractResult.ai_mode} size="xs" />}
            </div>
            {!extractResult ? (
              <p className="mt-3 text-xs text-slate-500">
                No file uploaded yet. Upload a document or edit the verification form manually below.
              </p>
            ) : (
              <div className="mt-3 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-semibold text-slate-800">
                  <FileCheck2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="truncate">{extractResult.filename}</span>
                </div>
                {extractResult.missing_fields?.length > 0 && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">
                    <strong>Missing / Unclear Fields:</strong> {extractResult.missing_fields.join(', ')}
                  </div>
                )}
                {extractResult.warnings?.map((w, i) => (
                  <div key={i} className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">
                    {w}
                  </div>
                ))}
                <div className="bg-slate-900 text-slate-200 rounded-lg p-2.5 font-mono text-[10px] max-h-28 overflow-y-auto whitespace-pre-wrap">
                  {extractResult.raw_preview}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Step 2: Human Verification Form */}
      <form onSubmit={handleValidate} className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Step 2: Verify Extracted Inspection Fields</h2>
            <p className="text-xs text-slate-500">Review or correct extracted values before running deterministic validation.</p>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
            Source: {sourceFilename}
          </span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Product Specification</label>
            <select
              value={productId}
              onChange={(e) => handleProductChange(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.product_code} — {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Batch Number *</label>
            <input
              type="text"
              required
              value={batchNumber}
              onChange={(e) => setBatchNumber(e.target.value)}
              placeholder="e.g. BATCH-ISS-2026-01"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Inspection Date *</label>
            <input
              type="date"
              required
              value={inspectionDate}
              onChange={(e) => setInspectionDate(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Inspector Name *</label>
            <input
              type="text"
              required
              value={inspectorName}
              onChange={(e) => setInspectorName(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Measurement Inputs Table */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
            Measured Parameter Values (Leave blank if missing)
          </h3>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5">Parameter</th>
                  <th className="px-4 py-2.5">Official Specification Limit</th>
                  <th className="px-4 py-2.5">Actual Measured Value</th>
                  <th className="px-4 py-2.5">Unit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {measurements.map((m, idx) => (
                  <tr key={m.parameter_name}>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{m.parameter_name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{m.expected_spec}</td>
                    <td className="px-4 py-2.5">
                      <input
                        type="number"
                        step="any"
                        value={m.actual_value}
                        onChange={(e) => {
                          const next = [...measurements];
                          next[idx] = { ...next[idx], actual_value: e.target.value };
                          setMeasurements(next);
                        }}
                        placeholder="Enter measurement..."
                        className={`w-44 px-3 py-1.5 text-xs font-mono border rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none ${
                          m.actual_value === '' ? 'border-amber-300 bg-amber-50/40' : 'border-slate-300'
                        }`}
                      />
                    </td>
                    <td className="px-4 py-2.5 text-slate-500">{m.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Inspection Notes</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional shop-floor observations, machine line, gauge calibration ID..."
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            type="submit"
            disabled={validating}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold rounded-lg flex items-center gap-2 shadow-sm"
          >
            <CheckCircle2 className="w-4 h-4" />
            {validating ? 'Running Deterministic Validation & AI Analysis...' : 'Run Deterministic Validation & Save Record'}
          </button>
        </div>
      </form>

      {/* Step 3: Live Validation Results + AI Deviation Analysis */}
      {validatedRecord && (
        <div className="bg-white rounded-xl border-2 border-blue-200 p-6 shadow-md space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-base font-bold text-slate-900">
                  Validation Result: {validatedRecord.inspection_code}
                </h2>
                <StatusBadge value={validatedRecord.overall_status} />
                <StatusBadge value={validatedRecord.highest_severity} />
                <StatusBadge value={validatedRecord.approval_status} />
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {validatedRecord.product_name} • Batch {validatedRecord.batch_number} • Verified deterministically
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {validatedRecord.approval_status === 'DRAFT' && (
                <button
                  onClick={handleSubmitRecord}
                  disabled={submittingApproval}
                  className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" /> Submit for Manager Approval
                </button>
              )}
              <button
                onClick={() => onOpenAssistant(validatedRecord.id)}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg flex items-center gap-1.5"
              >
                <Bot className="w-3.5 h-3.5" /> Ask AI
              </button>
              <button
                onClick={() => onOpenReport(validatedRecord.id)}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg"
              >
                Preview Report
              </button>
              <button
                onClick={() => api.downloadPdf(validatedRecord.id, validatedRecord.inspection_code)}
                className="px-3 py-2 bg-navy-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
              >
                <FileDown className="w-3.5 h-3.5" /> PDF
              </button>
              <button
                onClick={() => api.downloadExcel(validatedRecord.id, validatedRecord.inspection_code)}
                className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5">Parameter</th>
                  <th className="px-3 py-2.5">Expected Spec</th>
                  <th className="px-3 py-2.5">Tolerance</th>
                  <th className="px-3 py-2.5">Actual</th>
                  <th className="px-3 py-2.5">Difference</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Severity</th>
                  <th className="px-3 py-2.5">Explanation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(validatedRecord.measurements || []).map((m) => (
                  <tr key={m.parameter_name} className={m.status === 'FAIL' ? 'bg-red-50/60' : ''}>
                    <td className="px-3 py-2.5 font-semibold text-slate-900">{m.parameter_name}</td>
                    <td className="px-3 py-2.5">{m.expected_spec}</td>
                    <td className="px-3 py-2.5 text-slate-500">{m.acceptable_tolerance}</td>
                    <td className="px-3 py-2.5 font-mono font-semibold">
                      {m.actual_value !== null ? `${m.actual_value} ${m.unit}` : 'MISSING'}
                    </td>
                    <td className="px-3 py-2.5 font-mono">
                      {m.difference !== null ? `${m.difference > 0 ? '+' : ''}${m.difference}` : '—'}
                    </td>
                    <td className="px-3 py-2.5"><StatusBadge value={m.status} size="xs" /></td>
                    <td className="px-3 py-2.5"><StatusBadge value={m.severity} size="xs" /></td>
                    <td className="px-3 py-2.5 text-slate-600">{m.explanation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-600" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                AI Deviation Explanation &amp; Corrective Advisory
              </h3>
              <StatusBadge value={validatedRecord.ai_mode} size="xs" />
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">{validatedRecord.ai_summary}</p>
            <div className="grid md:grid-cols-2 gap-4 text-xs">
              <div>
                <div className="font-bold text-slate-700 mb-1">Likely Engineering Causes:</div>
                <ul className="list-disc pl-4 space-y-1 text-slate-600">
                  {(validatedRecord.ai_root_causes || []).map((c, i) => <li key={i}>{c}</li>)}
                </ul>
              </div>
              <div>
                <div className="font-bold text-slate-700 mb-1">Recommended Next Inspection / Actions:</div>
                <ul className="list-disc pl-4 space-y-1 text-slate-600">
                  {(validatedRecord.ai_recommendations || []).map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
