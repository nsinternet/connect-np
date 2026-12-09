import React, { useState, useEffect } from 'react';
import {
  Heart,
  MessageCircle,
  Share2,
  Bookmark,
  MoreHorizontal,
  Send,
  Trash2,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  Coins,
  Rocket,
  Film,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  toggleLikePost,
  toggleSavePost,
  deletePost,
  subscribeToPostComments,
  addComment,
} from '../../services/postService';
import { isVideoUrl } from '../../services/storageService';
import { Post, Comment } from '../../types';
import { PurpleTickBadge } from '../Verification/PurpleTickBadge';
import { resolveMediaUrl } from '../../utils/api';

interface PostCardProps {
  post: Post;
  onOpenReportModal?: (targetId: string, type: 'post') => void;
  onOpenUserProfile?: (userId: string) => void;
  onTipCreator?: (creatorId: string, creatorName: string, postId?: string) => void;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  onOpenReportModal,
  onOpenUserProfile,
  onTipCreator,
}) => {
  const { currentUser, userProfile, isAdmin } = useAuth();
  const [comments, setComments] = useState<Comment[]>([]);
  const [showComments, setShowComments] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const [forceVideoFallback, setForceVideoFallback] = useState(false);
  const [mediaLoadError, setMediaLoadError] = useState(false);
  const [showCopied, setShowCopied] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setForceVideoFallback(false);
    setMediaLoadError(false);
  }, [activeMediaIndex, post.id]);

  const isLiked = currentUser ? post.likedBy?.includes(currentUser.uid) : false;
  const isSaved = currentUser ? post.savedBy?.includes(currentUser.uid) : false;
  const isAuthor = currentUser?.uid === post.authorId;

  // Subscribe to comments when comment section is opened
  useEffect(() => {
    if (!showComments) return;
    const unsubscribe = subscribeToPostComments(post.id, (data) => {
      setComments(data);
    });
    return () => unsubscribe();
  }, [post.id, showComments]);

  const handleLike = async () => {
    if (!currentUser) return;
    setActionError(null);
    try {
      await toggleLikePost(post.id, currentUser.uid, Boolean(isLiked));
    } catch (err) {
      console.error('Failed to update like:', err);
      setActionError('Could not update like right now.');
    }
  };

  const handleSave = async () => {
    if (!currentUser) return;
    setActionError(null);
    try {
      await toggleSavePost(post.id, currentUser.uid, Boolean(isSaved));
    } catch (err) {
      console.error('Failed to save post:', err);
      setActionError('Could not update bookmark right now.');
    }
  };

  const handleDelete = async () => {
    setActionError(null);
    try {
      await deletePost(post.id);
      setConfirmDelete(false);
      setShowMenu(false);
    } catch (err) {
      console.error('Failed to delete post:', err);
      setActionError('Could not delete this post.');
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentInput.trim() || !currentUser || !userProfile) return;

    setSubmittingComment(true);
    try {
      await addComment({
        postId: post.id,
        authorId: currentUser.uid,
        authorName: userProfile.fullName || userProfile.username,
        authorPhotoURL: userProfile.photoURL,
        content: commentInput.trim(),
      });
      setCommentInput('');
    } catch (err) {
      console.error('Failed to add comment:', err);
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.origin + `?post=${post.id}`);
    setShowCopied(true);
    setTimeout(() => setShowCopied(false), 2000);
  };

  const mediaList = post.mediaUrls || [];

  const isBoostActive = Boolean(
    post.isBoosted &&
      (!post.boostedUntil || new Date(post.boostedUntil).getTime() > Date.now())
  );

  return (
    <article
      className={`bg-white dark:bg-[#111624] border rounded-3xl overflow-hidden shadow-sm hover:shadow-md transition-all ${
        isBoostActive
          ? 'border-[#003893]/35 dark:border-blue-500/35 ring-1 ring-[#003893]/10 dark:ring-blue-500/10'
          : 'border-slate-200/80 dark:border-slate-800/90'
      }`}
    >
      {/* Header */}
      <div className="p-4 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onOpenUserProfile?.(post.authorId)}
          className="flex items-center gap-3 text-left cursor-pointer group min-w-0"
        >
          <img
            src={
              resolveMediaUrl(post.authorPhotoURL || '') ||
              `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(post.authorName)}`
            }
            alt={post.authorName}
            referrerPolicy="no-referrer"
            onError={(e) => {
              const fallback = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(post.authorName || 'user')}`;
              if (e.currentTarget.src !== fallback) {
                e.currentTarget.src = fallback;
              }
            }}
            className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700 group-hover:ring-2 group-hover:ring-[#003893]/50 transition-all shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 leading-tight">
              <h4 className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-[#003893] dark:group-hover:text-blue-400 transition-colors truncate">
                {post.authorName}
              </h4>
              {((isAuthor && userProfile?.isVerified) || (post as any).isAuthorVerified) && (
                <PurpleTickBadge size="xs" />
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              <span>
                {new Date(post.createdAt).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
              {isBoostActive && (
                <>
                  <span aria-hidden="true">&middot;</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#003893] dark:text-blue-400">
                    <Rocket className="w-3 h-3" />
                    Sponsored
                  </span>
                </>
              )}
            </div>
          </div>
        </button>

        {/* Options Menu */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              setShowMenu(!showMenu);
              setConfirmDelete(false);
            }}
            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-full cursor-pointer"
            aria-label="Post options"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>

          {showMenu && (
            <div className="absolute right-0 mt-1 w-48 bg-white dark:bg-[#171E30] rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700 py-1.5 z-20 text-xs font-semibold">
              {(isAuthor || isAdmin) && !confirmDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="w-full px-4 py-2 text-left text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" /> Delete Post
                </button>
              )}
              {(isAuthor || isAdmin) && confirmDelete && (
                <div className="px-3 py-2 space-y-2">
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Delete this post permanently?
                  </p>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleDelete}
                      className="flex-1 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="flex-1 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
              {onOpenReportModal && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenReportModal(post.id, 'post');
                    setShowMenu(false);
                  }}
                  className="w-full px-4 py-2 text-left text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <ShieldAlert className="w-4 h-4 text-amber-500" /> Report Post
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Media Carousel */}
      {mediaList.length > 0 && (() => {
        const rawMediaUrl = mediaList[activeMediaIndex] || mediaList[0] || '';
        const currentMediaUrl = resolveMediaUrl(rawMediaUrl);
        const shouldRenderVideo =
          forceVideoFallback || isVideoUrl(currentMediaUrl, post.mediaType);
        const definitelyImage =
          /^data:image\//i.test(currentMediaUrl) ||
          /\.(jpe?g|png|webp|gif|bmp|avif|svg)(\?|#|$)/i.test(currentMediaUrl) ||
          currentMediaUrl.toLowerCase().includes('/api/media/img_');

        return (
          <div className="relative aspect-square sm:aspect-[4/3] bg-black overflow-hidden flex items-center justify-center">
            {mediaLoadError || !currentMediaUrl ? (
              <div className="w-full h-full flex flex-col items-center justify-center text-center p-6 bg-slate-950 text-slate-300">
                <div className="w-12 h-12 rounded-2xl bg-slate-800/90 flex items-center justify-center mb-3 text-slate-400">
                  {shouldRenderVideo ? (
                    <Film className="w-6 h-6" />
                  ) : (
                    <AlertCircle className="w-6 h-6" />
                  )}
                </div>
                <p className="text-sm font-bold text-white">
                  {shouldRenderVideo ? 'Video could not be played' : 'Media unavailable'}
                </p>
                <p className="text-xs text-slate-400 mt-1 max-w-xs">
                  {shouldRenderVideo
                    ? 'This video may not be accessible from this domain or uses an unsupported codec.'
                    : 'This photo could not be loaded from its source right now.'}
                </p>
              </div>
            ) : shouldRenderVideo ? (
              <video
                key={currentMediaUrl}
                src={currentMediaUrl}
                controls
                playsInline
                preload="metadata"
                onError={() => setMediaLoadError(true)}
                className="w-full h-full object-contain bg-black"
              />
            ) : (
              <img
                key={currentMediaUrl}
                src={currentMediaUrl}
                alt={post.caption || `${post.authorName}'s post`}
                referrerPolicy="no-referrer"
                onError={() => {
                  // Only try <video> fallback when URL doesn't explicitly indicate an image file
                  if (!definitelyImage && !forceVideoFallback) {
                    setForceVideoFallback(true);
                  } else {
                    setMediaLoadError(true);
                  }
                }}
                className="w-full h-full object-contain"
              />
            )}

            {/* Carousel indicators */}
            {mediaList.length > 1 && (
              <>
                {activeMediaIndex > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveMediaIndex((prev) => prev - 1)}
                    className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
                    aria-label="Previous media"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                )}
                {activeMediaIndex < mediaList.length - 1 && (
                  <button
                    type="button"
                    onClick={() => setActiveMediaIndex((prev) => prev + 1)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
                    aria-label="Next media"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                )}
                <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-1.5 pointer-events-none">
                  {mediaList.map((_, i) => (
                    <span
                      key={i}
                      className={`h-1.5 rounded-full transition-all ${
                        i === activeMediaIndex ? 'w-4 bg-white' : 'w-1.5 bg-white/50'
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        );
      })()}

      {/* Post Actions: Like, Comment, Share, Tip, Save */}
      <div className="p-4 pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3.5 sm:gap-4">
            <button
              type="button"
              onClick={handleLike}
              className={`flex items-center gap-1.5 text-xs font-bold transition-all active:scale-110 cursor-pointer ${
                isLiked
                  ? 'text-[#DC143C]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#DC143C]'
              }`}
            >
              <Heart
                className={`w-5 h-5 sm:w-6 sm:h-6 ${isLiked ? 'fill-current' : ''}`}
              />
              <span className="tabular-nums">{post.likesCount || 0}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowComments(!showComments)}
              className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-[#003893] dark:hover:text-blue-400 cursor-pointer"
            >
              <MessageCircle className="w-5 h-5 sm:w-6 sm:h-6" />
              <span className="tabular-nums">{post.commentsCount || comments.length || 0}</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="text-slate-600 dark:text-slate-300 hover:text-[#003893] dark:hover:text-blue-400 relative cursor-pointer"
              title="Share Link"
              aria-label="Share post link"
            >
              <Share2 className="w-5 h-5 sm:w-6 sm:h-6" />
              {showCopied && (
                <span className="absolute -top-7 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[10px] px-2 py-0.5 rounded-full font-bold whitespace-nowrap">
                  Copied!
                </span>
              )}
            </button>

            {!isAuthor && onTipCreator && (
              <button
                type="button"
                onClick={() => onTipCreator(post.authorId, post.authorName, post.id)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/25 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                title={`Support ${post.authorName} with Nepali Rupees (NPR)`}
              >
                <Coins className="w-3.5 h-3.5 shrink-0" />
                <span>Tip रू</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleSave}
            aria-label={isSaved ? 'Remove bookmark' : 'Bookmark post'}
            className={`transition-colors cursor-pointer ${
              isSaved
                ? 'text-[#003893] dark:text-blue-400 fill-current'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#003893] dark:hover:text-blue-400'
            }`}
          >
            <Bookmark className={`w-5 h-5 sm:w-6 sm:h-6 ${isSaved ? 'fill-current' : ''}`} />
          </button>
        </div>

        {/* Caption & Hashtags */}
        {post.caption && (
          <div className="mt-3 text-xs sm:text-sm text-gray-800 dark:text-gray-200 leading-relaxed">
            <span className="font-bold text-gray-900 dark:text-white mr-2">
              {post.authorName}
            </span>
            <span>{post.caption}</span>
          </div>
        )}

        {/* Hashtags pills */}
        {Boolean(post.hashtags && post.hashtags.length > 0) && (
          <div className="flex flex-wrap gap-1.5 mt-2">
            {post.hashtags?.map((tag) => (
              <span
                key={tag}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                {tag.startsWith('#') ? tag : `#${tag}`}
              </span>
            ))}
          </div>
        )}
        {actionError && (
          <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400 mt-1">
            {actionError}
          </p>
        )}
      </div>

      {/* Comments Thread Section */}
      {showComments && (
        <div className="p-4 pt-2 border-t border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-850/50 space-y-3">
          {/* Comments List */}
          <div className="max-h-60 overflow-y-auto space-y-2.5 pr-1">
            {comments.map((c) => (
              <div key={c.id} className="flex items-start gap-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => onOpenUserProfile?.(c.authorId)}
                  className="shrink-0 mt-0.5 cursor-pointer"
                  aria-label={`View ${c.authorName}'s profile`}
                >
                  <img
                    src={
                      c.authorPhotoURL ||
                      `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(c.authorName)}`
                    }
                    alt={c.authorName}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover"
                  />
                </button>
                <div className="flex-1 bg-white dark:bg-gray-800 p-2.5 rounded-2xl border border-gray-100 dark:border-gray-700">
                  <div className="flex items-center justify-between mb-0.5">
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile?.(c.authorId)}
                      className="font-bold text-gray-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                    >
                      {c.authorName}
                    </button>
                    <span className="text-[10px] text-gray-400">
                      {new Date(c.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-gray-700 dark:text-gray-300">{c.content}</p>
                </div>
              </div>
            ))}
            {comments.length === 0 && (
              <p className="text-xs text-gray-400 text-center py-2">
                No comments yet. Start the conversation!
              </p>
            )}
          </div>

          {/* Add Comment Input */}
          <form onSubmit={handleAddComment} className="flex items-center gap-2 pt-1">
            <input
              type="text"
              placeholder="Write a comment..."
              value={commentInput}
              onChange={(e) => setCommentInput(e.target.value)}
              className="flex-1 px-3.5 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-full text-xs text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={submittingComment || !commentInput.trim()}
              className="p-2 rounded-full bg-indigo-600 text-white disabled:opacity-50 hover:bg-indigo-700 transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </article>
  );
};
