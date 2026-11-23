import React, { useEffect, useState } from 'react';
import { Plus, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { subscribeToStories } from '../../services/storyService';
import { Story } from '../../types';

interface StoriesBarProps {
  onOpenCreator: () => void;
  onSelectStory: (stories: Story[], index: number) => void;
}

export const StoriesBar: React.FC<StoriesBarProps> = ({
  onOpenCreator,
  onSelectStory,
}) => {
  const { currentUser, userProfile } = useAuth();
  const [stories, setStories] = useState<Story[]>([]);

  useEffect(() => {
    const unsubscribe = subscribeToStories((data) => {
      setStories(data);
    });
    return () => unsubscribe();
  }, []);

  // Filter unique authors or list stories
  return (
    <div className="flex items-center gap-4 overflow-x-auto py-3 px-4 bg-white dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800 scrollbar-none transition-colors">
      {/* Add Story Button */}
      <div
        onClick={onOpenCreator}
        className="flex flex-col items-center gap-1.5 cursor-pointer shrink-0 group"
      >
        <div className="relative">
          <img
            src={
              userProfile?.photoURL ||
              `https://api.dicebear.com/7.x/avataaars/svg?seed=${userProfile?.username || 'user'}`
            }
            alt="My Story"
            className="w-14 h-14 rounded-full object-cover border-2 border-gray-200 dark:border-gray-700 group-hover:scale-105 transition-transform"
          />
          <span className="absolute bottom-0 right-0 w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center border-2 border-white dark:border-gray-900 shadow-sm">
            <Plus className="w-3.5 h-3.5" />
          </span>
        </div>
        <span className="text-[11px] font-semibold text-gray-700 dark:text-gray-300">
          Your Story
        </span>
      </div>

      {/* Stories list */}
      {stories.map((story, index) => {
        const isViewed = currentUser ? story.viewers?.includes(currentUser.uid) : false;
        return (
          <div
            key={story.id}
            onClick={() => onSelectStory(stories, index)}
            className="flex flex-col items-center gap-1.5 cursor-pointer shrink-0 group"
          >
            <div
              className={`p-0.5 rounded-full ${
                isViewed
                  ? 'border-2 border-gray-300 dark:border-gray-600'
                  : 'bg-gradient-to-tr from-yellow-400 via-pink-500 to-purple-600'
              } group-hover:scale-105 transition-transform`}
            >
              <div className="p-0.5 bg-white dark:bg-gray-900 rounded-full">
                <img
                  src={
                    story.authorPhotoURL ||
                    `https://api.dicebear.com/7.x/avataaars/svg?seed=${story.authorName}`
                  }
                  alt={story.authorName}
                  className="w-13 h-13 rounded-full object-cover"
                />
              </div>
            </div>
            <span className="text-[11px] font-medium text-gray-700 dark:text-gray-300 max-w-[64px] truncate text-center">
              {story.authorName.split(' ')[0]}
            </span>
          </div>
        );
      })}

      {stories.length === 0 && (
        <div className="text-xs text-gray-400 italic pl-2">
          No active stories. Be the first to share one!
        </div>
      )}
    </div>
  );
};
