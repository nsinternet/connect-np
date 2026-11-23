import React from 'react';

interface HighlightTextProps {
  text: string;
  query: string;
  variant?: 'default' | 'inverted';
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const HighlightText: React.FC<HighlightTextProps> = ({
  text,
  query,
  variant = 'default',
}) => {
  const trimmed = query.trim();
  if (!trimmed || !text) {
    return <>{text}</>;
  }

  const tokens = trimmed
    .split(/\s+/)
    .filter(Boolean)
    .map(escapeRegExp);

  if (tokens.length === 0) {
    return <>{text}</>;
  }

  const regex = new RegExp(`(${tokens.join('|')})`, 'gi');
  const parts = text.split(regex);
  const tokenLowerSet = new Set(trimmed.toLowerCase().split(/\s+/).filter(Boolean));

  const markClass =
    variant === 'inverted'
      ? 'bg-amber-300 text-gray-950 rounded px-0.5 font-semibold'
      : 'bg-amber-200 dark:bg-amber-500/35 text-gray-950 dark:text-amber-100 rounded px-0.5 font-semibold';

  return (
    <>
      {parts.map((part, index) => {
        const isMatch = tokenLowerSet.has(part.toLowerCase());
        return isMatch ? (
          <mark key={index} className={markClass}>
            {part}
          </mark>
        ) : (
          <React.Fragment key={index}>{part}</React.Fragment>
        );
      })}
    </>
  );
};
