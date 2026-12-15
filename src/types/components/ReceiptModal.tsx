import React, { useState } from 'react';
import { Check, Copy, MessageCircle, Printer, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatINR } from '../lib/calculators';
import { buildWhatsAppReceiptText, buildWhatsAppUrl } from '../lib/whatsapp';

export const ReceiptModal: React.FC = () => {
  const { activeReceipt, setActiveReceipt, snapshot } = useApp();
  const [copied, setCopied] = useState(false);

  if (!activeReceipt || !snapshot) return null;

  const shgName = snapshot.shgProfile.name;
  const text = buildWhatsAppReceiptText(shgName, activeReceipt);
  const waUrl = buildWhatsAppUrl(activeReceipt.phone, text);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200">
        <div className="bg-teal-700 text-white px-5 py-4 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-teal-100 font-medium">
              {shgName}
            </p>
            <h3 className="text-lg font-bold">{activeReceipt.title}</h3>
          </div>
          <button
            onClick={() => setActiveReceipt(null)}
            className="p-2 rounded-full hover:bg-teal-600/70 transition"
            aria-label="Close receipt"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-4 space-y-2.5 text-sm">
            <div className="flex justify-between text-xs text-slate-500">
              <span>Receipt: <strong className="text-slate-800">{activeReceipt.receiptNo}</strong></span>
              <span>Date: <strong className="text-slate-800">{activeReceipt.date}</strong></span>
            </div>
            <div className="flex justify-between items-center border-b border-slate-200 pb-2">
              <div>
                <p className="font-semibold text-slate-900">{activeReceipt.memberName}</p>
                <p className="text-xs text-slate-500">
                  {activeReceipt.memberCode} • {activeReceipt.phone}
                </p>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-200 uppercase">
                {activeReceipt.paymentMode}
              </span>
            </div>

            <div className="space-y-1.5 pt-1">
              {activeReceipt.items.map((item, idx) => (
                <div key={idx} className="flex justify-between text-slate-700">
                  <span className="text-slate-500">{item.label}</span>
                  <span className="font-medium text-slate-900">{item.value}</span>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-200 pt-2.5 flex justify-between items-center">
              <span className="font-bold text-slate-800">{activeReceipt.totalLabel}</span>
              <span className="text-lg font-extrabold text-teal-700">
                {formatINR(activeReceipt.totalAmount)}
              </span>
            </div>

            {activeReceipt.footerNote && (
              <p className="text-xs text-slate-500 pt-1 italic">{activeReceipt.footerNote}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 w-full py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-sm transition active:scale-[0.99]"
            >
              <MessageCircle className="w-5 h-5" />
              Send Receipt on WhatsApp
            </a>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={handleCopy}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-sm font-medium transition"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied!' : 'Copy Text'}
              </button>
              <button
                onClick={() => window.print()}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-sm font-medium transition"
              >
                <Printer className="w-4 h-4" />
                Print
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
