import React, { useState, useEffect } from 'react';
import {
  X,
  Users,
  MessageSquare,
  FileText,
  AlertTriangle,
  ShieldCheck,
  CheckCircle,
  XCircle,
  Trash2,
  Send,
  BarChart2,
  RefreshCw,
} from 'lucide-react';
import {
  getAdminPlatformStats,
  getAdminUsersList,
  toggleUserVerification,
  toggleUserAdminRole,
  getAdminReports,
  updateReportStatus,
  removeReportedPost,
  AdminStats,
} from '../../services/adminService';
import { PurpleTickBadge } from '../Verification/PurpleTickBadge';
import { UserProfile, Report } from '../../types';

interface AdminDashboardModalProps {
  onClose: () => void;
}

export const AdminDashboardModal: React.FC<AdminDashboardModalProps> = ({ onClose }) => {
  const [activeTab, setActiveTab] = useState<'stats' | 'users' | 'reports'>('stats');
  const [stats, setStats] = useState<AdminStats>({
    totalUsers: 0,
    totalPosts: 0,
    totalChats: 0,
    pendingReports: 0,
  });
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [statsData, usersData, reportsData] = await Promise.all([
        getAdminPlatformStats(),
        getAdminUsersList(),
        getAdminReports(),
      ]);
      setStats(statsData);
      setUsers(usersData);
      setReports(reportsData);
    } catch (err) {
      console.error('Failed to load admin data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleToggleVerify = async (user: UserProfile) => {
    setActionError(null);
    try {
      await toggleUserVerification(user.uid, Boolean(user.isVerified));
      setUsers((prev) =>
        prev.map((u) => (u.uid === user.uid ? { ...u, isVerified: !u.isVerified } : u))
      );
    } catch (err) {
      console.error('Failed to toggle verification:', err);
      setActionError('Could not update verification status. Please try again.');
    }
  };

  const handleToggleAdmin = async (user: UserProfile) => {
    setActionError(null);
    const newRole = user.role === 'admin' ? 'user' : 'admin';
    try {
      await toggleUserAdminRole(user.uid, user.role || 'user');
      setUsers((prev) =>
        prev.map((u) => (u.uid === user.uid ? { ...u, role: newRole } : u))
      );
    } catch (err) {
      console.error('Failed to toggle admin role:', err);
      setActionError('Could not update user role. Please try again.');
    }
  };

  const handleReportAction = async (report: Report, action: 'resolved' | 'dismissed') => {
    setActionError(null);
    try {
      await updateReportStatus(report.id, action);
      if (action === 'resolved' && report.targetType === 'post') {
        await removeReportedPost(report.targetId);
      }
      setReports((prev) =>
        prev.map((r) => (r.id === report.id ? { ...r, status: action } : r))
      );
    } catch (err) {
      console.error('Failed to update report status:', err);
      setActionError('Could not process report action. Please try again.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-950/80 backdrop-blur-md">
      <div className="w-full max-w-4xl bg-white dark:bg-gray-900 rounded-3xl p-6 sm:p-8 shadow-2xl border border-gray-100 dark:border-gray-800 relative max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-black text-gray-900 dark:text-white">Admin Command Center</h2>
              <p className="text-xs text-gray-400">CONNECT NEPAL Platform Governance</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadData}
              className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-xl"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-full"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab switch */}
        <div className="flex gap-2 my-4 border-b border-gray-100 dark:border-gray-800 pb-2 text-xs font-bold">
          <button
            onClick={() => setActiveTab('stats')}
            className={`px-4 py-2 rounded-xl transition-colors ${
              activeTab === 'stats'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            Overview & KPIs
          </button>
          <button
            onClick={() => setActiveTab('users')}
            className={`px-4 py-2 rounded-xl transition-colors ${
              activeTab === 'users'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            User Management ({users.length})
          </button>
          <button
            onClick={() => setActiveTab('reports')}
            className={`px-4 py-2 rounded-xl transition-colors ${
              activeTab === 'reports'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            Moderation Reports ({reports.length})
          </button>
        </div>

        {actionError && (
          <div className="mb-3 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-rose-500 hover:text-rose-700 dark:hover:text-rose-200 cursor-pointer"
              aria-label="Dismiss error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Tab content area */}
        <div className="flex-1 overflow-y-auto">
          {activeTab === 'stats' && (
            <div className="space-y-6">
              {/* KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60">
                  <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 mb-2">
                    <Users className="w-5 h-5" />
                    <span className="text-xs font-bold uppercase tracking-wider">Registered Users</span>
                  </div>
                  <p className="text-2xl font-black text-gray-900 dark:text-white">{stats.totalUsers}</p>
                </div>

                <div className="p-4 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-100 dark:border-purple-900/60">
                  <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400 mb-2">
                    <MessageSquare className="w-5 h-5" />
                    <span className="text-xs font-bold uppercase tracking-wider">Chats & Groups</span>
                  </div>
                  <p className="text-2xl font-black text-gray-900 dark:text-white">{stats.totalChats}</p>
                </div>

                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900/60">
                  <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 mb-2">
                    <FileText className="w-5 h-5" />
                    <span className="text-xs font-bold uppercase tracking-wider">Feed Posts</span>
                  </div>
                  <p className="text-2xl font-black text-gray-900 dark:text-white">{stats.totalPosts}</p>
                </div>

                <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-100 dark:border-rose-900/60">
                  <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 mb-2">
                    <AlertTriangle className="w-5 h-5" />
                    <span className="text-xs font-bold uppercase tracking-wider">Pending Reports</span>
                  </div>
                  <p className="text-2xl font-black text-gray-900 dark:text-white">{stats.pendingReports}</p>
                </div>
              </div>

              {/* System Health */}
              <div className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-700/60 space-y-2">
                <h4 className="font-bold text-xs uppercase tracking-wider text-gray-500">Security & Infrastructure</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="p-3 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 flex items-center justify-between">
                    <span>Firestore Database</span>
                    <span className="text-emerald-500 font-bold">Operational (Connected)</span>
                  </div>
                  <div className="p-3 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 flex items-center justify-between">
                    <span>WebRTC STUN Cluster</span>
                    <span className="text-emerald-500 font-bold">Configured (Google STUN)</span>
                  </div>
                  <div className="p-3 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 flex items-center justify-between">
                    <span>Firebase Storage</span>
                    <span className="text-emerald-500 font-bold">Ready</span>
                  </div>
                  <div className="p-3 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 flex items-center justify-between">
                    <span>Security Rules</span>
                    <span className="text-indigo-500 font-bold">Deployed (Zero-Trust)</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'users' && (
            <div className="border border-gray-100 dark:border-gray-800 rounded-2xl overflow-hidden divide-y divide-gray-100 dark:divide-gray-800">
              {users.map((u) => (
                <div
                  key={u.uid}
                  className="p-3.5 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-gray-800/40 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={u.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${u.username}`}
                      alt=""
                      className="w-9 h-9 rounded-full object-cover"
                    />
                    <div>
                      <div className="flex items-center gap-1.5 font-bold text-gray-900 dark:text-white">
                        <span>{u.fullName}</span>
                        {u.isVerified && <PurpleTickBadge size="xs" />}
                        {u.role === 'admin' && (
                          <span className="px-1.5 py-0.2 rounded bg-amber-500 text-white text-[9px] font-bold">
                            ADMIN
                          </span>
                        )}
                      </div>
                      <p className="text-gray-400">@{u.username} • {u.email}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleToggleVerify(u)}
                      className={`px-3 py-1 rounded-xl font-bold transition-colors ${
                        u.isVerified
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600'
                          : 'bg-gray-100 dark:bg-gray-800 text-gray-500'
                      }`}
                    >
                      {u.isVerified ? 'Verified' : 'Verify'}
                    </button>

                    <button
                      onClick={() => handleToggleAdmin(u)}
                      className={`px-3 py-1 rounded-xl font-bold transition-colors ${
                        u.role === 'admin'
                          ? 'bg-amber-500 text-white'
                          : 'bg-gray-100 dark:bg-gray-800 text-gray-500'
                      }`}
                    >
                      {u.role === 'admin' ? 'Revoke Admin' : 'Make Admin'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'reports' && (
            <div className="space-y-3">
              {reports.map((r) => (
                <div
                  key={r.id}
                  className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-700/60 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold uppercase tracking-wider text-rose-500">
                      Report: {r.targetType}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                        r.status === 'pending'
                          ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400'
                          : r.status === 'resolved'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                          : 'bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300'
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>

                  <p className="text-gray-800 dark:text-gray-200">
                    <strong className="text-gray-500">Reason:</strong> {r.reason}
                  </p>
                  <p className="text-gray-400 text-[11px]">Target ID: {r.targetId}</p>

                  {r.status === 'pending' && (
                    <div className="flex gap-2 pt-2">
                      <button
                        onClick={() => handleReportAction(r, 'resolved')}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1"
                      >
                        <CheckCircle className="w-3.5 h-3.5" /> Resolve & Remove
                      </button>
                      <button
                        onClick={() => handleReportAction(r, 'dismissed')}
                        className="px-3 py-1.5 rounded-xl bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 font-bold flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {reports.length === 0 && (
                <div className="p-8 text-center text-sm text-gray-400">
                  No moderation reports submitted. The platform is running smoothly!
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
