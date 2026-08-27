import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import clsx from 'clsx';
import Sidebar from './components/Sidebar';
import MailList from './components/MailList';
import MailView from './components/MailView';
import ComposeWindow from './components/ComposeWindow';
import { fetchThreads, markThreadRead } from './api/mailApi';
import { AGENTS } from './mock/emails';
import ctLogo from './assets/ct_logo.jpg';

export default function App() {
  const [threads, setThreads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedThreadId, setSelectedThreadId] = useState(null);
  const [activeFolder, setActiveFolder] = useState('inbox');
  const [search, setSearch] = useState('');
  const [composeWindows, setComposeWindows] = useState([]);

  useEffect(() => {
    fetchThreads().then((data) => {
      setThreads(data);
      setLoading(false);
    });
  }, []);

  const selectedThread = threads.find((t) => t.threadId === selectedThreadId) || null;

  const handleSelectThread = async (threadId) => {
    setSelectedThreadId(threadId);
    await markThreadRead(threadId);
    setThreads((prev) =>
      prev.map((t) => (t.threadId === threadId ? { ...t, unreadCount: 0, messages: t.messages.map((m) => ({ ...m, unread: false })) } : t))
    );
  };

  const openCompose = (mode, originalMessage) => {
    const id = `${mode}-${originalMessage?.messageId}-${Date.now()}`;
    setComposeWindows((prev) => [
      ...prev.filter((w) => w.id !== id),
      { id, mode, originalMessage, defaultAgentEmail: originalMessage?.agentEmail || AGENTS[0].agentEmail },
    ]);
  };

  const closeCompose = (id) => setComposeWindows((prev) => prev.filter((w) => w.id !== id));

  const filteredThreads = threads.filter((t) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      t.subject.toLowerCase().includes(q) ||
      t.student.studentName.toLowerCase().includes(q) ||
      t.student.studentLastName.toLowerCase().includes(q) ||
      t.student.studentEmail.toLowerCase().includes(q)
    );
  });

  const unreadTotal = threads.reduce((sum, t) => sum + t.unreadCount, 0);

  return (
    <div className="flex h-screen flex-col bg-slate-50">
      <header className="flex h-16 shrink-0 items-center gap-4 border-b border-slate-200 bg-white px-5">
        <div className="flex items-center gap-2 text-slate-800">
          <img src={ctLogo} alt="Logo" className="h-7 w-7 rounded object-contain" />
          <span className="text-lg font-semibold">Contractors Test Mail</span>
        </div>
        <div className="relative ml-4 max-w-md flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search mail by student, subject…"
            className="w-full rounded-full bg-slate-100 py-2 pl-9 pr-4 text-sm text-slate-700 outline-none focus:bg-white focus:ring-2 focus:ring-blue-200"
          />
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <div className={clsx('lg:flex', selectedThreadId ? 'hidden' : 'flex')}>
          <Sidebar active={activeFolder} onNavigate={setActiveFolder} unreadTotal={unreadTotal} />
        </div>

        <div className={clsx('w-full flex-col border-r border-slate-200 bg-white lg:flex lg:w-96', selectedThreadId ? 'hidden' : 'flex')}>
          <MailList
            threads={filteredThreads}
            loading={loading}
            selectedThreadId={selectedThreadId}
            onSelect={handleSelectThread}
          />
        </div>

        <div className={clsx('flex-1', selectedThreadId ? 'flex' : 'hidden lg:flex')}>
          <MailView
            thread={selectedThread}
            onBack={() => setSelectedThreadId(null)}
            onCompose={(mode, message) => openCompose(mode, message)}
          />
        </div>
      </div>

      <div className="pointer-events-none fixed bottom-0 right-6 flex items-end gap-4">
        {composeWindows.map((w) => (
          <div key={w.id} className="pointer-events-auto">
            <ComposeWindow
              mode={w.mode}
              originalMessage={w.originalMessage}
              defaultAgentEmail={w.defaultAgentEmail}
              onClose={() => closeCompose(w.id)}
              onSent={() => closeCompose(w.id)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
