import React, { useState, useRef, useEffect } from 'react';
import { X, Camera, Loader2, AlertCircle, Trash2, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { uploadProfileImage } from '../../services/storageService';

interface EditProfileModalProps {
  onClose: () => void;
}

function getFriendlyErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message);
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.includes('exceeds the maximum allowed size') || parsed.error.includes('longer than')) {
          return 'The image file is too large to store. Please try a different photo.';
        }
        if (parsed.error.includes('permission-denied') || parsed.error.includes('Missing or insufficient permissions')) {
          return 'Permission denied while saving your profile. Please sign in again and retry.';
        }
        return parsed.error;
      }
    } catch {
      // Not JSON, return the readable message directly
    }
    if (err.message) return err.message;
  }
  return fallback;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({ onClose }) => {
  const { userProfile, updateProfileData, currentUser } = useAuth();
  const [fullName, setFullName] = useState(userProfile?.fullName || '');
  const [username, setUsername] = useState(userProfile?.username || '');
  const [bio, setBio] = useState(userProfile?.bio || '');
  const [location, setLocation] = useState(userProfile?.location || '');
  const [phoneNumber, setPhoneNumber] = useState(userProfile?.phoneNumber || '');
  const [avatarUrl, setAvatarUrl] = useState(userProfile?.photoURL || '');
  const [coverUrl, setCoverUrl] = useState(userProfile?.coverURL || '');

  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [avatarImgFailed, setAvatarImgFailed] = useState(false);
  const [coverImgFailed, setCoverImgFailed] = useState(false);
  const [photoStatus, setPhotoStatus] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
      if (coverPreview) URL.revokeObjectURL(coverPreview);
    };
  }, [avatarPreview, coverPreview]);

  const fallbackAvatar = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
    username || userProfile?.username || 'user'
  )}`;

  const displayedAvatar = avatarPreview || (!avatarImgFailed && avatarUrl ? avatarUrl : fallbackAvatar);
  const displayedCover = coverPreview || (!coverImgFailed && coverUrl ? coverUrl : '');

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input immediately so picking the same image again triggers onChange
    e.target.value = '';
    if (!file || !currentUser) return;

    setErrorMsg(null);
    setPhotoStatus(null);
    setUploadingAvatar(true);

    const localPreviewUrl = URL.createObjectURL(file);
    setAvatarPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return localPreviewUrl;
    });
    setAvatarImgFailed(false);

    try {
      const processedUrl = await uploadProfileImage(currentUser.uid, 'avatar', file);
      setAvatarUrl(processedUrl);
      setAvatarPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setPhotoStatus('Profile picture ready — click Save Changes to apply.');
    } catch (err) {
      console.error('Avatar upload error:', err);
      setAvatarPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setErrorMsg(getFriendlyErrorMessage(err, 'Could not process the selected profile picture.'));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleCoverFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !currentUser) return;

    setErrorMsg(null);
    setPhotoStatus(null);
    setUploadingCover(true);

    const localPreviewUrl = URL.createObjectURL(file);
    setCoverPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return localPreviewUrl;
    });
    setCoverImgFailed(false);

    try {
      const processedUrl = await uploadProfileImage(currentUser.uid, 'cover', file);
      setCoverUrl(processedUrl);
      setCoverPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setPhotoStatus('Cover photo ready — click Save Changes to apply.');
    } catch (err) {
      console.error('Cover upload error:', err);
      setCoverPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setErrorMsg(getFriendlyErrorMessage(err, 'Could not process the selected cover photo.'));
    } finally {
      setUploadingCover(false);
    }
  };

  const handleRemoveCover = () => {
    setCoverPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setCoverUrl('');
    setCoverImgFailed(false);
    setPhotoStatus('Cover photo cleared — click Save Changes to apply.');
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadingAvatar || uploadingCover) return;

    const cleanName = fullName.trim();
    const cleanUsername = username.toLowerCase().replace(/[^a-z0-9_.]/g, '');

    if (!cleanName) {
      setErrorMsg('Full name cannot be empty.');
      return;
    }
    if (cleanName.length > 100) {
      setErrorMsg('Full name must be 100 characters or fewer.');
      return;
    }
    if (cleanUsername.length < 3 || cleanUsername.length > 50) {
      setErrorMsg('Username must be 3–50 characters (letters, numbers, underscore, or dot).');
      return;
    }

    setErrorMsg(null);
    setLoading(true);
    try {
      await updateProfileData({
        fullName: cleanName,
        username: cleanUsername,
        bio: bio.trim(),
        location: location.trim(),
        phoneNumber: phoneNumber.trim(),
        photoURL: avatarUrl || fallbackAvatar,
        coverURL: coverUrl,
      });
      onClose();
    } catch (err) {
      console.error('Failed to update profile:', err);
      setErrorMsg(getFriendlyErrorMessage(err, 'Failed to save profile changes. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const isBusy = loading || uploadingAvatar || uploadingCover;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-950/80 backdrop-blur-md">
      <div className="w-full max-w-lg bg-white dark:bg-gray-800 rounded-3xl p-6 shadow-2xl border border-gray-100 dark:border-gray-700 relative max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-gray-100 dark:border-gray-700">
          <h3 className="font-bold text-base text-gray-900 dark:text-white">Edit Profile</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit profile modal"
            className="w-9 h-9 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {photoStatus && !errorMsg && (
          <div className="mt-4 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{photoStatus}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Cover & Avatar Pickers */}
          <div className="relative">
            {/* Cover Photo */}
            <div className="w-full h-36 rounded-2xl overflow-hidden bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 relative">
              {displayedCover && (
                <img
                  src={displayedCover}
                  alt="Cover preview"
                  referrerPolicy="no-referrer"
                  onError={() => setCoverImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              )}

              {uploadingCover && (
                <div className="absolute inset-0 bg-black/55 backdrop-blur-xs flex flex-col items-center justify-center gap-1.5 text-white">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span className="text-xs font-semibold">Processing cover...</span>
                </div>
              )}

              <input
                type="file"
                ref={coverInputRef}
                accept="image/*"
                onChange={handleCoverFile}
                className="hidden"
              />

              <div className="absolute right-3 bottom-3 flex items-center gap-2">
                {displayedCover && !uploadingCover && (
                  <button
                    type="button"
                    onClick={handleRemoveCover}
                    title="Remove cover photo"
                    aria-label="Remove cover photo"
                    className="h-9 px-2.5 bg-black/60 hover:bg-rose-600/90 text-white text-xs font-semibold rounded-xl backdrop-blur-sm flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  disabled={uploadingCover}
                  onClick={() => coverInputRef.current?.click()}
                  className="h-9 px-3 bg-black/65 hover:bg-black/85 disabled:opacity-60 text-white text-xs font-semibold rounded-xl backdrop-blur-sm flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {uploadingCover ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                  <span>{uploadingCover ? 'Uploading...' : 'Change Cover'}</span>
                </button>
              </div>
            </div>

            {/* Avatar Photo */}
            <div className="absolute -bottom-9 left-5">
              <div className="relative">
                <div className="w-22 h-22 rounded-full overflow-hidden border-4 border-white dark:border-gray-800 shadow-md bg-gray-100 dark:bg-gray-700 relative">
                  <img
                    src={displayedAvatar}
                    alt="Avatar preview"
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                  {uploadingAvatar && (
                    <div className="absolute inset-0 bg-black/55 flex items-center justify-center text-white">
                      <Loader2 className="w-5 h-5 animate-spin" />
                    </div>
                  )}
                </div>
                <input
                  type="file"
                  ref={avatarInputRef}
                  accept="image/*"
                  onChange={handleAvatarFile}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={() => avatarInputRef.current?.click()}
                  className="absolute -bottom-0.5 -right-0.5 w-8 h-8 flex items-center justify-center bg-indigo-600 text-white rounded-full hover:bg-indigo-700 disabled:opacity-60 shadow-md border-2 border-white dark:border-gray-800 transition-colors cursor-pointer"
                  title="Change Profile Picture"
                  aria-label="Change Profile Picture"
                >
                  {uploadingAvatar ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="pt-10 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-700/60 border border-gray-200 dark:border-gray-600 rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Username
              </label>
              <input
                type="text"
                required
                maxLength={50}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-700/60 border border-gray-200 dark:border-gray-600 rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Bio
              </label>
              <textarea
                rows={3}
                maxLength={500}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full px-3.5 py-2 bg-gray-50 dark:bg-gray-700/60 border border-gray-200 dark:border-gray-600 rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500 resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Location
              </label>
              <input
                type="text"
                maxLength={120}
                placeholder="e.g. Kathmandu, Nepal"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-700/60 border border-gray-200 dark:border-gray-600 rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                maxLength={30}
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-700/60 border border-gray-200 dark:border-gray-600 rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-gray-100 dark:border-gray-700">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2.5 text-xs font-semibold rounded-xl text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isBusy}
              className="px-6 py-2.5 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 transition-colors flex items-center gap-2 cursor-pointer"
            >
              {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {uploadingAvatar || uploadingCover
                  ? 'Processing Photo...'
                  : loading
                  ? 'Saving...'
                  : 'Save Changes'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
