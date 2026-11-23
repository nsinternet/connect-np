import React, { useMemo, useState } from 'react';
import {
  X,
  Download,
  FileText,
  FileJson,
  Copy,
  Check,
} from 'lucide-react';
import { Chat, Message } from '../../types';
import {
  ChatExportFormat,
  buildChatExportText,
  buildChatExportJson,
  buildExportFilename,
  triggerFileDownload,
} from '../../utils/chatExport';

interface ExportChatModalProps {
  chat: Chat;
  allMessages: Message[];
  filteredMessages?: Message[];
  filterSummary?: string;
  onClose: () => void;
}

export const ExportChatModal: React.FC<ExportChatModalProps> = ({
  chat,
  allMessages,
  filteredMessages,
  filterSummary,
  onClose,
}) => {
  const hasFilteredScope = Boolean(filterSummary && filteredMessages);
  const [format, setFormat] = useState<ChatExportFormat>('txt');
  const [scope, setScope] = useState<'all' | 'filtered'>(
    hasFilteredScope ? 'filtered' : 'all'
  );
  const [includeSystemMessages, setIncludeSystemMessages] = useState(true);
  const [includeMediaLinks, setIncludeMediaLinks] = useState(true);
  const [includeReactions, setIncludeReactions] = useState(true);
  const [copied, setCopied] = useState(false);
  const [downloadedFile, setDownloadedFile] = useState<string | null>(null);

  const targetMessages =
    scope === 'filtered' && filteredMessages ? filteredMessages : allMessages;
  const activeFilterSummary = scope === 'filtered' ? filterSummary : undefined;

  const exportContent = useMemo(() => {
    const options = {
      includeSystemMessages,
      includeMediaLinks,
      includeReactions,
      filterSummary: activeFilterSummary,
    };
    return format === 'json'
      ? buildChatExportJson(chat, targetMessages, options)
      : buildChatExportText(chat, targetMessages, options);
  }, [
    chat,
    targetMessages,
    format,
    includeSystemMessages,
    includeMediaLinks,
    includeReactions,
    activeFilterSummary,
  ]);

  const previewText = useMemo(() => {
    const lines = exportContent.split('\n');
    const previewLines = lines.slice(0, 18);
    if (lines.length > 18) {
      previewLines.push(`... (${lines.length - 18} more lines)`);
    }
    return previewLines.join('\n');
  }, [exportContent]);

  const estimatedSizeKb = Math.max(
    1,
    Math.ceil(new Blob([exportContent]).size / 1024)
  );
  const exportMessageCount = includeSystemMessages
    ? targetMessages.length
    : targetMessages.filter((m) => m.type !== 'system').length;

  const handleDownload = () => {
    const filename = buildExportFilename(chat, format);
    const mimeType =
      format === 'json'
        ? 'application/json;charset=utf-8'
        : 'text/plain;charset=utf-8';
    triggerFileDownload(exportContent, filename, mimeType);
    setDownloadedFile(filename);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback if clipboard API is unavailable
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-950/75 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-lg bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-200 dark:border-gray-800 overflow-hidden my-6 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Download className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-gray-900 dark:text-white truncate">
                Export Chat Log
              </h2>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                {chat.name || 'Conversation'}
                {chat.type === 'group' && ` · ${chat.participantIds.length} members`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer shrink-0"
            aria-label="Close export modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* Format Selector */}
          <div>
            <p className="text-xs font-bold text-gray-700 dark:text-gray-300 mb-2">
              Export Format
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setFormat('txt');
                  setDownloadedFile(null);
                }}
                className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  format === 'txt'
                    ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40'
                    : 'border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700'
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <FileText
                    className={`w-4 h-4 ${
                      format === 'txt'
                        ? 'text-indigo-600 dark:text-indigo-400'
                        : 'text-gray-400'
                    }`}
                  />
                  <span className="text-xs font-bold text-gray-900 dark:text-white">
                    Readable Text (.txt)
                  </span>
                </div>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-snug">
                  Clean transcript grouped by date with timestamps and member list.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFormat('json');
                  setDownloadedFile(null);
                }}
                className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  format === 'json'
                    ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40'
                    : 'border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700'
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <FileJson
                    className={`w-4 h-4 ${
                      format === 'json'
                        ? 'text-indigo-600 dark:text-indigo-400'
                        : 'text-gray-400'
                    }`}
                  />
                  <span className="text-xs font-bold text-gray-900 dark:text-white">
                    Structured JSON (.json)
                  </span>
                </div>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-snug">
                  Complete metadata, IDs, replies, and reactions for archival or tools.
                </p>
              </button>
            </div>
          </div>

          {/* Scope Selector (shown when a search filter is active) */}
          {hasFilteredScope && (
            <div>
              <p className="text-xs font-bold text-gray-700 dark:text-gray-300 mb-2">
                Messages to Include
              </p>
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-gray-100 dark:bg-gray-800 w-full">
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className={`flex-1 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors tabular-nums cursor-pointer ${
                    scope === 'all'
                      ? 'bg-white dark:bg-gray-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                      : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                  }`}
                >
                  All messages ({allMessages.length})
                </button>
                <button
                  type="button"
                  onClick={() => setScope('filtered')}
                  className={`flex-1 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors tabular-nums cursor-pointer ${
                    scope === 'filtered'
                      ? 'bg-white dark:bg-gray-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                      : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                  }`}
                >
                  Search results ({filteredMessages?.length || 0})
                </button>
              </div>
              {scope === 'filtered' && filterSummary && (
                <p className="text-[11px] text-indigo-600 dark:text-indigo-400 mt-1.5">
                  Active filter: {filterSummary}
                </p>
              )}
            </div>
          )}

          {/* Export Options */}
          <div className="space-y-2">
            <p className="text-xs font-bold text-gray-700 dark:text-gray-300">
              Include in Export
            </p>
            <div className="space-y-2">
              <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200/80 dark:border-gray-800 cursor-pointer">
                <span className="text-xs font-medium text-gray-800 dark:text-gray-200">
                  Group activity notices (joins, leaves, renames)
                </span>
                <input
                  type="checkbox"
                  checked={includeSystemMessages}
                  onChange={(e) => setIncludeSystemMessages(e.target.checked)}
                  className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200/80 dark:border-gray-800 cursor-pointer">
                <span className="text-xs font-medium text-gray-800 dark:text-gray-200">
                  Attachment & media URLs
                </span>
                <input
                  type="checkbox"
                  checked={includeMediaLinks}
                  onChange={(e) => setIncludeMediaLinks(e.target.checked)}
                  className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200/80 dark:border-gray-800 cursor-pointer">
                <span className="text-xs font-medium text-gray-800 dark:text-gray-200">
                  Emoji reactions
                </span>
                <input
                  type="checkbox"
                  checked={includeReactions}
                  onChange={(e) => setIncludeReactions(e.target.checked)}
                  className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* Live Preview */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-gray-700 dark:text-gray-300">
                Preview
              </span>
              <span className="text-[11px] text-gray-500 dark:text-gray-400 tabular-nums">
                {exportMessageCount} {exportMessageCount === 1 ? 'message' : 'messages'} · ~{estimatedSizeKb} KB
              </span>
            </div>
            <pre className="p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 text-[11px] font-mono text-gray-700 dark:text-gray-300 overflow-x-auto max-h-40 whitespace-pre-wrap break-words leading-relaxed">
              {previewText}
            </pre>
          </div>

          {downloadedFile && (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span className="truncate">Downloaded {downloadedFile}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between gap-3 shrink-0 bg-gray-50/60 dark:bg-gray-900">
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-500" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy Text</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="flex-1 sm:flex-none min-h-[42px] px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-md shadow-indigo-500/20 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Download .{format.toUpperCase()}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
