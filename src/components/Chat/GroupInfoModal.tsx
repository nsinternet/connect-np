import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Users,
  UserPlus,
  UserMinus,
  Shield,
  ShieldOff,
  LogOut,
  Search,
  Check,
  Edit2,
  Camera,
  MessageCircle,
  AlertCircle,
  Download,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  addGroupMembers,
  removeGroupMember,
  toggleGroupAdmin,
  leaveGroupChat,
  updateGroupDetails,
} from '../../services/chatService';
import { listAvailableUsers } from '../../services/userService';
import { uploadMediaFile } from '../../services/storageService';
import { Chat, UserProfile } from '../../types';
import { PurpleTickBadge } from '../Verification/PurpleTickBadge';
import { HighlightText } from './HighlightText';

interface GroupInfoModalProps {
  chat: Chat;
  onClose: () => void;
  onLeaveGroup: () => void;
  onDirectMessageUser: (targetUser: UserProfile) => void;
  onSearchMemberMessages?: (member: UserProfile) => void;
  onExportChat?: () => void;
}

export const GroupInfoModal: React.FC<GroupInfoModalProps> = ({
  chat,
  onClose,
  onLeaveGroup,
  onDirectMessageUser,
  onSearchMemberMessages,
  onExportChat,
}) => {
  const { currentUser, userProfile } = useAuth();

  // Edit group info state
  const [isEditingInfo, setIsEditingInfo] = useState(false);
  const [editName, setEditName] = useState(chat.name || '');
  const [editDescription, setEditDescription] = useState(chat.description || '');
  const [savingInfo, setSavingInfo] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Add members & existing member search state
  const [showAddMembers, setShowAddMembers] = useState(false);
  const [existingMemberSearch, setExistingMemberSearch] = useState('');
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedToAdd, setSelectedToAdd] = useState<UserProfile[]>([]);
  const [addingMembers, setAddingMembers] = useState(false);

  // Action & confirmation states
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setEditName(chat.name || '');
    setEditDescription(chat.description || '');
  }, [chat.name, chat.description]);

  useEffect(() => {
    if (!showAddMembers) return;
    let active = true;
    setLoadingUsers(true);
    listAvailableUsers(80)
      .then((users) => {
        if (!active) return;
        setAllUsers(users);
      })
      .finally(() => {
        if (active) setLoadingUsers(false);
      });
    return () => {
      active = false;
    };
  }, [showAddMembers]);

  const currentUid = currentUser?.uid || '';
  const actorName = userProfile?.fullName || userProfile?.username || currentUser?.displayName || 'Member';
  const adminIds = chat.adminIds || [];
  const isCurrentUserAdmin = Boolean(
    adminIds.includes(currentUid) || chat.createdBy === currentUid
  );

  const participantSet = new Set(chat.participantIds || []);
  const members: UserProfile[] = chat.participants || [];

  // Filter existing group members by name, username, email, or role
  const filteredMembers = members.filter((member) => {
    const q = existingMemberSearch.trim().toLowerCase();
    if (!q) return true;
    const isCreator = member.uid === chat.createdBy;
    const isGroupAdmin = adminIds.includes(member.uid) || isCreator;
    const roleText = isCreator ? 'creator admin' : isGroupAdmin ? 'admin' : 'member';
    return (
      member.fullName?.toLowerCase().includes(q) ||
      member.username?.toLowerCase().includes(q) ||
      member.email?.toLowerCase().includes(q) ||
      roleText.includes(q)
    );
  });

  // Users eligible to be added
  const eligibleUsers = allUsers.filter((u) => {
    if (participantSet.has(u.uid)) return false;
    if (!memberSearch.trim()) return true;
    const q = memberSearch.trim().toLowerCase();
    return (
      u.fullName?.toLowerCase().includes(q) ||
      u.username?.toLowerCase().includes(q) ||
      u.email?.toLowerCase().includes(q)
    );
  });

  const selectedAddIds = new Set(selectedToAdd.map((u) => u.uid));

  const toggleSelectAdd = (user: UserProfile) => {
    setSelectedToAdd((prev) =>
      prev.some((u) => u.uid === user.uid)
        ? prev.filter((u) => u.uid !== user.uid)
        : [...prev, user]
    );
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !editName.trim()) return;
    setSavingInfo(true);
    setError(null);
    try {
      await updateGroupDetails({
        chatId: chat.id,
        actorId: currentUser.uid,
        actorName,
        name: editName.trim(),
        description: editDescription.trim(),
      });
      setIsEditingInfo(false);
    } catch (err: any) {
      setError(err?.message || 'Failed to update group details.');
    } finally {
      setSavingInfo(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentUser) return;
    setUploadingPhoto(true);
    setError(null);
    try {
      const path = `groups/${chat.id}/${Date.now()}_${file.name}`;
      const url = await uploadMediaFile(path, file);
      await updateGroupDetails({
        chatId: chat.id,
        actorId: currentUser.uid,
        actorName,
        photoURL: url,
      });
    } catch (err: any) {
      setError(err?.message || 'Failed to update group photo.');
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleAddMembersSubmit = async () => {
    if (!currentUser || selectedToAdd.length === 0) return;
    setAddingMembers(true);
    setError(null);
    try {
      await addGroupMembers({
        chatId: chat.id,
        groupName: chat.name || 'Group Chat',
        actorId: currentUser.uid,
        actorName,
        actorPhotoURL: userProfile?.photoURL || currentUser.photoURL || '',
        membersToAdd: selectedToAdd,
      });
      setSelectedToAdd([]);
      setMemberSearch('');
      setShowAddMembers(false);
    } catch (err: any) {
      setError(err?.message || 'Could not add members to group.');
    } finally {
      setAddingMembers(false);
    }
  };

  const handleToggleAdmin = async (member: UserProfile) => {
    setBusyUid(member.uid);
    setError(null);
    try {
      const memberIsAdmin = adminIds.includes(member.uid);
      await toggleGroupAdmin(chat.id, member.uid, memberIsAdmin);
    } catch (err: any) {
      setError(err?.message || 'Failed to update admin role.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleRemoveMember = async (member: UserProfile) => {
    if (!currentUser) return;
    setBusyUid(member.uid);
    setError(null);
    try {
      await removeGroupMember({
        chatId: chat.id,
        actorId: currentUser.uid,
        actorName,
        targetUserId: member.uid,
        targetUserName: member.fullName || member.username,
      });
    } catch (err: any) {
      setError(err?.message || 'Failed to remove member.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleConfirmLeave = async () => {
    if (!currentUser) return;
    setLeaving(true);
    setError(null);
    try {
      await leaveGroupChat(chat.id, currentUser.uid, actorName);
      onLeaveGroup();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to leave group.');
      setLeaving(false);
    }
  };

  const groupPhoto =
    chat.photoURL ||
    `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(chat.name || 'group')}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-950/75 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-lg bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-200 dark:border-gray-800 overflow-hidden my-6 flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-base font-bold text-gray-900 dark:text-white">Group Info</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
            aria-label="Close group info"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Group Identity Section */}
          <div className="flex items-start gap-4">
            <div className="relative shrink-0">
              <img
                src={groupPhoto}
                alt={chat.name || 'Group'}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-2xl object-cover border border-gray-200 dark:border-gray-700"
              />
              {isCurrentUserAdmin && (
                <>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    disabled={uploadingPhoto}
                    className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center shadow-md cursor-pointer disabled:opacity-50"
                    title="Change group photo"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>

            {isEditingInfo ? (
              <form onSubmit={handleSaveDetails} className="flex-1 space-y-2.5">
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Group name"
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm font-semibold text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
                <input
                  type="text"
                  maxLength={500}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Add a description..."
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingInfo || !editName.trim()}
                    className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {savingInfo ? 'Saving...' : 'Save'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingInfo(false);
                      setEditName(chat.name || '');
                      setEditDescription(chat.description || '');
                    }}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white truncate">
                      {chat.name || 'Group Chat'}
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 tabular-nums">
                      Group · {chat.participantIds.length}{' '}
                      {chat.participantIds.length === 1 ? 'member' : 'members'}
                    </p>
                  </div>
                  {isCurrentUserAdmin && (
                    <button
                      type="button"
                      onClick={() => setIsEditingInfo(true)}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>
                {chat.description && (
                  <p className="text-xs text-gray-600 dark:text-gray-300 mt-2 leading-relaxed">
                    {chat.description}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Add Members Section */}
          <div className="border-t border-gray-100 dark:border-gray-800 pt-5">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-bold text-gray-900 dark:text-white tabular-nums">
                Members ({members.length || chat.participantIds.length})
              </h4>
              <button
                type="button"
                onClick={() => {
                  setShowAddMembers(!showAddMembers);
                  setSelectedToAdd([]);
                  setMemberSearch('');
                }}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{showAddMembers ? 'Close Picker' : 'Add Members'}</span>
              </button>
            </div>

            {showAddMembers && (
              <div className="mb-4 p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 space-y-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search people to add to this group..."
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="max-h-44 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900">
                  {loadingUsers ? (
                    <div className="p-4 text-center text-xs text-gray-400">Loading people...</div>
                  ) : eligibleUsers.length > 0 ? (
                    eligibleUsers.map((user) => {
                      const isSelected = selectedAddIds.has(user.uid);
                      return (
                        <button
                          key={user.uid}
                          type="button"
                          onClick={() => toggleSelectAdd(user)}
                          className={`w-full min-h-[48px] px-3 py-2 flex items-center justify-between text-left transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                              : 'hover:bg-gray-50 dark:hover:bg-gray-800/50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={
                                user.photoURL ||
                                `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(user.username)}`
                              }
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded-full object-cover"
                            />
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
                            className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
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
                    <div className="p-4 text-center text-xs text-gray-400">
                      Everyone available is already in this group.
                    </div>
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={addingMembers || selectedToAdd.length === 0}
                    onClick={handleAddMembersSubmit}
                    className="min-h-[38px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {addingMembers
                      ? 'Adding...'
                      : `Add ${selectedToAdd.length || ''} ${selectedToAdd.length === 1 ? 'Member' : 'Members'}`}
                  </button>
                </div>
              </div>
            )}

            {/* Search Existing Members */}
            <div className="mb-3 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="Find members by name, @username, or role..."
                value={existingMemberSearch}
                onChange={(e) => setExistingMemberSearch(e.target.value)}
                className="w-full min-h-[40px] pl-9 pr-9 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-indigo-500"
              />
              {existingMemberSearch && (
                <button
                  type="button"
                  onClick={() => setExistingMemberSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                  aria-label="Clear member search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {existingMemberSearch.trim() && (
              <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-2 tabular-nums">
                Showing {filteredMembers.length} of {members.length}{' '}
                {members.length === 1 ? 'member' : 'members'}
              </p>
            )}

            {/* Current Members List */}
            <div className="divide-y divide-gray-100 dark:divide-gray-800">
              {filteredMembers.length > 0 ? (
                filteredMembers.map((member) => {
                  const isSelf = member.uid === currentUid;
                  const isCreator = member.uid === chat.createdBy;
                  const isGroupAdmin = adminIds.includes(member.uid) || isCreator;
                  const roleLabel = isCreator
                    ? 'Creator · Admin'
                    : isGroupAdmin
                    ? 'Admin'
                    : 'Member';

                  return (
                    <div
                      key={member.uid}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative shrink-0">
                          <img
                            src={
                              member.photoURL ||
                              `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(member.username)}`
                            }
                            alt={member.fullName}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-full object-cover border border-gray-200 dark:border-gray-700"
                          />
                          {member.status === 'online' && (
                            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white dark:border-gray-900" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                              <HighlightText
                                text={member.fullName || member.username}
                                query={existingMemberSearch}
                              />
                              {isSelf ? ' (You)' : ''}
                            </p>
                            {member.isVerified && <PurpleTickBadge size="xs" />}
                          </div>
                          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                            @
                            <HighlightText
                              text={member.username}
                              query={existingMemberSearch}
                            />{' '}
                            · {roleLabel}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {onSearchMemberMessages && (
                          <button
                            type="button"
                            onClick={() => {
                              onSearchMemberMessages(member);
                              onClose();
                            }}
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors cursor-pointer"
                            title={`Search messages from ${member.fullName || member.username}`}
                          >
                            <Search className="w-4 h-4" />
                          </button>
                        )}

                        {!isSelf && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onDirectMessageUser(member);
                                onClose();
                              }}
                              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors cursor-pointer"
                              title={`Message ${member.fullName}`}
                            >
                              <MessageCircle className="w-4 h-4" />
                            </button>

                            {isCurrentUserAdmin && !isCreator && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyUid === member.uid}
                                  onClick={() => handleToggleAdmin(member)}
                                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-gray-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors disabled:opacity-50 cursor-pointer"
                                  title={isGroupAdmin ? 'Remove Admin' : 'Make Group Admin'}
                                >
                                  {isGroupAdmin ? (
                                    <ShieldOff className="w-4 h-4" />
                                  ) : (
                                    <Shield className="w-4 h-4" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={busyUid === member.uid}
                                  onClick={() => handleRemoveMember(member)}
                                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-gray-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors disabled:opacity-50 cursor-pointer"
                                  title={`Remove ${member.fullName} from group`}
                                >
                                  <UserMinus className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-6 text-center text-xs text-gray-500 dark:text-gray-400">
                  No members found matching &ldquo;{existingMemberSearch}&rdquo;.
                </div>
              )}
            </div>
          </div>

          {/* Export & Leave Group Footer */}
          <div className="border-t border-gray-100 dark:border-gray-800 pt-4 space-y-2">
            {onExportChat && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onExportChat();
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Export Chat Log (.TXT / .JSON)</span>
              </button>
            )}

            {confirmLeave ? (
              <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs font-medium text-rose-800 dark:text-rose-200">
                  Leave &ldquo;{chat.name}&rdquo;? You will stop receiving messages from this group.
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmLeave(false)}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-white/70 dark:hover:bg-gray-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={leaving}
                    onClick={handleConfirmLeave}
                    className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {leaving ? 'Leaving...' : 'Confirm Leave'}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmLeave(true)}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Leave Group</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
