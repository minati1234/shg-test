import { ReceiptData } from '../types';
import { formatINR } from './calculators';

export function buildWhatsAppReceiptText(shgName: string, receipt: ReceiptData): string {
  const lines = [
    `*${shgName}*`,
    `*${receipt.title}*`,
    `Receipt No: *${receipt.receiptNo}*`,
    `Date: ${receipt.date}`,
    `Member: ${receipt.memberName} (${receipt.memberCode})`,
    `Mode: ${receipt.paymentMode.toUpperCase()}`,
    `----------------------------`,
    ...receipt.items.map((it) => `${it.label}: ${it.value}`),
    `----------------------------`,
    `*${receipt.totalLabel}: ${formatINR(receipt.totalAmount)}*`,
  ];
  if (receipt.footerNote) {
    lines.push('', receipt.footerNote);
  }
  lines.push('', '_Generated via SHG Sakhi Digital Ledger_');
  return lines.join('\n');
}

export function buildWhatsAppUrl(phone: string, text: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  const encoded = encodeURIComponent(text);
  return normalized
    ? `https://wa.me/${normalized}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}
