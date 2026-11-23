import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

export const QUICK_REACTION_EMOJIS = ['❤️', '👍', '😂', '😮', '🔥', '🙏'];

const REACTION_CATEGORIES: { id: string; label: string; emojis: string[] }[] = [
  {
    id: 'popular',
    label: 'Popular',
    emojis: ['❤️', '👍', '😂', '😮', '🔥', '🙏', '👏', '🎉', '💯', '😍', '😢', '🙌'],
  },
  {
    id: 'faces',
    label: 'Faces',
    emojis: ['😀', '😊', '🥳', '😎', '🤩', '🤔', '😅', '😭', '🤯', '😴', '🥹', '😤'],
  },
  {
    id: 'gestures',
    label: 'Gestures',
    emojis: ['👎', '👌', '✌️', '🤝', '💪', '🫶', '🫡', '👀', '💡', '✅', '🚀', '⭐'],
  },
  {
    id: 'nepal',
    label: 'Vibes',
    emojis: ['🇳🇵', '🏔️', '☕', '🍵', '🎶', '✨', '🌈', '🏆', '🎁', '💐', '🕊️', '⚡'],
  },
];

interface MessageReactionPickerProps {
  selectedEmojis: string[];
  align: 'left' | 'right';
  onSelect: (emoji: string) => void;
  onClose: () => void;
}

export const MessageReactionPicker: React.FC<MessageReactionPickerProps> = ({
  selectedEmojis,
  align,
  onSelect,
  onClose,
}) => {
  const [activeCategory, setActiveCategory] = useState<string>('popular');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        onClose();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const currentCategory =
    REACTION_CATEGORIES.find((c) => c.id === activeCategory) ||
    REACTION_CATEGORIES[0];
  const selectedSet = new Set(selectedEmojis);

  return (
    <div
      ref={containerRef}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className={`absolute bottom-full mb-2 w-64 max-w-[calc(100vw-2rem)] bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 p-2.5 z-50 ${
        align === 'right' ? 'right-0' : 'left-0'
      }`}
      role="dialog"
      aria-label="Choose an emoji reaction"
    >
      {/* Category Tabs */}
      <div className="flex items-center justify-between gap-1 mb-2 pb-1.5 border-b border-gray-100 dark:border-gray-800">
        <div className="flex items-center gap-0.5 overflow-x-auto">
          {REACTION_CATEGORIES.map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => setActiveCategory(category.id)}
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeCategory === category.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
            >
              {category.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-6 h-6 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 shrink-0 cursor-pointer"
          aria-label="Close reaction picker"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Emoji Grid */}
      <div className="grid grid-cols-6 gap-1">
        {currentCategory.emojis.map((emoji) => {
          const isSelected = selectedSet.has(emoji);
          return (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                onSelect(emoji);
                onClose();
              }}
              className={`w-9 h-9 rounded-xl flex items-center justify-center text-lg transition-transform hover:scale-115 active:scale-95 cursor-pointer ${
                isSelected
                  ? 'bg-indigo-100 dark:bg-indigo-900/60 ring-1 ring-indigo-500'
                  : 'hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
              title={isSelected ? `Remove ${emoji} reaction` : `React with ${emoji}`}
              aria-pressed={isSelected}
            >
              {emoji}
            </button>
          );
        })}
      </div>
    </div>
  );
};
