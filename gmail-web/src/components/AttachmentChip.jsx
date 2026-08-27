import { FileText, Image as ImageIcon, File as FileIcon, X } from 'lucide-react';

function iconFor(mimeType = '') {
  if (mimeType.startsWith('image/')) return ImageIcon;
  if (mimeType === 'application/pdf') return FileText;
  return FileIcon;
}

export default function AttachmentChip({ attachment, onRemove }) {
  const Icon = iconFor(attachment.mimeType);
  return (
    <div className="group flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
      <Icon size={16} className="shrink-0 text-slate-500" />
      <div className="min-w-0">
        <p className="truncate font-medium text-slate-700">{attachment.filename}</p>
        {attachment.size && <p className="text-xs text-slate-400">{attachment.size}</p>}
      </div>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="ml-1 shrink-0 rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
          title="Remove attachment"
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}
