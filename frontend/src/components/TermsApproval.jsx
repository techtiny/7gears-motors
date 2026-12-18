import { useEffect, useState } from 'react';
import { termsApi } from '../api';
import { Send, FileText, PenLine } from 'lucide-react';
import toast from 'react-hot-toast';

const fmtDT = (d) => d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) : '';

const STATUS = {
  NONE:       { bg: '#fef2f2', border: '#fca5a5', color: '#991b1b', icon: '⛔', text: 'Not sent to the customer yet — work cannot begin' },
  PENDING:    { bg: '#fffbeb', border: '#fcd34d', color: '#92400e', icon: '⏳', text: 'Awaiting customer acceptance — work cannot begin yet' },
  ACCEPTED:   { bg: '#dcfce7', border: '#86efac', color: '#166534', icon: '✅', text: 'Accepted by customer — work may begin' },
  DECLINED:   { bg: '#fee2e2', border: '#fca5a5', color: '#991b1b', icon: '❌', text: 'Customer did NOT accept — do not begin work' },
  SUPERSEDED: { bg: '#f3f4f6', border: '#d1d5db', color: '#374151', icon: 'ℹ️', text: 'Replaced by a newer request' },
};

/**
 * Terms & Conditions acceptance — required before the job can move to In Progress.
 * Shown as the attachment of the job's "Received – Awaiting Approval" message.
 */
export default function TermsApproval({ jobId, jobStatus, onChanged, refreshKey }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState('');

  const load = () => termsApi.get(jobId).then(r => setData(r.data)).catch(() => {});
  useEffect(() => { load(); }, [jobId, refreshKey]);

  // While waiting on the customer, refresh every 15s so their WhatsApp answer shows up
  const latest = data?.latest;
  const accepted = !!data?.accepted;
  useEffect(() => {
    if (accepted || latest?.status !== 'PENDING') return;
    const t = setInterval(() => { load(); onChanged?.(); }, 15000);
    return () => clearInterval(t);
  }, [accepted, latest?.status, jobId]);

  if (!data) return null;

  const st = accepted ? 'ACCEPTED' : (latest?.status || 'NONE');
  const s = STATUS[st] || STATUS.NONE;
  const acceptedRow = (data.history || []).find(h => h.status === 'ACCEPTED');

  const run = async (key, fn, ok) => {
    setBusy(key);
    try { await fn(); toast.success(ok); load(); onChanged?.(); }
    catch (e) { toast.error(e?.response?.data?.message || 'Something went wrong'); }
    finally { setBusy(''); }
  };
  const send = () => run('send', () => termsApi.send(jobId), '📜 Terms & Conditions + Accept poll sent to customer on WhatsApp');
  const resend = () => run('resend', () => termsApi.resend(jobId), '🔁 Terms & Conditions re-sent to customer');
  const inPerson = () => {
    const note = window.prompt('Customer signed the printed Terms & Conditions at the counter?\n\nOptional note (e.g. who witnessed it):', '');
    if (note === null) return;
    run('person', () => termsApi.acceptInPerson(jobId, note), '✍️ Recorded: terms signed in person');
  };
  const viewPdf = async () => {
    try {
      const r = await termsApi.pdf(jobId);
      window.open(URL.createObjectURL(new Blob([r.data], { type: 'application/pdf' })), '_blank');
    } catch { toast.error('Could not open the PDF'); }
  };
  const btn = { padding: '3px 9px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 };

  return (
    <div style={{ marginTop: 8, padding: '8px 10px', borderRadius: 8, background: s.bg, border: `1px solid ${s.border}`, textAlign: 'left', minWidth: 260 }}>
      {/* PDF attachment, like a WhatsApp document */}
      <button type="button" onClick={viewPdf}
        style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', background: '#fff', border: '1px solid #e5e7eb', borderRadius: 6, padding: '6px 8px', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left', marginBottom: 6 }}
        title="Open the Terms & Conditions PDF">
        <span style={{ background: '#dc2626', color: '#fff', fontSize: 9, fontWeight: 800, borderRadius: 3, padding: '3px 4px' }}>PDF</span>
        <span style={{ fontSize: 12, fontWeight: 600, color: '#111827' }}>Terms &amp; Conditions</span>
        <FileText size={13} color="#6b7280" style={{ marginLeft: 'auto' }} />
      </button>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 12.5, color: s.color }}>{s.icon} {s.text}</div>
          <div style={{ fontSize: 11, color: s.color, opacity: 0.9, marginTop: 2 }}>
            {accepted && acceptedRow && <>Accepted {acceptedRow.acceptedVia ? `(${acceptedRow.acceptedVia}) ` : ''}on {fmtDT(acceptedRow.respondedAt)}{acceptedRow.note ? ` · ${acceptedRow.note}` : ''}</>}
            {!accepted && latest && <>Sent {fmtDT(latest.sentAt)}{latest.sentBy ? ` by ${latest.sentBy}` : ''}{latest.resendCount ? ` · ${latest.resendCount} reminder${latest.resendCount > 1 ? 's' : ''}` : ''}{latest.respondedAt ? ` · answered ${fmtDT(latest.respondedAt)}` : ''}</>}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {!accepted && (st === 'NONE' || st === 'DECLINED' || st === 'SUPERSEDED') && (
            <button type="button" className="btn" disabled={!!busy} style={{ ...btn, background: '#25D366', color: '#fff', border: 'none' }} onClick={send}>
              <Send size={11} /> {busy === 'send' ? 'Sending…' : st === 'DECLINED' ? 'Send again' : 'Send T&C'}
            </button>
          )}
          {!accepted && st === 'PENDING' && (
            <button type="button" className="btn" disabled={!!busy} style={{ ...btn, background: '#25D366', color: '#fff', border: 'none' }} onClick={resend}>
              <Send size={11} /> {busy === 'resend' ? 'Sending…' : 'Resend'}
            </button>
          )}
          {!accepted && (
            <button type="button" className="btn btn-outline" disabled={!!busy} style={btn} onClick={inPerson}
              title="Use when the customer signs the printed terms at the counter">
              <PenLine size={11} /> {busy === 'person' ? 'Saving…' : 'Signed in person'}
            </button>
          )}
        </div>
      </div>

    </div>
  );
}
