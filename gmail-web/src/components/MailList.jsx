import { Loader2, Inbox } from 'lucide-react';
import MailListItem from './MailListItem';

export default function MailList({ threads, loading, selectedThreadId, onSelect }) {
  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center text-slate-400">
        <Loader2 className="animate-spin" size={22} />
      </div>
    );
  }

  if (!threads.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-slate-300">
        <Inbox size={32} />
        <p className="text-sm text-slate-400">No messages</p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto">
      {threads.map((thread) => (
        <MailListItem
          key={thread.threadId}
          thread={thread}
          active={thread.threadId === selectedThreadId}
          onClick={() => onSelect(thread.threadId)}
        />
      ))}
    </div>
  );
}
