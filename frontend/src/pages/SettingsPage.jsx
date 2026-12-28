import React, { useEffect, useState } from 'react';
import { Database, Cpu, ShieldCheck, RotateCcw } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';

export default function SettingsPage({ health, onDataChanged }) {
  const { isAdmin } = useAuth();
  const [products, setProducts] = useState([]);
  const [resetting, setResetting] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    api.getProducts().then((res) => setProducts(res.products || [])).catch(() => {});
  }, []);

  const handleReset = async () => {
    if (!window.confirm('Reset database to the initial clean demo dataset? Custom records will be removed.')) return;
    setResetting(true);
    setMsg('');
    try {
      const res = await api.resetDemo();
      setMsg(res.message);
      onDataChanged();
    } catch (e) {
      setMsg(`Reset failed: ${e.message}`);
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">System Settings &amp; Product Specifications</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Inspect active AI runtime configuration, official engineering tolerance catalogs, and governance rules.
        </p>
      </div>

      {msg && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">{msg}</div>}

      {/* Runtime Cards */}
      <div className="grid md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
            <Cpu className="w-4 h-4 text-blue-600" /> GenAI Runtime
          </div>
          <div className="mt-2">
            <StatusBadge value={health?.ai_mode || 'DEMO_MODE'} />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Model: <code className="font-mono">{health?.gemini_model || 'gemini-2.5-flash'}</code>. Set{' '}
            <code className="font-mono">GEMINI_API_KEY</code> in Vercel Environment Variables (or local <code className="font-mono">.env</code>) to enable live Gemini responses.
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
            <Database className="w-4 h-4 text-emerald-600" /> Database Engine
          </div>
          <div className="mt-2 text-sm font-bold text-slate-900">{health?.database || 'SQLite'}</div>
          <p className="mt-1 text-xs text-slate-500">
            Powered by SQLAlchemy 2.0. Set <code className="font-mono">DATABASE_URL=postgresql://...</code> (Neon / Supabase) in Vercel Environment Variables for persistent storage. On Vercel without it, SQLite uses ephemeral <code className="font-mono">/tmp</code> storage.
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <ShieldCheck className="w-4 h-4 text-indigo-600" /> Governance &amp; Demo Reset
            </div>
            <p className="mt-2 text-xs text-slate-500">
              API keys remain server-side only. AI never computes numerical pass/fail results.
            </p>
          </div>
          {isAdmin && (
            <button
              onClick={handleReset}
              disabled={resetting}
              className="mt-3 px-3 py-2 bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> {resetting ? 'Resetting...' : 'Reset Demo Database'}
            </button>
          )}
        </div>
      </div>

      {/* Product Specification Catalog */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-900">Controlled Product Specification Catalog ({products.length})</h2>
          <p className="text-xs text-slate-500">Official engineering limits enforced deterministically by the backend validation engine.</p>
        </div>
        <div className="divide-y divide-slate-200">
          {products.map((p) => (
            <div key={p.id} className="p-5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-bold text-blue-700 mr-2">{p.product_code}</span>
                  <span className="text-sm font-bold text-slate-900">{p.name}</span>
                  <span className="ml-2 text-xs text-slate-500">({p.category} • {p.drawing_revision})</span>
                </div>
              </div>
              <p className="text-xs text-slate-600">{p.description}</p>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
                {(p.specs || []).map((sp) => (
                  <div key={sp.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                    <div className="font-semibold text-slate-900">{sp.parameter_name}</div>
                    <div className="font-mono text-blue-700 mt-0.5">{sp.expected_spec_display}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {sp.defect_category} • {sp.criticality}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
