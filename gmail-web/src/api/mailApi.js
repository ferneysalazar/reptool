// Mock API layer. Every function here is shaped like the real students-api
// contract so swapping mocks for real `fetch` calls later only touches this
// file — no component changes needed.
//
// gmail-web only exposes reply / reply-all — no compose-new or forward UI —
// so only the reply endpoint is wired here even though students-api also
// has /gmail/send and /gmail/forward.
//
// Real endpoint (students-api, JWT bearer auth):
//   POST /gmail/reply   { googleId|email, messageId, to, cc, bcc, body, isHtml, replyAll, attachments? }
// List endpoint does not exist yet — mocked here against the agreed shape.

import { getAllThreads } from '../mock/emails';

const MOCK_DELAY = 450;

function delay(ms = MOCK_DELAY) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let threadsCache = getAllThreads();

export async function fetchThreads() {
  await delay();
  return threadsCache.map((t) => ({ ...t }));
}

export async function fetchThread(threadId) {
  await delay(200);
  const thread = threadsCache.find((t) => t.threadId === threadId);
  if (!thread) throw new Error(`Thread ${threadId} not found`);
  return thread;
}

export async function markThreadRead(threadId) {
  const thread = threadsCache.find((t) => t.threadId === threadId);
  if (!thread) return;
  thread.messages.forEach((m) => { m.unread = false; });
  thread.unreadCount = 0;
}

/** attachments: File[] -> [{ filename, mimeType, content(base64) }] */
export async function filesToAttachments(files) {
  const toBase64 = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  return Promise.all(
    files.map(async (file) => ({
      filename: file.name,
      mimeType: file.type || 'application/octet-stream',
      size: `${Math.max(1, Math.round(file.size / 1024))} KB`,
      content: await toBase64(file),
    }))
  );
}

/**
 * @param {{ from: {agentName:string, agentEmail:string}, messageId: string, to: string, cc?: string, bcc?: string, body: string, replyAll?: boolean, attachments?: any[] }} payload
 */
export async function replyEmail(payload) {
  await delay();
  console.log('[mock] POST /gmail/reply', {
    googleId: payload.from?.agentEmail,
    messageId: payload.messageId,
    to: payload.to,
    cc: payload.cc,
    bcc: payload.bcc,
    body: payload.body,
    isHtml: true,
    replyAll: !!payload.replyAll,
    attachments: (payload.attachments || []).map((a) => a.filename),
  });
  return { success: true, data: { messageId: `msg_${Date.now()}` } };
}
