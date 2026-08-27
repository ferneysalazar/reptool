import { Inbox, Send, Star, Archive } from 'lucide-react';
import clsx from 'clsx';

const NAV = [
  { key: 'inbox', label: 'Inbox', icon: Inbox },
  { key: 'sent', label: 'Sent', icon: Send },
  { key: 'starred', label: 'Starred', icon: Star },
  { key: 'archive', label: 'Archive', icon: Archive },
];

export default function Sidebar({ active, onNavigate, unreadTotal }) {
  return (
    <div className="flex w-56 shrink-0 flex-col gap-4 border-r border-slate-200 bg-white px-3 py-4">
      <nav className="flex flex-col gap-0.5">
        {NAV.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => onNavigate(key)}
            className={clsx(
              'flex items-center justify-between rounded-r-full px-4 py-2 text-sm font-medium transition-colors',
              active === key ? 'bg-blue-100 text-blue-700' : 'text-slate-600 hover:bg-slate-100'
            )}
          >
            <span className="flex items-center gap-3">
              <Icon size={16} />
              {label}
            </span>
            {key === 'inbox' && unreadTotal > 0 && (
              <span className="text-xs font-semibold text-slate-500">{unreadTotal}</span>
            )}
          </button>
        ))}
      </nav>
    </div>
  );
}
