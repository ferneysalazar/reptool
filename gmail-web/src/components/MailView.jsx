import { useState } from 'react';
import { Reply, ReplyAll, ArrowLeft, Paperclip } from 'lucide-react';
import clsx from 'clsx';
import { initials, formatFullDate, avatarColor } from '../utils/format';
import AttachmentChip from './AttachmentChip';

function MessageCard({ message, defaultOpen, onReply, onReplyAll }) {
  const [open, setOpen] = useState(defaultOpen);
  const isAgent = message.direction === 'outbound';

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-start gap-3 px-4 py-3 text-left"
      >
        <div className={clsx('flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white', avatarColor(message.originalSenderEmail))}>
          {isAgent ? initials(message.agentName) : initials(message.studentName, message.studentLastName)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-semibold text-slate-800">
              {isAgent ? message.agentName : `${message.studentName} ${message.studentLastName}`}
            </p>
            <span className="shrink-0 text-xs text-slate-400">{formatFullDate(message.date)}</span>
          </div>
          {!open && <p className="truncate text-xs text-slate-400">{message.originalSenderEmail}</p>}
          {open && (
            <p className="truncate text-xs text-slate-400">
              to {isAgent ? message.studentEmail : message.agentEmail}
            </p>
          )}
        </div>
      </button>

      {open && (
        <div className="px-4 pb-4">
          <div
            className="email-body-render text-sm leading-relaxed text-slate-700"
            dangerouslySetInnerHTML={{ __html: message.content }}
          />

          {message.attachments?.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
              {message.attachments.map((a, i) => (
                <AttachmentChip key={`${a.filename}-${i}`} attachment={a} />
              ))}
            </div>
          )}

          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => onReply(message)}
              className="flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <Reply size={13} /> Reply
            </button>
            <button
              type="button"
              onClick={() => onReplyAll(message)}
              className="flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <ReplyAll size={13} /> Reply all
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MailView({ thread, onBack, onCompose }) {
  if (!thread) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-slate-300">
        <Paperclip size={32} className="rotate-45" />
        <p className="text-sm text-slate-400">Select a conversation to read it</p>
      </div>
    );
  }

  const lastIndex = thread.messages.length - 1;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
        <button
          type="button"
          onClick={onBack}
          className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
        >
          <ArrowLeft size={18} />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold text-slate-900">{thread.subject}</h2>
          <p className="truncate text-xs text-slate-400">
            {thread.student.studentName} {thread.student.studentLastName} · {thread.student.studentEmail} · {thread.student.studentId}
          </p>
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
        {thread.messages.map((message, i) => (
          <MessageCard
            key={message.messageId}
            message={message}
            defaultOpen={i === lastIndex}
            onReply={(m) => onCompose('reply', m)}
            onReplyAll={(m) => onCompose('replyAll', m)}
          />
        ))}
      </div>
    </div>
  );
}
