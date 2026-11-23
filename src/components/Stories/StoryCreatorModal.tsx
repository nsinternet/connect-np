import React, { useState, useRef } from 'react';
import { X, Image as ImageIcon, Type, Sparkles, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { createStory } from '../../services/storyService';
import { isVideoFile, uploadMediaFile } from '../../services/storageService';

interface StoryCreatorModalProps {
  onClose: () => void;
  onStoryCreated: () => void;
}

const BG_GRADIENTS = [
  '#4f46e5', // indigo
  '#7c3aed', // purple
  '#ec4899', // pink
  '#f43f5e', // rose
  '#06b6d4', // cyan
  '#10b981', // emerald
  '#f59e0b', // amber
  '#18181b', // dark
];

export const StoryCreatorModal: React.FC<StoryCreatorModalProps> = ({
  onClose,
  onStoryCreated,
}) => {
  const { currentUser, userProfile } = useAuth();
  const [mode, setMode] = useState<'text' | 'media'>('text');
  const [textContent, setTextContent] = useState('');
  const [selectedBg, setSelectedBg] = useState(BG_GRADIENTS[0]);
  const [caption, setCaption] = useState('');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setErrorMessage(null);
      if (isVideoFile(file) && file.size > 55 * 1024 * 1024) {
        setErrorMessage('Video is over 55 MB. Please choose a shorter or smaller video.');
        return;
      }
      setMediaFile(file);
      const url = URL.createObjectURL(file);
      setMediaPreview(url);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !userProfile) return;
    setLoading(true);
    setUploadProgress(0);
    setErrorMessage(null);

    try {
      if (mode === 'text') {
        if (!textContent.trim()) return;
        await createStory({
          authorId: currentUser.uid,
          authorName: userProfile.fullName || userProfile.username,
          authorPhotoURL: userProfile.photoURL,
          type: 'text',
          textContent: textContent.trim(),
          backgroundColor: selectedBg,
        });
      } else if (mode === 'media' && mediaFile) {
        const isVideo = isVideoFile(mediaFile);
        const safeName = mediaFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const path = `stories/${currentUser.uid}/${Date.now()}_${safeName}`;
        const downloadUrl = await uploadMediaFile(path, mediaFile, (pct) => {
          setUploadProgress(pct);
        });
        await createStory({
          authorId: currentUser.uid,
          authorName: userProfile.fullName || userProfile.username,
          authorPhotoURL: userProfile.photoURL,
          type: isVideo ? 'video' : 'image',
          mediaUrl: downloadUrl,
          caption: caption.trim(),
        });
      }
      onStoryCreated();
      onClose();
    } catch (err) {
      console.error('Failed to create story:', err);
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to upload story. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-950/80 backdrop-blur-md">
      <div className="w-full max-w-md bg-white dark:bg-gray-800 rounded-3xl p-6 shadow-2xl border border-gray-100 dark:border-gray-700 relative">
        <div className="flex items-center justify-between pb-4 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-500" />
            <h3 className="font-bold text-base text-gray-900 dark:text-white">Create 24h Story</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-full"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode switch */}
        <div className="flex p-1 bg-gray-100 dark:bg-gray-700/60 rounded-xl my-4 text-xs font-bold">
          <button
            type="button"
            onClick={() => setMode('text')}
            className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
              mode === 'text'
                ? 'bg-white dark:bg-gray-800 text-indigo-600 dark:text-white shadow-sm'
                : 'text-gray-500 hover:text-gray-800 dark:hover:text-white'
            }`}
          >
            <Type className="w-4 h-4" /> Text Story
          </button>
          <button
            type="button"
            onClick={() => setMode('media')}
            className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
              mode === 'media'
                ? 'bg-white dark:bg-gray-800 text-indigo-600 dark:text-white shadow-sm'
                : 'text-gray-500 hover:text-gray-800 dark:hover:text-white'
            }`}
          >
            <ImageIcon className="w-4 h-4" /> Photo / Video
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'text' ? (
            <>
              {/* Preview canvas */}
              <div
                className="w-full h-64 rounded-2xl p-6 flex items-center justify-center text-center text-white font-bold text-lg transition-colors shadow-inner relative overflow-hidden"
                style={{ backgroundColor: selectedBg }}
              >
                <textarea
                  required
                  placeholder="What's on your mind? Type your story..."
                  value={textContent}
                  onChange={(e) => setTextContent(e.target.value)}
                  maxLength={500}
                  className="w-full h-full bg-transparent resize-none border-none outline-none text-center text-white placeholder-white/70 font-bold text-lg"
                />
              </div>

              {/* Color picker */}
              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-2">
                  Choose Background Color
                </label>
                <div className="flex items-center gap-2 overflow-x-auto py-1">
                  {BG_GRADIENTS.map((bg) => (
                    <button
                      key={bg}
                      type="button"
                      onClick={() => setSelectedBg(bg)}
                      className={`w-7 h-7 rounded-full shrink-0 border-2 transition-transform ${
                        selectedBg === bg ? 'scale-110 border-white ring-2 ring-indigo-500' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: bg }}
                    />
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Media file upload & preview */}
              <input
                type="file"
                ref={fileInputRef}
                accept="image/*,video/*"
                onChange={handleFileChange}
                className="hidden"
              />

              {mediaPreview ? (
                <div className="relative w-full h-64 rounded-2xl overflow-hidden bg-black">
                  {mediaFile && isVideoFile(mediaFile) ? (
                    <video src={mediaPreview} controls playsInline className="w-full h-full object-contain bg-black" />
                  ) : (
                    <img src={mediaPreview} alt="" className="w-full h-full object-cover" />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMediaFile(null);
                      setMediaPreview(null);
                    }}
                    className="absolute top-2 right-2 p-1.5 bg-black/60 text-white rounded-full hover:bg-black/80 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-64 border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-2xl flex flex-col items-center justify-center p-4 text-center cursor-pointer hover:border-indigo-500 transition-colors"
                >
                  <ImageIcon className="w-10 h-10 text-gray-400 mb-2" />
                  <p className="text-xs font-bold text-gray-700 dark:text-gray-300">
                    Click to upload photo or video
                  </p>
                  <p className="text-[11px] text-gray-400 mt-1">JPEG, PNG, MP4, WebM up to 55MB</p>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Caption (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Add a caption..."
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  className="w-full px-3.5 py-2 bg-gray-50 dark:bg-gray-700/60 border border-gray-200 dark:border-gray-600 rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </>
          )}

          {errorMessage && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/80 text-rose-700 dark:text-rose-300 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {loading && mode === 'media' && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-rose-500 font-semibold">
                <span>Uploading story...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="w-full h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-pink-500 to-rose-500 transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-xl text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || (mode === 'text' && !textContent.trim()) || (mode === 'media' && !mediaFile)}
              className="px-5 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 text-white hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer"
            >
              {loading ? 'Publishing...' : 'Share Story'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
