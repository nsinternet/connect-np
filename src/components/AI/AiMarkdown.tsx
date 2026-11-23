import React, { useMemo, useState } from 'react';
import {
  Brain,
  ChevronDown,
  ChevronRight,
  Copy,
  Check,
  BookOpen,
  Code2,
  Languages,
  Compass,
  Zap,
  Gauge,
  Loader2,
} from 'lucide-react';
import { AiChatMode, AiSpeedMode } from '../../types';
import { AiImageAttachmentPayload } from '../../services/aiChatService';

export interface ModeConfig {
  id: AiChatMode;
  label: string;
  shortDesc: string;
  icon: React.FC<{ className?: string }>;
  prompts: Array<{ title: string; text: string }>;
}

export const MODE_CONFIGS: ModeConfig[] = [
  {
    id: 'general',
    label: 'General',
    shortDesc: 'Everyday bilingual helper for Nepal & global questions',
    icon: Compass,
    prompts: [
      {
        title: 'Pokhara 3-Day Plan',
        text: 'Plan a budget-friendly 3-day Pokhara & Sarangkot itinerary from Kathmandu with transport and food estimates in NPR.',
      },
      {
        title: 'नेपाली र अंग्रेजी मद्दत',
        text: 'मलाई घरमा सजिलै बनाउन सकिने स्वादिष्ट म:म (Mo:Mo) को अचार र चटनी बनाउने विधि नेपालीमा लेखिदेऊ।',
      },
      {
        title: 'NEPSE Basics',
        text: 'Explain how a beginner in Nepal can open a Demat & MeroShare account and safely evaluate NEPSE stocks.',
      },
      {
        title: 'Draft a Message',
        text: 'Write a polite, professional email requesting 3 days of Dashain leave from my office manager.',
      },
    ],
  },
  {
    id: 'nepali',
    label: 'नेपाली सहायक',
    shortDesc: 'नेपाली लेखन, निवेदन, अनुवाद र व्याकरण सहयोगी',
    icon: Languages,
    prompts: [
      {
        title: 'औपचारिक निवेदन',
        text: 'वडा कार्यालयमा सिफारिस पत्र (नागरिकता/स्थायी बसोबास) का लागि लेखिने औपचारिक निवेदनको नमुना नेपालीमा तयार गरिदिनुहोस्।',
      },
      {
        title: 'अंग्रेजी → नेपाली अनुवाद',
        text: 'तलको वाक्यलाई शुद्ध र स्वाभाविक नेपालीमा अनुवाद गरिदिनुहोस्: "Digital connectivity is empowering rural entrepreneurs across Nepal."',
      },
      {
        title: 'शुभकामना सन्देश',
        text: 'नयाँ वर्ष र चाडपर्वको अवसरमा परिवार र साथीभाइलाई पठाउने ३ वटा सुन्दर नेपाली शुभकामना सन्देश लेखिदिनुहोस्।',
      },
      {
        title: 'भाषण तयारी',
        text: 'युवा र प्रविधि विषयमा ३ मिनेटको प्रभावकारी नेपाली मन्तव्य तयार गरिदिनुहोस्।',
      },
    ],
  },
  {
    id: 'study',
    label: 'Study & Lok Sewa',
    shortDesc: 'Lok Sewa (PSC), SEE, +2, IOE, CEE & IELTS tutor',
    icon: BookOpen,
    prompts: [
      {
        title: 'Lok Sewa GK Quiz',
        text: 'Give me 5 important Lok Sewa (Kharidar / Nayab Subba) multiple-choice GK questions about Nepal Constitution 2072 with answers and brief explanations.',
      },
      {
        title: 'Physics / Math Step-by-Step',
        text: 'Explain projectile motion formulas clearly for +2 / IOE entrance preparation with one solved numerical example.',
      },
      {
        title: 'IELTS Writing Task 2',
        text: 'Give me a Band 8 essay outline and key vocabulary for the topic: "Should governments invest more in public transport than new roads?"',
      },
      {
        title: 'नेपालको भूगोल नोट',
        text: 'लोकसेवा परीक्षाको लागि नेपालका ७ प्रदेश, प्रमुख नदी प्रणाली र राष्ट्रिय निकुञ्जहरूको संक्षिप्त अध्ययन नोट बनाइदिनुहोस्।',
      },
    ],
  },
  {
    id: 'coding',
    label: 'Coding',
    shortDesc: 'Debug code, build React/Node/Python apps & SQL queries',
    icon: Code2,
    prompts: [
      {
        title: 'React + TypeScript Hook',
        text: 'Write a reusable React TypeScript custom hook `useDebounce` with a clean search input example.',
      },
      {
        title: 'Fix API Performance',
        text: 'Explain how to implement cursor-based pagination in Node.js + PostgreSQL compared to OFFSET pagination.',
      },
      {
        title: 'Python Automation',
        text: 'Write a Python script that reads a CSV of daily shop sales in NPR and prints category totals and top-selling items.',
      },
      {
        title: 'Git Workflow',
        text: 'What is the safest way to undo my last 2 local Git commits without losing my code changes?',
      },
    ],
  },
];

export const SPEED_OPTIONS: Array<{
  id: AiSpeedMode;
  label: string;
  shortLabel: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'fast',
    label: 'Fast Reply',
    shortLabel: 'Fast',
    desc: 'Instant low-latency response',
    icon: Zap,
  },
  {
    id: 'balanced',
    label: 'Balanced',
    shortLabel: 'Balanced',
    desc: 'Smart & concise',
    icon: Gauge,
  },
  {
    id: 'thinking',
    label: 'AI Thinking',
    shortLabel: 'Thinking',
    desc: 'Deep step-by-step reasoning',
    icon: Brain,
  },
];

export async function compressImageForAi(file: File): Promise<{
  payload: AiImageAttachmentPayload;
  previewUrl: string;
  name: string;
}> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Selected file is not a valid image.'));
    el.src = dataUrl;
  });

  const maxSide = 1200;
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > maxSide || height > maxSide) {
    if (width >= height) {
      height = Math.round((height * maxSide) / width);
      width = maxSide;
    } else {
      width = Math.round((width * maxSide) / height);
      height = maxSide;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable to process image.');
  ctx.drawImage(img, 0, 0, width, height);

  const compressedUrl = canvas.toDataURL('image/jpeg', 0.82);
  const base64Data = compressedUrl.split(',')[1] || '';
  if (!base64Data) throw new Error('Could not encode image.');

  return {
    payload: { mimeType: 'image/jpeg', data: base64Data },
    previewUrl: compressedUrl,
    name: file.name,
  };
}

export const AiThinkingBox: React.FC<{
  thinking: string;
  isActive?: boolean;
}> = ({ thinking, isActive = false }) => {
  const [expanded, setExpanded] = useState(isActive);

  if (!thinking.trim()) return null;

  return (
    <div className="mb-3 rounded-xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/30 overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/50 dark:hover:bg-indigo-900/30 transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {isActive ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : (
            <Brain className="w-3.5 h-3.5 shrink-0" />
          )}
          <span className="truncate">
            {isActive ? 'AI Thinking live...' : 'View AI Thinking Process'}
          </span>
        </span>
        {expanded ? (
          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
        )}
      </button>
      {expanded && (
        <div className="px-3 pb-3 pt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-wrap break-words border-t border-indigo-200/60 dark:border-indigo-900/50 max-h-60 overflow-y-auto font-mono text-[11px]">
          {thinking}
        </div>
      )}
    </div>
  );
};

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const full = match[0];
    if (full.startsWith('**') && full.endsWith('**')) {
      tokens.push(
        <strong key={`b-${keyIdx++}`} className="font-bold text-slate-950 dark:text-white">
          {full.slice(2, -2)}
        </strong>
      );
    } else if (full.startsWith('`') && full.endsWith('`')) {
      tokens.push(
        <code
          key={`c-${keyIdx++}`}
          className="px-1.5 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-[#003893] dark:text-blue-300 font-mono text-[0.86em]"
        >
          {full.slice(1, -1)}
        </code>
      );
    } else if (match[2] && match[3]) {
      tokens.push(
        <a
          key={`a-${keyIdx++}`}
          href={match[3]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#003893] dark:text-blue-400 underline underline-offset-2 hover:text-[#DC143C] dark:hover:text-rose-400"
        >
          {match[2]}
        </a>
      );
    } else if (full.startsWith('*') && full.endsWith('*')) {
      tokens.push(
        <em key={`i-${keyIdx++}`} className="italic">
          {full.slice(1, -1)}
        </em>
      );
    }
    lastIndex = match.index + full.length;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

const CodeBlock: React.FC<{ language: string; code: string }> = ({ language, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="my-2.5 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700/80 bg-slate-950 text-slate-100">
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900 border-b border-slate-800 text-[11px]">
        <span className="font-mono uppercase tracking-wider text-slate-400">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 text-slate-300 hover:text-white font-semibold cursor-pointer"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-xs leading-relaxed font-mono">
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const FormattedAiMessage: React.FC<{ content: string; compact?: boolean }> = ({
  content,
  compact = false,
}) => {
  const segments = useMemo(() => {
    const result: Array<{ type: 'text' | 'code'; content: string; language?: string }> = [];
    const fenceRegex = /```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g;
    let last = 0;
    let match: RegExpExecArray | null;

    while ((match = fenceRegex.exec(content)) !== null) {
      if (match.index > last) {
        result.push({ type: 'text', content: content.slice(last, match.index) });
      }
      result.push({
        type: 'code',
        language: match[1] || '',
        content: match[2].replace(/\n$/, ''),
      });
      last = match.index + match[0].length;
    }
    if (last < content.length) {
      result.push({ type: 'text', content: content.slice(last) });
    }
    return result;
  }, [content]);

  return (
    <div
      className={`space-y-1.5 ${
        compact ? 'text-[13px]' : 'text-sm'
      } leading-relaxed text-slate-800 dark:text-slate-100 break-words`}
    >
      {segments.map((seg, segIdx) => {
        if (seg.type === 'code') {
          return (
            <CodeBlock
              key={`code-${segIdx}`}
              language={seg.language || ''}
              code={seg.content}
            />
          );
        }

        const lines = seg.content.split('\n');
        const blocks: React.ReactNode[] = [];
        let listItems: { ordered: boolean; items: string[] } | null = null;

        const flushList = (key: string) => {
          if (!listItems) return;
          if (listItems.ordered) {
            blocks.push(
              <ol key={key} className="list-decimal pl-5 space-y-1 my-1">
                {listItems.items.map((item, idx) => (
                  <li key={idx}>{renderInlineMarkdown(item)}</li>
                ))}
              </ol>
            );
          } else {
            blocks.push(
              <ul key={key} className="list-disc pl-5 space-y-1 my-1">
                {listItems.items.map((item, idx) => (
                  <li key={idx}>{renderInlineMarkdown(item)}</li>
                ))}
              </ul>
            );
          }
          listItems = null;
        };

        lines.forEach((line, lineIdx) => {
          const trimmed = line.trim();
          const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
          const orderedMatch = trimmed.match(/^\d+\.\s+(.+)$/);

          if (bulletMatch) {
            if (listItems && listItems.ordered) flushList(`ol-${segIdx}-${lineIdx}`);
            if (!listItems) listItems = { ordered: false, items: [] };
            listItems.items.push(bulletMatch[1]);
            return;
          }
          if (orderedMatch) {
            if (listItems && !listItems.ordered) flushList(`ul-${segIdx}-${lineIdx}`);
            if (!listItems) listItems = { ordered: true, items: [] };
            listItems.items.push(orderedMatch[1]);
            return;
          }

          flushList(`list-${segIdx}-${lineIdx}`);
          if (!trimmed) return;

          const h3Match = trimmed.match(/^###\s+(.+)$/);
          const h2Match = trimmed.match(/^##\s+(.+)$/);
          const h1Match = trimmed.match(/^#\s+(.+)$/);

          if (h1Match) {
            blocks.push(
              <h3
                key={`h1-${segIdx}-${lineIdx}`}
                className="text-[15px] font-extrabold text-slate-950 dark:text-white pt-1"
              >
                {renderInlineMarkdown(h1Match[1])}
              </h3>
            );
          } else if (h2Match) {
            blocks.push(
              <h4
                key={`h2-${segIdx}-${lineIdx}`}
                className="text-sm font-bold text-slate-950 dark:text-white pt-1"
              >
                {renderInlineMarkdown(h2Match[1])}
              </h4>
            );
          } else if (h3Match) {
            blocks.push(
              <h5
                key={`h3-${segIdx}-${lineIdx}`}
                className="text-[13px] font-bold text-slate-900 dark:text-slate-100 pt-0.5"
              >
                {renderInlineMarkdown(h3Match[1])}
              </h5>
            );
          } else {
            blocks.push(<p key={`p-${segIdx}-${lineIdx}`}>{renderInlineMarkdown(line)}</p>);
          }
        });

        flushList(`list-end-${segIdx}`);
        return <React.Fragment key={`seg-${segIdx}`}>{blocks}</React.Fragment>;
      })}
    </div>
  );
};
