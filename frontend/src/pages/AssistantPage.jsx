import React, { useEffect, useState, useRef } from 'react';
import { Bot, Send, User, ShieldAlert } from 'lucide-react';
import { api } from '../api/client';
import StatusBadge from '../components/StatusBadge';

const QUICK_PROMPTS = [
  'Why did this product fail inspection?',
  'Which parameters are outside tolerance?',
  'What could cause this deviation?',
  'What additional inspection is recommended?',
  'Summarize this inspection in simple language.',
  'What corrective actions should be considered?',
  'Explain the compliance status of this batch.',
];

export default function AssistantPage({ initialInspectionId = null }) {
  const [inspections, setInspections] = useState([]);
  const [selectedId, setSelectedId] = useState(initialInspectionId ? String(initialInspectionId) : '');
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    api.getInspections().then((res) => {
      const list = res.inspections || [];
      setInspections(list);
      if (initialInspectionId) {
        setSelectedId(String(initialInspectionId));
      } else if (list.length > 0 && !selectedId) {
        setSelectedId(String(list[0].id));
      }
    });
  }, [initialInspectionId]);

  const selectedInspection = inspections.find((i) => String(i.id) === String(selectedId));

  useEffect(() => {
    if (selectedInspection) {
      setMessages([
        {
          role: 'assistant',
          ai_mode: selectedInspection.ai_mode,
          content: `Connected to verified record **${selectedInspection.inspection_code}** (${selectedInspection.product_name}, Batch ${selectedInspection.batch_number} — Status: **${selectedInspection.overall_status}**). Ask me about deviations, root causes, corrective actions, or request a plain-language summary.`,
        },
      ]);
    }
  }, [selectedId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (textToSend) => {
    const msg = (textToSend ?? input).trim();
    if (!msg || !selectedId || sending) return;

    const userEntry = { role: 'user', content: msg };
    const nextHistory = [...messages, userEntry];
    setMessages(nextHistory);
    setInput('');
    setSending(true);

    try {
      const res = await api.chatAi({
        inspection_id: Number(selectedId),
        message: msg,
        history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
      });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.reply,
          ai_mode: res.ai_mode,
          disclaimer: res.disclaimer,
        },
      ]);
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: `Error querying AI assistant: ${e.message}` },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">GenAI Quality Inspection Assistant</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Grounded strictly in the selected verified inspection record and specification limits.
          </p>
        </div>
        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg min-w-[280px] focus:ring-2 focus:ring-blue-500 focus:outline-none"
        >
          {inspections.map((i) => (
            <option key={i.id} value={i.id}>
              {i.inspection_code} — {i.product_name} ({i.batch_number}) [{i.overall_status}]
            </option>
          ))}
        </select>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        {/* Left Context Card */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-4 h-fit">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Active Grounding Context</h2>
            {selectedInspection && <StatusBadge value={selectedInspection.overall_status} size="xs" />}
          </div>
          {selectedInspection ? (
            <div className="space-y-3 text-xs">
              <div>
                <div className="font-bold text-slate-900">{selectedInspection.product_name}</div>
                <div className="text-slate-500">
                  {selectedInspection.inspection_code} • Batch {selectedInspection.batch_number}
                </div>
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                {(selectedInspection.measurements || []).map((m) => (
                  <div key={m.parameter_name} className="px-3 py-2 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-800">{m.parameter_name}</div>
                      <div className="text-[11px] text-slate-500">
                        Spec: {m.expected_spec} | Actual:{' '}
                        {m.actual_value !== null ? `${m.actual_value} ${m.unit}` : 'MISSING'}
                      </div>
                    </div>
                    <StatusBadge value={m.status} size="xs" />
                  </div>
                ))}
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <span>
                  The assistant cannot fabricate measurements or regulatory certifications. Unavailable details are explicitly disclosed.
                </span>
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-500">Select an inspection record above.</div>
          )}
        </div>

        {/* Right Chat Workspace */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col h-[560px]">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap gap-1.5 bg-slate-50/70">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                disabled={sending || !selectedId}
                onClick={() => sendMessage(qp)}
                className="px-2.5 py-1 text-[11px] font-medium bg-white border border-slate-200 hover:border-blue-400 hover:text-blue-700 rounded-full transition-colors"
              >
                {qp}
              </button>
            ))}
          </div>

          <div className="flex-1 p-4 overflow-y-auto space-y-4">
            {messages.map((m, idx) => (
              <div key={idx} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {m.role !== 'user' && (
                  <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-4 h-4" />
                  </div>
                )}
                <div
                  className={`max-w-[82%] rounded-xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-navy-900 text-white'
                      : 'bg-slate-50 border border-slate-200 text-slate-800'
                  }`}
                >
                  {m.content}
                  {m.disclaimer && (
                    <div className="mt-2 pt-2 border-t border-slate-200 text-[10px] text-slate-500 flex items-center justify-between gap-2">
                      <span>{m.disclaimer}</span>
                      {m.ai_mode && <StatusBadge value={m.ai_mode} size="xs" />}
                    </div>
                  )}
                </div>
                {m.role === 'user' && (
                  <div className="w-7 h-7 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-4 h-4" />
                  </div>
                )}
              </div>
            ))}
            {sending && (
              <div className="text-xs text-slate-400 italic pl-10">Analyzing verified inspection record...</div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-3 border-t border-slate-200 flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about tolerances, causes, corrective actions, or batch compliance..."
              className="flex-1 px-3.5 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" /> Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
