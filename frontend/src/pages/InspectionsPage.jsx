import React, { useEffect, useState } from 'react';
import { Search, Filter, FileDown, FileSpreadsheet, Eye, Trash2, RotateCcw } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';

export default function InspectionsPage({ initialSearch = '', onOpenInspection, onDataChanged, refreshKey }) {
  const { isAdmin } = useAuth();
  const [products, setProducts] = useState([]);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState(initialSearch);
  const [productId, setProductId] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [severity, setSeverity] = useState('ALL');
  const [approvalStatus, setApprovalStatus] = useState('ALL');
  const [inspector, setInspector] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    setSearch(initialSearch);
  }, [initialSearch]);

  useEffect(() => {
    api.getProducts().then((r) => setProducts(r.products || [])).catch(() => {});
  }, []);

  const fetchRecords = () => {
    setLoading(true);
    api
      .getInspections({
        search,
        product_id: productId,
        batch_number: batchNumber,
        status_filter: statusFilter,
        severity,
        approval_status: approvalStatus,
        inspector,
        date_from: dateFrom,
        date_to: dateTo,
      })
      .then((res) => setRecords(res.inspections || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchRecords();
  }, [productId, statusFilter, severity, approvalStatus, dateFrom, dateTo, refreshKey]);

  const resetFilters = () => {
    setSearch('');
    setProductId('');
    setBatchNumber('');
    setStatusFilter('ALL');
    setSeverity('ALL');
    setApprovalStatus('ALL');
    setInspector('');
    setDateFrom('');
    setDateTo('');
  };

  const handleDelete = async (rec) => {
    if (!window.confirm(`Permanently delete inspection record ${rec.inspection_code}?`)) return;
    await api.deleteInspection(rec.id);
    fetchRecords();
    onDataChanged();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Inspection History &amp; Registry</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Search, filter, audit, and export historical manufacturing compliance inspections.
          </p>
        </div>
        <button
          onClick={resetFilters}
          className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset Filters
        </button>
      </div>

      {/* Filters Card */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          fetchRecords();
        }}
        className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3"
      >
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, product, batch..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <select
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="">All Products</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.product_code} — {p.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Validation Statuses</option>
            <option value="PASS">PASS</option>
            <option value="FAIL">FAIL</option>
            <option value="INCOMPLETE">INCOMPLETE</option>
          </select>

          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Severities</option>
            <option value="CRITICAL">CRITICAL</option>
            <option value="HIGH">HIGH</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LOW">LOW</option>
            <option value="NONE">NONE</option>
          </select>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <select
            value={approvalStatus}
            onChange={(e) => setApprovalStatus(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Approval Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="PENDING_APPROVAL">Pending Approval</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </select>

          <input
            type="text"
            value={batchNumber}
            onChange={(e) => setBatchNumber(e.target.value)}
            placeholder="Filter by batch..."
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />

          <input
            type="text"
            value={inspector}
            onChange={(e) => setInspector(e.target.value)}
            placeholder="Filter by inspector..."
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            title="Date From"
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />

          <div className="flex gap-2">
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              title="Date To"
              className="flex-1 px-2 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <button
              type="submit"
              className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1"
            >
              <Filter className="w-3.5 h-3.5" /> Apply
            </button>
          </div>
        </div>
      </form>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Inspection ID</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Batch</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Inspector</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Approval</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                    Loading inspections...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                    No inspection records match your current filters.
                  </td>
                </tr>
              ) : (
                records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {rec.inspection_code}
                      {rec.is_demo && (
                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded">
                          DEMO
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{rec.product_name}</div>
                      <div className="text-[11px] text-slate-400">{rec.product_code}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700">{rec.batch_number}</td>
                    <td className="px-4 py-3 text-slate-600">{rec.inspection_date}</td>
                    <td className="px-4 py-3 text-slate-700">{rec.inspector_name}</td>
                    <td className="px-4 py-3"><StatusBadge value={rec.overall_status} size="xs" /></td>
                    <td className="px-4 py-3"><StatusBadge value={rec.highest_severity} size="xs" /></td>
                    <td className="px-4 py-3"><StatusBadge value={rec.approval_status} size="xs" /></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => onOpenInspection(rec.id)}
                          title="Open Inspection Detail"
                          className="p-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => api.downloadPdf(rec.id, rec.inspection_code)}
                          title="Download PDF Report"
                          className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => api.downloadExcel(rec.id, rec.inspection_code)}
                          title="Download Excel Report"
                          className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                        </button>
                        {isAdmin && (
                          <button
                            onClick={() => handleDelete(rec)}
                            title="Delete Record (Admin)"
                            className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
