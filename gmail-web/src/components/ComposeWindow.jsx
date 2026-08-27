import { useMemo, useRef, useState } from 'react';
import { X, Minus, Paperclip, ChevronDown, Send, Loader2 } from 'lucide-react';
import clsx from 'clsx';
import RichTextEditor from './RichTextEditor';
import AttachmentChip from './AttachmentChip';
import { AGENTS } from '../mock/emails';
import { filesToAttachments, replyEmail } from '../api/mailApi';

const MODE_LABEL = {
  reply: 'Reply',
  replyAll: 'Reply all',
};

export default function ComposeWindow({ mode, originalMessage, defaultAgentEmail, onClose, onSent }) {
  const [minimized, setMinimized] = useState(false);
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [sendAs, setSendAs] = useState(defaultAgentEmail || AGENTS[0].agentEmail);
  const [to, setTo] = useState(originalMessage?.originalSenderEmail || '');
  const [cc, setCc] = useState('');
  const [bcc, setBcc] = useState('');
  const [subject, setSubject] = useState(originalMessage?.subject || '');
  const [body, setBody] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const fileInputRef = useRef(null);

  const agent = useMemo(() => AGENTS.find((a) => a.agentEmail === sendAs) || AGENTS[0], [sendAs]);

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const converted = await filesToAttachments(files);
    setAttachments((prev) => [...prev, ...converted]);
  };

  const removeAttachment = (index) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSend = async () => {
    if (!to.trim() || sending) return;
    setSending(true);
    try {
      await replyEmail({
        from: agent,
        messageId: originalMessage.messageId,
        to,
        cc,
        bcc,
        body,
        replyAll: mode === 'replyAll',
        attachments,
      });
      setSent(true);
      setTimeout(() => onSent?.(), 700);
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className={clsx(
        'flex w-[420px] flex-col overflow-hidden rounded-t-xl border border-slate-300 bg-white shadow-2xl',
        minimized ? 'h-11' : 'h-[560px]'
      )}
    >
      <div
        className="flex h-11 shrink-0 cursor-pointer items-center justify-between bg-slate-800 px-4 text-white"
        onClick={() => setMinimized((m) => !m)}
      >
        <span className="truncate text-sm font-medium">
          {MODE_LABEL[mode]}{subject ? ` — ${subject}` : ''}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setMinimized((m) => !m); }}
            className="rounded p-1 hover:bg-white/10"
          >
            <Minus size={16} />
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onClose(); }}
            className="rounded p-1 hover:bg-white/10"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="flex flex-1 flex-col overflow-hidden">
          {sent ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 text-emerald-600">
              <Send size={28} />
              <p className="text-sm font-medium">Message sent</p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2 text-sm">
                <span className="text-slate-400">From</span>
                <div className="relative">
                  <select
                    value={sendAs}
                    onChange={(e) => setSendAs(e.target.value)}
                    className="appearance-none rounded-md bg-slate-50 py-1 pl-2 pr-7 text-slate-700 outline-none hover:bg-slate-100"
                  >
                    {AGENTS.map((a) => (
                      <option key={a.agentEmail} value={a.agentEmail}>
                        {a.agentName} &lt;{a.agentEmail}&gt;
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={13} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400" />
                </div>
              </div>

              <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2 text-sm">
                <span className="w-8 shrink-0 text-slate-400">To</span>
                <input
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  className="flex-1 outline-none placeholder:text-slate-300"
                  placeholder="recipient@studentmail.com"
                />
                {!showCcBcc && (
                  <button
                    type="button"
                    onClick={() => setShowCcBcc(true)}
                    className="shrink-0 text-xs font-medium text-slate-400 hover:text-slate-600"
                  >
                    Cc/Bcc
                  </button>
                )}
              </div>

              {showCcBcc && (
                <>
                  <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2 text-sm">
                    <span className="w-8 shrink-0 text-slate-400">Cc</span>
                    <input value={cc} onChange={(e) => setCc(e.target.value)} className="flex-1 outline-none" />
                  </div>
                  <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2 text-sm">
                    <span className="w-8 shrink-0 text-slate-400">Bcc</span>
                    <input value={bcc} onChange={(e) => setBcc(e.target.value)} className="flex-1 outline-none" />
                  </div>
                </>
              )}

              <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2 text-sm">
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Subject"
                  className="flex-1 outline-none placeholder:text-slate-300"
                />
              </div>

              <div className="flex flex-1 flex-col gap-2 overflow-hidden px-4 py-3">
                <RichTextEditor content={body} onChange={setBody} />

                {attachments.length > 0 && (
                  <div className="flex max-h-24 flex-wrap gap-2 overflow-y-auto pt-1">
                    {attachments.map((a, i) => (
                      <AttachmentChip key={`${a.filename}-${i}`} attachment={a} onRemove={() => removeAttachment(i)} />
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSend}
                    disabled={!to.trim() || sending}
                    className="flex items-center gap-2 rounded-full bg-blue-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                  >
                    {sending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                    Send
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-full p-2 text-slate-500 hover:bg-slate-100"
                    title="Attach files"
                  >
                    <Paperclip size={18} />
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(e) => { handleFiles(e.target.files); e.target.value = ''; }}
                  />
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  title="Discard"
                >
                  <X size={16} />
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
