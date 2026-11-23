import React, { useState, useRef, useEffect } from 'react';
import { X, Image as ImageIcon, Video, AlertCircle, Film } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { createPost } from '../../services/postService';
import {
  isImageFile,
  isVideoFile,
  uploadMediaFile,
} from '../../services/storageService';

interface CreatePostModalProps {
  onClose: () => void;
  onPostCreated?: () => void;
}

interface SelectedMediaItem {
  file: File;
  previewUrl: string;
  kind: 'video' | 'image';
}

const MAX_VIDEO_BYTES = 55 * 1024 * 1024; // 55 MB

export const CreatePostModal: React.FC<CreatePostModalProps> = ({
  onClose,
  onPostCreated,
}) => {
  const { currentUser, userProfile } = useAuth();
  const [caption, setCaption] = useState('');
  const [mediaItems, setMediaItems] = useState<SelectedMediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const previewUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    return () => {
      previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setErrorMessage(null);
    const nextItems: SelectedMediaItem[] = [];

    for (const file of Array.from(files)) {
      const video = isVideoFile(file);
      const image = isImageFile(file);
      if (!video && !image) {
        setErrorMessage(`Unsupported file "${file.name}". Choose a photo or video (MP4, WebM, MOV).`);
        continue;
      }
      if (video && file.size > MAX_VIDEO_BYTES) {
        setErrorMessage(
          `"${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB. Max video size is 55 MB.`
        );
        continue;
      }
      const previewUrl = URL.createObjectURL(file);
      previewUrlsRef.current.push(previewUrl);
      nextItems.push({
        file,
        previewUrl,
        kind: video ? 'video' : 'image',
      });
    }

    if (nextItems.length > 0) {
      setMediaItems((prev) => [...prev, ...nextItems].slice(0, 6));
    }
    e.target.value = '';
  };

  const removeMedia = (index: number) => {
    setMediaItems((prev) => {
      const target = prev[index];
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !userProfile || (!caption.trim() && mediaItems.length === 0)) return;

    setLoading(true);
    setUploadProgress(0);
    setErrorMessage(null);

    try {
      const uploadedUrls: string[] = [];
      let hasVideo = false;
      let hasImage = false;

      for (let i = 0; i < mediaItems.length; i++) {
        const item = mediaItems[i];
        if (item.kind === 'video') hasVideo = true;
        else hasImage = true;

        const safeName = item.file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const path = `posts/${currentUser.uid}/${Date.now()}_${safeName}`;
        const url = await uploadMediaFile(path, item.file, (progress) => {
          setUploadProgress(Math.round(((i + progress / 100) / mediaItems.length) * 100));
        });
        uploadedUrls.push(url);
      }

      const mediaType: 'image' | 'video' | 'text' = hasVideo
        ? 'video'
        : hasImage
        ? 'image'
        : 'text';

      await createPost({
        authorId: currentUser.uid,
        authorName: userProfile.fullName || userProfile.username,
        authorPhotoURL: userProfile.photoURL,
        caption: caption.trim(),
        mediaUrls: uploadedUrls,
        mediaType,
      });

      if (onPostCreated) onPostCreated();
      onClose();
    } catch (err) {
      console.error('Failed to create post:', err);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not publish your post. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-950/80 backdrop-blur-md">
      <div className="w-full max-w-lg bg-white dark:bg-gray-800 rounded-3xl p-6 shadow-2xl border border-gray-100 dark:border-gray-700 relative">
        <div className="flex items-center justify-between pb-4 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-2.5">
            <img
              src={
                userProfile?.photoURL ||
                `https://api.dicebear.com/7.x/avataaars/svg?seed=${userProfile?.username || 'user'}`
              }
              alt=""
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover"
            />
            <div>
              <h3 className="font-bold text-sm text-gray-900 dark:text-white">
                {userProfile?.fullName}
              </h3>
              <p className="text-xs text-gray-400">Create a new post</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-full cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <textarea
            required={mediaItems.length === 0}
            placeholder="What's happening? Share photos, videos, updates, #hashtags..."
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            rows={4}
            className="w-full bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-gray-600 rounded-2xl p-3.5 text-sm text-gray-900 dark:text-white placeholder-gray-400 resize-none focus:outline-none focus:border-indigo-500"
          />

          {/* Inline Error Alert */}
          {errorMessage && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/80 text-rose-700 dark:text-rose-300 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="break-words">{errorMessage}</span>
            </div>
          )}

          {/* Media Previews (renders <video> for videos and <img> for images) */}
          {mediaItems.length > 0 && (
            <div
              className={`grid gap-2 max-h-64 overflow-y-auto p-1 ${
                mediaItems.length === 1 ? 'grid-cols-1' : 'grid-cols-2 sm:grid-cols-3'
              }`}
            >
              {mediaItems.map((item, idx) => (
                <div
                  key={item.previewUrl}
                  className={`relative rounded-xl overflow-hidden bg-black ${
                    mediaItems.length === 1 ? 'aspect-video' : 'aspect-square'
                  }`}
                >
                  {item.kind === 'video' ? (
                    <>
                      <video
                        src={item.previewUrl}
                        controls={mediaItems.length === 1}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-contain bg-black"
                      />
                      <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md bg-black/75 text-white text-[10px] font-bold flex items-center gap-1 pointer-events-none">
                        <Film className="w-3 h-3" />
                        VIDEO
                      </span>
                    </>
                  ) : (
                    <img
                      src={item.previewUrl}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => removeMedia(idx)}
                    className="absolute top-1.5 right-1.5 p-1 bg-black/70 text-white rounded-full hover:bg-black/90 cursor-pointer"
                    aria-label="Remove media"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Attachment Tools */}
          <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700/40 rounded-2xl border border-gray-200 dark:border-gray-700">
            <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">
              Add to your post
            </span>
            <div className="flex items-center gap-2">
              <input
                type="file"
                ref={photoInputRef}
                multiple
                accept="image/*"
                onChange={handleFiles}
                className="hidden"
              />
              <input
                type="file"
                ref={videoInputRef}
                accept="video/mp4,video/webm,video/quicktime,video/*"
                onChange={handleFiles}
                className="hidden"
              />
              <button
                type="button"
                disabled={loading}
                onClick={() => photoInputRef.current?.click()}
                className="px-3 py-1.5 rounded-xl text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 transition-colors flex items-center gap-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                title="Add Photos"
              >
                <ImageIcon className="w-4 h-4" />
                <span>Photo</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => videoInputRef.current?.click()}
                className="px-3 py-1.5 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition-colors flex items-center gap-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                title="Add Video (MP4, WebM, MOV up to 55 MB)"
              >
                <Video className="w-4 h-4" />
                <span>Video</span>
              </button>
            </div>
          </div>

          {/* Progress bar */}
          {loading && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-indigo-600 dark:text-indigo-400 font-medium">
                <span>
                  {mediaItems.some((m) => m.kind === 'video')
                    ? 'Uploading video...'
                    : 'Uploading post...'}
                </span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="w-full h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-600 transition-all duration-150"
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
              disabled={loading || (!caption.trim() && mediaItems.length === 0)}
              className="px-6 py-2.5 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 transition-colors shadow-md shadow-indigo-500/25 cursor-pointer"
            >
              {loading ? 'Posting...' : 'Publish Post'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
