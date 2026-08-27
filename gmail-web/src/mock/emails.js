// Mock inbox data. Field names mirror what the real backend is expected to
// return once a proper "list emails" endpoint exists (see students-api
// ThreadEmails / Contact Logs). Swap `fetchThreads` in src/api/mailApi.js
// for a real HTTP call without touching any component.

export const AGENTS = [
  { agentName: 'Laura Gómez', agentEmail: 'laura.gomez@opes.edu' },
  { agentName: 'Daniel Restrepo', agentEmail: 'daniel.restrepo@opes.edu' },
];

const ATTACHMENT_PDF = (filename, size = '182 KB') => ({
  filename,
  mimeType: 'application/pdf',
  size,
  content: null, // base64 would live here for a real upload; mock has none
});

const ATTACHMENT_IMG = (filename, size = '640 KB') => ({
  filename,
  mimeType: 'image/png',
  size,
  content: null,
});

let seq = 1000;
const nextId = (prefix) => `${prefix}_${seq++}`;

function buildThread({
  threadId,
  student,
  agent,
  subject,
  messages,
}) {
  return messages.map((m, i) => ({
    messageId: nextId('msg'),
    historyId: nextId('hist'),
    threadId,
    studentId: student.studentId,
    studentName: student.studentName,
    studentLastName: student.studentLastName,
    studentEmail: student.studentEmail,
    agentName: agent.agentName,
    agentEmail: agent.agentEmail,
    subject: i === 0 ? subject : `Re: ${subject}`,
    content: m.content,
    attachments: m.attachments || [],
    originalSenderEmail: m.direction === 'inbound' ? student.studentEmail : agent.agentEmail,
    direction: m.direction, // 'inbound' = from student, 'outbound' = from agent
    date: m.date,
    unread: m.unread || false,
  }));
}

const students = [
  { studentId: 'STU-10231', studentName: 'Mariana', studentLastName: 'Torres', studentEmail: 'mariana.torres@studentmail.com' },
  { studentId: 'STU-10298', studentName: 'Julián', studentLastName: 'Vargas', studentEmail: 'julian.vargas@studentmail.com' },
  { studentId: 'STU-10344', studentName: 'Camila', studentLastName: 'Restrepo', studentEmail: 'camila.restrepo@studentmail.com' },
  { studentId: 'STU-10399', studentName: 'Andrés', studentLastName: 'Molina', studentEmail: 'andres.molina@studentmail.com' },
  { studentId: 'STU-10412', studentName: 'Valentina', studentLastName: 'Ríos', studentEmail: 'valentina.rios@studentmail.com' },
];

export const mockThreads = [
  buildThread({
    threadId: 'thr_5001',
    student: students[0],
    agent: AGENTS[0],
    subject: 'Question about my visa document checklist',
    messages: [
      {
        direction: 'inbound',
        date: '2026-08-24T14:12:00Z',
        unread: true,
        content: `<p>Hi,</p><p>I'm putting together my documents for the visa application and I'm not sure if I need to include my <strong>bank statement</strong> from the last 3 months or the last 6 months. Could you confirm?</p><p>Thanks,<br/>Mariana</p>`,
        attachments: [ATTACHMENT_PDF('passport_scan.pdf')],
      },
    ],
  }),
  buildThread({
    threadId: 'thr_5002',
    student: students[1],
    agent: AGENTS[1],
    subject: 'Enrollment confirmation not received',
    messages: [
      {
        direction: 'inbound',
        date: '2026-08-22T09:03:00Z',
        content: `<p>Hello team,</p><p>I completed my payment last week but I haven't received the enrollment confirmation email yet. Can you check on this?</p>`,
      },
      {
        direction: 'outbound',
        date: '2026-08-22T11:45:00Z',
        content: `<p>Hi Julián,</p><p>Thanks for reaching out — I checked and your payment was received correctly. I'm resending the confirmation now, please let me know if it doesn't arrive within the hour.</p><p>Best,<br/>Daniel</p>`,
        attachments: [ATTACHMENT_PDF('enrollment_confirmation.pdf', '96 KB')],
      },
      {
        direction: 'inbound',
        date: '2026-08-22T12:10:00Z',
        unread: true,
        content: `<p>Got it, thank you so much!</p>`,
      },
    ],
  }),
  buildThread({
    threadId: 'thr_5003',
    student: students[2],
    agent: AGENTS[0],
    subject: 'Requesting an extension for document upload',
    messages: [
      {
        direction: 'inbound',
        date: '2026-08-20T16:30:00Z',
        content: `<h2>Extension request</h2><p>I'd like to request a short extension to upload my remaining documents due to a family emergency. Would <strong>5 extra business days</strong> be possible?</p><ul><li>Proof of address</li><li>Academic transcript</li></ul>`,
      },
      {
        direction: 'outbound',
        date: '2026-08-21T08:15:00Z',
        unread: false,
        content: `<p>Hi Camila,</p><p>I'm very sorry to hear that. Of course — I've extended your deadline by 5 business days. Please reach out if you need more time.</p><p>Take care,<br/>Laura</p>`,
      },
    ],
  }),
  buildThread({
    threadId: 'thr_5004',
    student: students[3],
    agent: AGENTS[1],
    subject: 'Scholarship eligibility question',
    messages: [
      {
        direction: 'inbound',
        date: '2026-08-25T19:47:00Z',
        unread: true,
        content: `<p>Good evening,</p><p>Am I still eligible for the merit scholarship if I transfer programs next semester? I couldn't find a clear answer in the handbook.</p>`,
        attachments: [ATTACHMENT_IMG('screenshot_handbook.png'), ATTACHMENT_PDF('transcript.pdf')],
      },
    ],
  }),
  buildThread({
    threadId: 'thr_5005',
    student: students[4],
    agent: AGENTS[0],
    subject: 'Thank you!',
    messages: [
      {
        direction: 'inbound',
        date: '2026-08-18T10:00:00Z',
        content: `<p>Just wanted to say thanks for all the help getting my application sorted this week. Really appreciate the quick responses!</p>`,
      },
      {
        direction: 'outbound',
        date: '2026-08-18T10:22:00Z',
        content: `<p>That means a lot, Valentina — happy to help any time. Good luck! 🎓</p>`,
      },
    ],
  }),
];

export function getAllThreads() {
  return mockThreads.map((messages) => ({
    threadId: messages[0].threadId,
    subject: messages[0].subject,
    student: {
      studentId: messages[0].studentId,
      studentName: messages[0].studentName,
      studentLastName: messages[0].studentLastName,
      studentEmail: messages[0].studentEmail,
    },
    agent: {
      agentName: messages[0].agentName,
      agentEmail: messages[0].agentEmail,
    },
    messages,
    lastMessage: messages[messages.length - 1],
    unreadCount: messages.filter((m) => m.unread).length,
  }));
}
