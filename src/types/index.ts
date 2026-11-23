export type BadgeType = 'purple_tick' | 'blue_tick' | 'gold_tick';
export type BadgeTier = 'monthly' | 'yearly' | 'lifetime';
export type PaymentGateway = 'esewa' | 'khalti' | 'mobile_banking';
export type TransactionGateway = PaymentGateway | 'ad_network';

export interface VerificationOrder {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  badgeType: BadgeType;
  badgeTier: BadgeTier;
  amountNPR: number;
  currency: 'NPR';
  paymentGateway: PaymentGateway;
  gatewayAccountOrPhone: string;
  bankName?: string;
  transactionId: string;
  status: 'completed' | 'pending' | 'failed';
  purchasedAt: string;
  expiresAt?: string;
}

export interface NotificationSettings {
  pushEnabled: boolean;
  messages: boolean;
  calls: boolean;
  stories: boolean;
}

export interface UserProfile {
  uid: string;
  fullName: string;
  username: string;
  email: string;
  phoneNumber?: string;
  photoURL?: string;
  coverURL?: string;
  bio?: string;
  location?: string;
  status?: 'online' | 'offline' | 'away';
  lastSeen?: string;
  followersCount?: number;
  followingCount?: number;
  isVerified?: boolean;
  verifiedBadgeType?: BadgeType;
  badgeTier?: BadgeTier;
  badgePurchasedAt?: string;
  badgeExpiresAt?: string;
  verificationPaymentMethod?: PaymentGateway;
  verificationTxnId?: string;
  role?: 'user' | 'admin';
  blockedUserIds?: string[];
  fcmToken?: string;
  fcmTokens?: string[];
  notificationSettings?: NotificationSettings;
  monetizationEnabled?: boolean;
  adsEnabled?: boolean;
  monetizationTier?: 'starter' | 'rising' | 'partner';
  payoutMethod?: PaymentGateway;
  payoutAccount?: string;
  payoutAccountName?: string;
  newsTopics?: string[];
  newsCity?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Chat {
  id: string;
  type: 'direct' | 'group';
  participantIds: string[];
  participants?: UserProfile[];
  name?: string;
  description?: string;
  photoURL?: string;
  createdBy?: string;
  adminIds?: string[];
  lastMessage?: {
    text: string;
    senderId: string;
    senderName: string;
    timestamp: string;
    type: 'text' | 'image' | 'video' | 'audio' | 'file' | 'system';
    isRead?: boolean;
    readBy?: string[];
  };
  lastMessageTimestamp?: string;
  pinnedMessageId?: string;
  archivedFor?: string[];
  mutedFor?: string[];
  typingUsers?: { [uid: string]: boolean };
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  chatId: string;
  senderId: string;
  senderName: string;
  senderPhotoURL?: string;
  content: string;
  type: 'text' | 'image' | 'video' | 'audio' | 'file' | 'system';
  mediaUrl?: string;
  fileName?: string;
  fileSize?: number;
  duration?: number;
  replyTo?: {
    id: string;
    senderName: string;
    content: string;
    type: string;
  } | null;
  reactions?: { [emoji: string]: string[] }; // emoji -> array of user UIDs
  isRead?: boolean;
  readAt?: string;
  readBy?: string[];
  deliveredTo?: string[];
  isEdited?: boolean;
  isDeleted?: boolean;
  isPinned?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface Story {
  id: string;
  authorId: string;
  authorName: string;
  authorPhotoURL?: string;
  type: 'image' | 'video' | 'text';
  mediaUrl?: string;
  textContent?: string;
  backgroundColor?: string;
  caption?: string;
  viewers?: string[];
  reactions?: { [emoji: string]: string[] };
  expiresAt: string;
  createdAt: string;
}

export interface Post {
  id: string;
  authorId: string;
  authorName: string;
  authorPhotoURL?: string;
  caption: string;
  mediaUrls?: string[];
  mediaType?: 'image' | 'video' | 'text';
  hashtags?: string[];
  likesCount: number;
  likedBy?: string[];
  commentsCount: number;
  savedBy?: string[];
  isBoosted?: boolean;
  boostBudgetNPR?: number;
  boostedUntil?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Comment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorPhotoURL?: string;
  content: string;
  parentId?: string;
  likesCount?: number;
  createdAt: string;
}

export interface CallSession {
  id: string;
  callerId: string;
  callerName: string;
  callerPhotoURL?: string;
  receiverId: string;
  receiverName: string;
  receiverPhotoURL?: string;
  isGroup?: boolean;
  participantIds?: string[];
  type: 'audio' | 'video';
  status: 'ringing' | 'accepted' | 'rejected' | 'ended' | 'missed';
  duration?: number;
  offer?: any;
  answer?: any;
  iceCandidates?: any[];
  startedAt?: string;
  endedAt?: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  senderId?: string;
  senderName?: string;
  senderPhotoURL?: string;
  type: 'message' | 'call' | 'missed_call' | 'friend_request' | 'follower' | 'like' | 'comment' | 'story_reaction';
  title: string;
  body: string;
  link?: string;
  isRead: boolean;
  createdAt: string;
}

export interface FriendRequest {
  id: string;
  fromUserId: string;
  fromUserName: string;
  fromUserUsername?: string;
  fromUserPhoto?: string;
  toUserId: string;
  toUserName?: string;
  toUserUsername?: string;
  toUserPhoto?: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
  updatedAt?: string;
}

export interface Report {
  id: string;
  reporterId: string;
  reporterName?: string;
  targetType: 'user' | 'post' | 'message';
  targetId: string;
  reason: string;
  status: 'pending' | 'resolved' | 'dismissed';
  resolutionNotes?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface CalendarEvent {
  id: string;
  userId: string;
  bsYear: number;
  bsMonth: number; // 1-12 (1=Baisakh ... 12=Chaitra)
  bsDay: number;
  adDate: string; // YYYY-MM-DD
  title: string;
  description?: string;
  category: 'personal' | 'birthday' | 'festival' | 'meeting' | 'reminder';
  reminderTime?: string;
  createdAt: string;
}

export interface CreatorTransaction {
  id: string;
  type: 'tip' | 'post_boost' | 'creator_bonus' | 'ad_reward' | 'ad_campaign';
  fromUserId: string;
  fromUserName: string;
  fromUserPhoto?: string;
  toUserId: string;
  toUserName: string;
  postId?: string;
  giftId?: string;
  giftLabel?: string;
  amountNPR: number;
  currency: 'NPR';
  paymentGateway: TransactionGateway;
  transactionId: string;
  message?: string;
  status: 'completed';
  createdAt: string;
}

export interface AdCampaign {
  id: string;
  ownerId: string;
  advertiserName: string;
  headline: string;
  description: string;
  ctaLabel: string;
  targetUrl?: string;
  placement: 'feed' | 'banner' | 'rewarded';
  creativeTheme: 'tourism' | 'coffee' | 'fintech' | 'custom';
  imageUrl?: string;
  budgetNPR: number;
  rewardPerViewNPR: number;
  impressionsCount: number;
  clicksCount: number;
  status: 'active' | 'paused' | 'completed';
  paymentGateway: PaymentGateway;
  transactionId: string;
  isHousePartner?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface PayoutRequest {
  id: string;
  userId: string;
  userName: string;
  amountNPR: number;
  currency: 'NPR';
  paymentGateway: PaymentGateway;
  accountNumber: string;
  accountName: string;
  status: 'pending' | 'processing' | 'paid' | 'rejected';
  createdAt: string;
  updatedAt?: string;
}

export interface NewsGroundingSource {
  title: string;
  url: string;
  domain: string;
}

export interface NewsArticle {
  id: string;
  headline: string;
  summary: string;
  category: string;
  location: string;
  publishedTime: string;
  sourceName: string;
  sourceUrl?: string;
  imageUrl?: string;
  highlights?: string;
}

export interface NepalNewsResponse {
  articles: NewsArticle[];
  sources: NewsGroundingSource[];
  searchQueries: string[];
  fetchedAt: string;
  city: string;
  topics: string[];
  query: string;
  cached?: boolean;
}

export interface LiveLocationShare {
  userId: string;
  userName: string;
  username: string;
  userPhotoURL?: string;
  lat: number;
  lng: number;
  accuracy?: number;
  speed?: number;
  heading?: number;
  isSharing: boolean;
  statusNote?: string;
  sharedWithIds: string[];
  expiresAt?: string;
  startedAt: string;
  updatedAt: string;
}

export type LibraryBookCategory =
  | 'literature'
  | 'exam_prep'
  | 'lok_sewa'
  | 'history'
  | 'technology'
  | 'science'
  | 'business'
  | 'language';

export type LibraryCoverStyle =
  | 'indigo'
  | 'crimson'
  | 'emerald'
  | 'amber'
  | 'slate'
  | 'royal';

export interface LibraryBookChapter {
  title: string;
  content: string;
}

export interface LibraryBook {
  id: string;
  title: string;
  subtitle?: string;
  authorName: string;
  uploaderId: string;
  uploaderName: string;
  category: LibraryBookCategory;
  language: 'English' | 'Nepali' | 'Bilingual';
  description: string;
  coverStyle: LibraryCoverStyle;
  coverImageUrl?: string;
  resourceUrl?: string;
  chapters: LibraryBookChapter[];
  readTimeMinutes: number;
  readsCount: number;
  likesCount: number;
  likedBy: string[];
  isPublished: boolean;
  isCurated?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface LibraryProgress {
  id: string;
  userId: string;
  bookId: string;
  bookTitle: string;
  currentChapterIndex: number;
  progressPercent: number;
  isBookmarked: boolean;
  personalNote?: string;
  lastReadAt: string;
  createdAt: string;
  updatedAt: string;
}

export type NepalProvince =
  | 'National'
  | 'Bagmati'
  | 'Gandaki'
  | 'Koshi'
  | 'Madhesh'
  | 'Lumbini'
  | 'Karnali'
  | 'Sudurpashchim'
  | 'International';

export interface RadioStation {
  id: string;
  name: string;
  streamUrl: string;
  frequency?: string;
  province: NepalProvince;
  city?: string;
  country: string;
  countryCode: string;
  genre: string;
  language?: string;
  codec?: string;
  bitrate?: number;
  favicon?: string;
  homepage?: string;
  votes?: number;
  isCommunity?: boolean;
  uploaderId?: string;
  uploaderName?: string;
  createdAt?: string;
}

export interface RadioPreferences {
  userId: string;
  favoriteStationIds: string[];
  recentStationIds: string[];
  updatedAt: string;
}

export interface NewsPost {
  id: string;
  headline: string;
  content: string;
  category: string;
  location: string;
  language: 'np' | 'en';
  sourceName: string;
  sourceUrl?: string;
  imageUrl?: string;
  isBreaking: boolean;
  authorId: string;
  authorName: string;
  authorPhotoURL?: string;
  likesCount: number;
  likedBy: string[];
  isPublished: boolean;
  createdAt: string;
  updatedAt?: string;
}

export type TvCategory =
  | 'News'
  | 'General'
  | 'Entertainment'
  | 'Sports'
  | 'Business'
  | 'Music'
  | 'Documentary'
  | 'Spiritual'
  | 'Kids';

export type TvStreamType = 'hls' | 'youtube' | 'video';

export interface TvChannel {
  id: string;
  name: string;
  streamUrl: string;
  streamType: TvStreamType;
  category: TvCategory;
  country: string;
  countryCode: string;
  language?: string;
  quality?: string;
  logoUrl?: string;
  description?: string;
  isFeatured?: boolean;
  isCommunity?: boolean;
  uploaderId?: string;
  uploaderName?: string;
  isActive?: boolean;
  createdAt?: string;
}

export interface TvPreferences {
  userId: string;
  favoriteChannelIds: string[];
  recentChannelIds: string[];
  updatedAt: string;
}

export type AiChatMode = 'general' | 'nepali' | 'study' | 'coding';

export type AiProviderId =
  | 'auto'
  | 'gemini'
  | 'openai'
  | 'anthropic'
  | 'deepseek'
  | 'other';

export type AiSpeedMode = 'fast' | 'balanced' | 'thinking';

export interface AiProviderStatus {
  id: Exclude<AiProviderId, 'auto'>;
  name: string;
  vendor: string;
  tagline: string;
  configured: boolean;
  via: 'direct' | 'openrouter' | 'none';
  requiredSecrets: string[];
  supportsVision: boolean;
  supportsWebSearch: boolean;
  supportsThinking: boolean;
  models: {
    fast: string;
    balanced: string;
    thinking: string;
  };
}

export type AiImageAspectRatio = '1:1' | '16:9' | '9:16' | '4:3' | '3:4';

export type AiImageStyle =
  | 'illustration'
  | 'nepali_heritage'
  | 'cinematic_poster'
  | 'minimal_logo'
  | 'isometric_3d'
  | 'watercolor'
  | 'neon_cyberpunk'
  | 'infographic';

export interface AiGeneratedImage {
  id: string;
  prompt: string;
  title: string;
  caption: string;
  style: AiImageStyle;
  aspectRatio: AiImageAspectRatio;
  width: number;
  height: number;
  svgDataUrl: string;
  createdAt: string;
  latencyMs?: number;
}

export interface AiChatSource {
  title: string;
  url: string;
  domain: string;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  thinking?: string;
  provider?: string;
  modelLabel?: string;
  latencyMs?: number;
  createdAt: string;
  sources?: AiChatSource[];
  hasImage?: boolean;
  imageName?: string;
  generatedImage?: AiGeneratedImage;
}

export interface AiChatSession {
  id: string;
  userId: string;
  title: string;
  mode: AiChatMode;
  messages: AiChatMessage[];
  createdAt: string;
  updatedAt: string;
}






