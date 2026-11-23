import React, { useState, useEffect, useRef } from 'react';
import { X, Users, Check, Search, Camera, AlertCircle, UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { createGroupChat } from '../../services/chatService';
import { listAvailableUsers } from '../../services/userService';
import { uploadMediaFile } from '../../services/storageService';
import { UserProfile } from '../../types';
import { PurpleTickBadge } from '../Verification/PurpleTickBadge';

interface NewGroupModalProps {
  onClose: () => void;
  onCreated: (chatId: string) => void;
}

export const NewGroupModal: React.FC<NewGroupModalProps> = ({ onClose, onCreated }) => {
  const { currentUser, userProfile } = useAuth();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [groupPhotoURL, setGroupPhotoURL] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [search, setSearch] = useState('');
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [selectedUsers, setSelectedUsers] = useState<UserProfile[]>([]);

  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    setLoadingUsers(true);
    listAvailableUsers(80)
      .then((users) => {
        if (!active) return;
        setAllUsers(users.filter((u) => u.uid !== currentUser?.uid));
      })
      .finally(() => {
        if (active) setLoadingUsers(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser?.uid]);

  const filteredUsers = allUsers.filter((u) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      u.fullName?.toLowerCase().includes(q) ||
      u.username?.toLowerCase().includes(q) ||
      u.email?.toLowerCase().includes(q)
    );
  });

  const selectedUids = new Set(selectedUsers.map((u) => u.uid));

  const toggleSelectUser = (user: UserProfile) => {
    setSelectedUsers((prev) =>
      prev.some((u) => u.uid === user.uid)
        ? prev.filter((u) => u.uid !== user.uid)
        : [...prev, user]
    );
  };

  const handleGroupPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentUser) return;
    setUploadingPhoto(true);
    setError(null);
    try {
      const path = `groups/${currentUser.uid}/${Date.now()}_${file.name}`;
      const url = await uploadMediaFile(path, file);
      setGroupPhotoURL(url);
    } catch (err: any) {
      setError(err?.message || 'Failed to upload group image.');
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !name.trim()) return;

    setCreating(true);
    setError(null);
    try {
      const chatId = await createGroupChat(
        currentUser.uid,
        name.trim(),
        selectedUsers.map((u) => u.uid),
        description.trim(),
        groupPhotoURL || undefined,
        userProfile?.fullName || userProfile?.username || currentUser.displayName || 'Member',
        userProfile?.photoURL || currentUser.photoURL || ''
      );
      onCreated(chatId);
      onClose();
    } catch (err: any) {
      console.error('Failed to create group:', err);
      setError(err?.message || 'Could not create group chat. Please try again.');
    } finally {
      setCreating(false);
    }
  };

  const previewAvatar =
    groupPhotoURL ||
    `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(name.trim() || 'connect-nepal-group')}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-950/75 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-lg bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-200 dark:border-gray-800 p-6 relative my-6">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">New Group Chat</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Create a shared conversation with multiple members
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
            aria-label="Close create group modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleCreate} className="mt-4 space-y-4">
          {/* Group Avatar + Name */}
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              <img
                src={previewAvatar}
                alt="Group icon preview"
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-2xl object-cover border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800"
              />
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handleGroupPhotoUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                disabled={uploadingPhoto}
                className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center shadow-md cursor-pointer disabled:opacity-50"
                title="Upload group photo"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                  Group Name
                </label>
                <span className="text-[11px] text-gray-400 tabular-nums">{name.length}/100</span>
              </div>
              <input
                type="text"
                required
                maxLength={100}
                placeholder="e.g. Kathmandu Devs, Family, Project Team"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
              Description (Optional)
            </label>
            <input
              type="text"
              maxLength={500}
              placeholder="What is this group about?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* Member Selection */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                <UserPlus className="w-3.5 h-3.5 text-indigo-500" />
                <span>Add Members</span>
              </label>
              <span className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
                You + {selectedUsers.length} {selectedUsers.length === 1 ? 'member' : 'members'}
              </span>
            </div>

            {/* Selected Members Removable Strip */}
            {selectedUsers.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2.5 max-h-24 overflow-y-auto py-1">
                {selectedUsers.map((member) => (
                  <button
                    key={member.uid}
                    type="button"
                    onClick={() => toggleSelectUser(member)}
                    className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-xs font-medium text-indigo-700 dark:text-indigo-200 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-300 transition-colors cursor-pointer"
                    title="Click to remove"
                  >
                    <img
                      src={
                        member.photoURL ||
                        `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(member.username)}`
                      }
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-5 h-5 rounded-full object-cover"
                    />
                    <span className="max-w-[120px] truncate">{member.fullName || member.username}</span>
                    <X className="w-3 h-3 shrink-0" />
                  </button>
                ))}
              </div>
            )}

            {/* Search Input */}
            <div className="relative mb-2">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search people by name or @username..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-indigo-500"
              />
            </div>

            {/* Candidate List */}
            <div className="max-h-52 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950/30">
              {loadingUsers ? (
                <div className="p-6 text-center text-xs text-gray-400">Loading people...</div>
              ) : filteredUsers.length > 0 ? (
                filteredUsers.map((user) => {
                  const isSelected = selectedUids.has(user.uid);
                  return (
                    <button
                      key={user.uid}
                      type="button"
                      onClick={() => toggleSelectUser(user)}
                      className={`w-full min-h-[52px] px-3 py-2.5 flex items-center justify-between text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                          : 'hover:bg-gray-50 dark:hover:bg-gray-800/50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative shrink-0">
                          <img
                            src={
                              user.photoURL ||
                              `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(user.username)}`
                            }
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-full object-cover border border-gray-200 dark:border-gray-700"
                          />
                          {user.status === 'online' && (
                            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white dark:border-gray-900" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <p className="text-xs font-semibold text-gray-900 dark:text-white truncate">
                              {user.fullName || user.username}
                            </p>
                            {user.isVerified && <PurpleTickBadge size="xs" />}
                          </div>
                          <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                            @{user.username}
                          </p>
                        </div>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'border-gray-300 dark:border-gray-600'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5" />}
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="p-6 text-center text-xs text-gray-400">
                  {allUsers.length === 0
                    ? 'No other users registered yet. You can still create the group and add members later.'
                    : `No people matched "${search}".`}
                </div>
              )}
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-gray-100 dark:border-gray-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 text-xs font-semibold rounded-xl text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating || uploadingPhoto || !name.trim()}
              className="min-h-[42px] px-5 py-2 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              {creating
                ? 'Creating Group...'
                : selectedUsers.length > 0
                ? `Create Group (${selectedUsers.length + 1})`
                : 'Create Group'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
