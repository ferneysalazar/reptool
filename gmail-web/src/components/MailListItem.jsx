import { Paperclip } from 'lucide-react';
import clsx from 'clsx';
import { initials, formatListDate, snippet, avatarColor } from '../utils/format';

export default function MailListItem({ thread, active, onClick }) {
  const { student, subject, lastMessage, unreadCount } = thread;
  const hasAttachments = thread.messages.some((m) => m.attachments?.length);
  const unread = unreadCount > 0;

  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        'flex w-full items-start gap-3 border-b border-slate-100 px-4 py-3 text-left transition-colors',
        active ? 'bg-blue-50' : 'hover:bg-slate-50',
      )}
    >
      <div className={clsx('flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white', avatarColor(student.studentEmail))}>
        {initials(student.studentName, student.studentLastName)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className={clsx('truncate text-sm', unread ? 'font-semibold text-slate-900' : 'font-medium text-slate-700')}>
            {student.studentName} {student.studentLastName}
          </p>
          <span className="shrink-0 text-xs text-slate-400">{formatListDate(lastMessage.date)}</span>
        </div>
        <p className={clsx('truncate text-sm', unread ? 'font-semibold text-slate-800' : 'text-slate-600')}>{subject}</p>
        <div className="flex items-center gap-1.5">
          <p className="truncate text-xs text-slate-400">{snippet(lastMessage.content)}</p>
          {hasAttachments && <Paperclip size={12} className="shrink-0 text-slate-400" />}
        </div>
      </div>
      {unread && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-600" />}
    </button>
  );
}
