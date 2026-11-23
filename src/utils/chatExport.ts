import { Chat, Message } from '../types';

export type ChatExportFormat = 'txt' | 'json';

export interface ChatExportOptions {
  includeSystemMessages: boolean;
  includeMediaLinks: boolean;
  includeReactions: boolean;
  filterSummary?: string;
}

export function sanitizeExportFilename(name: string): string {
  const cleaned = (name || 'group-chat')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'group-chat';
}

export function buildExportFilename(
  chat: Chat,
  format: ChatExportFormat,
  date: Date = new Date()
): string {
  const dateStamp = date.toISOString().slice(0, 10);
  const slug = sanitizeExportFilename(chat.name || 'conversation');
  return `connect-nepal-${slug}-${dateStamp}.${format}`;
}

function formatVoiceDuration(seconds?: number): string {
  if (!seconds || seconds <= 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function filterMessagesForExport(
  messages: Message[],
  options: ChatExportOptions
): Message[] {
  return messages.filter((msg) => {
    if (!options.includeSystemMessages && msg.type === 'system') {
      return false;
    }
    return true;
  });
}

function resolveMemberRole(chat: Chat, uid: string): 'creator' | 'admin' | 'member' {
  if (chat.createdBy === uid) return 'creator';
  if (chat.adminIds?.includes(uid)) return 'admin';
  return 'member';
}

export function buildChatExportText(
  chat: Chat,
  messages: Message[],
  options: ChatExportOptions
): string {
  const exportedAt = new Date();
  const filtered = filterMessagesForExport(messages, options);
  const lines: string[] = [];

  const title = chat.name || (chat.type === 'group' ? 'Group Chat' : 'Direct Conversation');
  lines.push(`CONNECT NEPAL — ${chat.type === 'group' ? 'Group Chat Log' : 'Conversation Log'}`);
  lines.push('='.repeat(56));
  lines.push(`Conversation : ${title}`);
  if (chat.description) {
    lines.push(`Description  : ${chat.description}`);
  }
  lines.push(`Type         : ${chat.type === 'group' ? 'Group Chat' : 'Direct Message'}`);
  lines.push(`Exported At  : ${exportedAt.toLocaleString()}`);
  lines.push(`Messages     : ${filtered.length}`);
  if (options.filterSummary) {
    lines.push(`Filter       : ${options.filterSummary}`);
  }

  if (chat.participants && chat.participants.length > 0) {
    lines.push('');
    lines.push(`Members (${chat.participants.length}):`);
    chat.participants.forEach((member) => {
      const role = chat.type === 'group' ? ` [${resolveMemberRole(chat, member.uid)}]` : '';
      const verified = member.isVerified ? ' (Verified)' : '';
      lines.push(
        `  - ${member.fullName || member.username} (@${member.username})${role}${verified}`
      );
    });
  }

  lines.push('='.repeat(56));

  if (filtered.length === 0) {
    lines.push('');
    lines.push('No messages to export.');
    return lines.join('\n');
  }

  let currentDateHeader = '';

  filtered.forEach((msg) => {
    const msgDate = new Date(msg.createdAt);
    const dateLabel = Number.isNaN(msgDate.getTime())
      ? 'Unknown Date'
      : msgDate.toLocaleDateString(undefined, {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        });

    if (dateLabel !== currentDateHeader) {
      currentDateHeader = dateLabel;
      lines.push('');
      lines.push(`--- ${dateLabel} ---`);
    }

    const timeLabel = Number.isNaN(msgDate.getTime())
      ? ''
      : msgDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    if (msg.type === 'system') {
      lines.push(`[${timeLabel}] * ${msg.content}`);
      return;
    }

    const editedSuffix = msg.isEdited ? ' (edited)' : '';
    const pinnedPrefix = msg.isPinned ? '[Pinned] ' : '';

    if (msg.isDeleted) {
      lines.push(`[${timeLabel}] ${msg.senderName}: [Message deleted]`);
      return;
    }

    let body = msg.content || '';
    if (msg.type === 'image') {
      body = `[Image]${msg.fileName ? ` ${msg.fileName}` : ''}`;
      if (options.includeMediaLinks && msg.mediaUrl) {
        body += ` (${msg.mediaUrl})`;
      }
    } else if (msg.type === 'video') {
      body = `[Video]${msg.fileName ? ` ${msg.fileName}` : ''}`;
      if (options.includeMediaLinks && msg.mediaUrl) {
        body += ` (${msg.mediaUrl})`;
      }
    } else if (msg.type === 'audio') {
      body = `[Voice message · ${formatVoiceDuration(msg.duration)}]`;
      if (options.includeMediaLinks && msg.mediaUrl) {
        body += ` (${msg.mediaUrl})`;
      }
    } else if (msg.type === 'file') {
      const sizeKb = msg.fileSize ? ` · ${Math.round(msg.fileSize / 1024)} KB` : '';
      body = `[File: ${msg.fileName || 'Document'}${sizeKb}]`;
      if (options.includeMediaLinks && msg.mediaUrl) {
        body += ` (${msg.mediaUrl})`;
      }
    }

    lines.push(`[${timeLabel}] ${pinnedPrefix}${msg.senderName}${editedSuffix}: ${body}`);

    if (msg.replyTo) {
      lines.push(`    > Replying to ${msg.replyTo.senderName}: ${msg.replyTo.content}`);
    }

    if (options.includeReactions && msg.reactions) {
      const reactionEntries = Object.entries(msg.reactions).filter(
        ([, uids]) => Array.isArray(uids) && uids.length > 0
      );
      if (reactionEntries.length > 0) {
        const formatted = reactionEntries
          .map(([emoji, uids]) => `${emoji} ${uids.length}`)
          .join(', ');
        lines.push(`    Reactions: ${formatted}`);
      }
    }
  });

  lines.push('');
  return lines.join('\n');
}

export function buildChatExportJson(
  chat: Chat,
  messages: Message[],
  options: ChatExportOptions
): string {
  const filtered = filterMessagesForExport(messages, options);

  const payload = {
    app: 'CONNECT NEPAL',
    exportedAt: new Date().toISOString(),
    chat: {
      id: chat.id,
      type: chat.type,
      name: chat.name || null,
      description: chat.description || null,
      createdAt: chat.createdAt,
      memberCount: chat.participantIds?.length || 0,
      members: (chat.participants || []).map((member) => ({
        uid: member.uid,
        fullName: member.fullName || member.username,
        username: member.username,
        role: chat.type === 'group' ? resolveMemberRole(chat, member.uid) : 'participant',
        isVerified: Boolean(member.isVerified),
      })),
    },
    exportOptions: {
      includeSystemMessages: options.includeSystemMessages,
      includeMediaLinks: options.includeMediaLinks,
      includeReactions: options.includeReactions,
      ...(options.filterSummary ? { filter: options.filterSummary } : {}),
    },
    messageCount: filtered.length,
    messages: filtered.map((msg) => {
      const base: Record<string, unknown> = {
        id: msg.id,
        timestamp: msg.createdAt,
        senderId: msg.senderId,
        senderName: msg.senderName,
        type: msg.type,
        content: msg.isDeleted ? null : msg.content,
        isDeleted: Boolean(msg.isDeleted),
        isEdited: Boolean(msg.isEdited),
        isPinned: Boolean(msg.isPinned),
      };

      if (msg.fileName) base.fileName = msg.fileName;
      if (msg.fileSize) base.fileSize = msg.fileSize;
      if (msg.duration) base.durationSeconds = msg.duration;
      if (options.includeMediaLinks && msg.mediaUrl) {
        base.mediaUrl = msg.mediaUrl;
      }
      if (msg.replyTo) {
        base.replyTo = {
          id: msg.replyTo.id,
          senderName: msg.replyTo.senderName,
          content: msg.replyTo.content,
          type: msg.replyTo.type,
        };
      }
      if (options.includeReactions && msg.reactions && Object.keys(msg.reactions).length > 0) {
        base.reactions = msg.reactions;
      }
      if (msg.readBy && msg.readBy.length > 0) {
        base.readByCount = msg.readBy.filter((id) => id !== msg.senderId).length;
      }

      return base;
    }),
  };

  return JSON.stringify(payload, null, 2);
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
