import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
  useAdvancedMarkerRef,
  useMap,
  useApiLoadingStatus,
  APILoadingStatus,
} from '@vis.gl/react-google-maps';
import {
  MapPin,
  Navigation,
  Radio,
  Square,
  Users,
  Clock,
  Crosshair,
  MessageSquare,
  ExternalLink,
  Search,
  Check,
  AlertCircle,
  ShieldCheck,
  BellRing,
  Maximize2,
  Compass,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { listAvailableUsers } from '../../services/userService';
import { subscribeToFriendRequests } from '../../services/friendService';
import {
  SHARE_DURATIONS,
  calculateDistanceMeters,
  formatDistance,
  formatLocationUpdatedAgo,
  isLocationShareExpired,
  notifyLocationShared,
  publishLiveLocation,
  requestFriendLocationShare,
  stopLiveLocation,
  subscribeToMyLiveLocation,
  subscribeToSharedWithMeLocations,
} from '../../services/locationService';
import { LiveLocationShare, UserProfile } from '../../types';
import { apiUrl, isJsonResponse } from '../../utils/api';

// Default initial viewport centered on Kathmandu Valley, Nepal
const NEPAL_DEFAULT_CENTER = { lat: 27.7172, lng: 85.324 };

interface LiveLocationViewProps {
  preselectedRecipientId?: string | null;
  onSelectUserToChat?: (user: UserProfile) => void;
  onOpenUserProfile?: (userId: string) => void;
}

interface TrackedPersonMarkerProps {
  share: LiveLocationShare;
  isSelected: boolean;
  myCoords: { lat: number; lng: number } | null;
  onSelect: (userId: string) => void;
  onCloseInfo: () => void;
  onMessage?: (userId: string) => void;
  onViewProfile?: (userId: string) => void;
}

const TrackedPersonMarker: React.FC<TrackedPersonMarkerProps> = ({
  share,
  isSelected,
  myCoords,
  onSelect,
  onCloseInfo,
  onMessage,
  onViewProfile,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const distanceLabel = myCoords
    ? formatDistance(calculateDistanceMeters(myCoords.lat, myCoords.lng, share.lat, share.lng))
    : '';
  const speedKmh =
    typeof share.speed === 'number' && share.speed > 0.3
      ? `${Math.round(share.speed * 3.6)} km/h`
      : null;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: share.lat, lng: share.lng }}
        title={`${share.userName} · Live Location`}
        zIndex={isSelected ? 50 : 20}
        onClick={() => onSelect(share.userId)}
      >
        <div className="flex flex-col items-center cursor-pointer select-none group">
          <div
            className={`relative rounded-full p-0.5 shadow-lg transition-transform ${
              isSelected
                ? 'bg-[#DC143C] scale-110 ring-4 ring-rose-500/35'
                : 'bg-emerald-500 group-hover:scale-105 ring-2 ring-white'
            }`}
          >
            <img
              src={
                share.userPhotoURL ||
                `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                  share.username || share.userId
                )}`
              }
              alt={share.userName}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover bg-slate-800"
            />
            <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white" />
          </div>
          <div className="mt-1 px-2 py-0.5 rounded-lg bg-slate-900/90 text-white text-[11px] font-bold shadow-md whitespace-nowrap max-w-[140px] truncate">
            {share.userName.split(' ')[0]}
          </div>
        </div>
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow
          anchor={marker}
          onCloseClick={onCloseInfo}
          maxWidth={270}
        >
          <div className="p-1 text-slate-900 space-y-2 min-w-[210px]">
            <div className="flex items-center gap-2.5">
              <img
                src={
                  share.userPhotoURL ||
                  `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                    share.username || share.userId
                  )}`
                }
                alt={share.userName}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
              />
              <div className="min-w-0">
                <p className="font-bold text-sm text-slate-900 truncate">{share.userName}</p>
                <p className="text-[11px] text-slate-500 truncate">
                  @{share.username} · {formatLocationUpdatedAgo(share.updatedAt)}
                </p>
              </div>
            </div>

            {share.statusNote && (
              <p className="text-xs text-slate-700 bg-slate-100 rounded-lg px-2.5 py-1.5">
                “{share.statusNote}”
              </p>
            )}

            <div className="text-[11px] text-slate-600 space-y-0.5 tabular-nums">
              {distanceLabel && <p className="font-semibold text-[#003893]">{distanceLabel}</p>}
              <p>
                GPS: {share.lat.toFixed(5)}, {share.lng.toFixed(5)}
                {share.accuracy ? ` (±${Math.round(share.accuracy)}m)` : ''}
              </p>
              {speedKmh && <p>Moving at {speedKmh}</p>}
            </div>

            <div className="flex items-center gap-1.5 pt-1">
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${share.lat},${share.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#003893] hover:bg-[#002c73] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap"
              >
                <Navigation className="w-3 h-3" />
                <span>Directions</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              {onMessage && (
                <button
                  type="button"
                  onClick={() => onMessage(share.userId)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold cursor-pointer"
                >
                  Chat
                </button>
              )}
              {onViewProfile && (
                <button
                  type="button"
                  onClick={() => onViewProfile(share.userId)}
                  className="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                >
                  Profile
                </button>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface MapCameraControllerProps {
  focusCoords: { lat: number; lng: number } | null;
  fitPointsTrigger: number;
  allPoints: Array<{ lat: number; lng: number }>;
}

const MapCameraController: React.FC<MapCameraControllerProps> = ({
  focusCoords,
  fitPointsTrigger,
  allPoints,
}) => {
  const map = useMap();

  useEffect(() => {
    if (!map || !focusCoords) return;
    map.panTo(focusCoords);
    const currentZoom = map.getZoom();
    if (!currentZoom || currentZoom < 14) {
      map.setZoom(15);
    }
  }, [map, focusCoords?.lat, focusCoords?.lng]);

  useEffect(() => {
    if (!map || fitPointsTrigger === 0 || allPoints.length === 0) return;
    if (allPoints.length === 1) {
      map.panTo(allPoints[0]);
      map.setZoom(15);
      return;
    }
    let north = -90;
    let south = 90;
    let east = -180;
    let west = 180;
    allPoints.forEach((pt) => {
      if (pt.lat > north) north = pt.lat;
      if (pt.lat < south) south = pt.lat;
      if (pt.lng > east) east = pt.lng;
      if (pt.lng < west) west = pt.lng;
    });
    map.fitBounds({ north, south, east, west }, 72);
  }, [map, fitPointsTrigger]);

  return null;
};

const MapsStatusOverlay: React.FC = () => {
  const status = useApiLoadingStatus();
  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="absolute inset-0 z-20 bg-slate-900/90 text-white flex flex-col items-center justify-center p-6 text-center space-y-2">
        <AlertCircle className="w-8 h-8 text-amber-400" />
        <p className="font-bold text-sm">Google Maps could not authenticate</p>
        <p className="text-xs text-slate-300 max-w-sm">
          Please check your network connection or Google Maps API key permissions.
        </p>
      </div>
    );
  }
  return null;
};

export const LiveLocationView: React.FC<LiveLocationViewProps> = ({
  preselectedRecipientId,
  onSelectUserToChat,
  onOpenUserProfile,
}) => {
  const { currentUser, userProfile } = useAuth();

  // Resolve Google Maps API key from Vite env or server config fallback
  const [mapsApiKey, setMapsApiKey] = useState<string>(
    () => ((import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '').trim()
  );
  const [loadingKey, setLoadingKey] = useState<boolean>(!mapsApiKey);

  useEffect(() => {
    if (mapsApiKey) {
      setLoadingKey(false);
      return;
    }
    let cancelled = false;
    fetch(apiUrl('/api/maps/config'))
      .then((res) => (res.ok && isJsonResponse(res) ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data && typeof data.apiKey === 'string' && data.apiKey.trim()) {
          setMapsApiKey(data.apiKey.trim());
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingKey(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mapsApiKey]);

  // Contacts & friends available to share with
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [friendIds, setFriendIds] = useState<Set<string>>(() => new Set());
  const [contactSearch, setContactSearch] = useState('');

  // Firestore real-time location streams
  const [myServerShare, setMyServerShare] = useState<LiveLocationShare | null>(null);
  const [sharedWithMe, setSharedWithMe] = useState<LiveLocationShare[]>([]);

  // Local sharing controls
  const [selectedRecipients, setSelectedRecipients] = useState<string[]>(() =>
    preselectedRecipientId ? [preselectedRecipientId] : []
  );
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [statusNote, setStatusNote] = useState('');
  const [isTrackingGps, setIsTrackingGps] = useState(false);
  const [myLiveCoords, setMyLiveCoords] = useState<{
    lat: number;
    lng: number;
    accuracy?: number;
    speed?: number | null;
    heading?: number | null;
    updatedAt: string;
  } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [nudgedUserIds, setNudgedUserIds] = useState<Record<string, boolean>>({});

  // Map focus & UI state
  const [selectedTrackedUid, setSelectedTrackedUid] = useState<string | null>(null);
  const [autoFollowUid, setAutoFollowUid] = useState<string | null>(null);
  const [manualFocus, setManualFocus] = useState<{ lat: number; lng: number } | null>(null);
  const [fitPointsTrigger, setFitPointsTrigger] = useState(0);
  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'hybrid' | 'terrain'>('roadmap');

  // Tick every 15s to refresh "Updated Xs ago" labels and auto-expire check
  const [, setTick] = useState(0);
  useEffect(() => {
    const interval = window.setInterval(() => setTick((t) => t + 1), 15000);
    return () => window.clearInterval(interval);
  }, []);

  const watchIdRef = useRef<number | null>(null);
  const lastPublishTimeRef = useRef<number>(0);
  const lastPublishedPosRef = useRef<{ lat: number; lng: number } | null>(null);
  const shareStartedAtRef = useRef<string>('');
  const selectedRecipientsRef = useRef<string[]>(selectedRecipients);
  const statusNoteRef = useRef<string>(statusNote);
  const durationRef = useRef<number>(durationMinutes);

  useEffect(() => {
    selectedRecipientsRef.current = selectedRecipients;
  }, [selectedRecipients]);

  useEffect(() => {
    statusNoteRef.current = statusNote;
  }, [statusNote]);

  useEffect(() => {
    durationRef.current = durationMinutes;
  }, [durationMinutes]);

  // Apply preselected chat partner if navigated from a chat
  useEffect(() => {
    if (preselectedRecipientId && preselectedRecipientId !== currentUser?.uid) {
      setSelectedRecipients((prev) =>
        prev.includes(preselectedRecipientId) ? prev : [...prev, preselectedRecipientId]
      );
    }
  }, [preselectedRecipientId, currentUser?.uid]);

  // Load CONNECT NEPAL users & accepted friends
  useEffect(() => {
    if (!currentUser) return;
    let cancelled = false;
    listAvailableUsers(80).then((users) => {
      if (!cancelled) {
        setAllUsers(users.filter((u) => u.uid !== currentUser.uid));
      }
    });
    const unsubFriends = subscribeToFriendRequests(currentUser.uid, (snap) => {
      const ids = new Set<string>();
      snap.accepted.forEach((req) => {
        ids.add(req.fromUserId === currentUser.uid ? req.toUserId : req.fromUserId);
      });
      setFriendIds(ids);
    });
    return () => {
      cancelled = true;
      unsubFriends();
    };
  }, [currentUser?.uid]);

  // Subscribe to my live location doc & people sharing with me
  useEffect(() => {
    if (!currentUser) return;
    const unsubMine = subscribeToMyLiveLocation(currentUser.uid, (share) => {
      setMyServerShare(share);
      if (share && share.isSharing && !isLocationShareExpired(share)) {
        setSelectedRecipients((prev) =>
          prev.length === 0 && share.sharedWithIds.length > 0 ? share.sharedWithIds : prev
        );
      }
    });
    const unsubShared = subscribeToSharedWithMeLocations(currentUser.uid, (shares) => {
      setSharedWithMe(shares);
    });
    return () => {
      unsubMine();
      unsubShared();
    };
  }, [currentUser?.uid]);

  // Lookup dictionary for user profiles (using plain Record, never shadowing Map)
  const usersById = useMemo(() => {
    const dict: Record<string, UserProfile> = {};
    allUsers.forEach((u) => {
      dict[u.uid] = u;
    });
    return dict;
  }, [allUsers]);

  // Sort contacts: accepted friends first, then matching search
  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    const list = allUsers.filter((u) => {
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q)
      );
    });
    return list.sort((a, b) => {
      const aFriend = friendIds.has(a.uid) ? 1 : 0;
      const bFriend = friendIds.has(b.uid) ? 1 : 0;
      if (aFriend !== bFriend) return bFriend - aFriend;
      return a.fullName.localeCompare(b.fullName);
    });
  }, [allUsers, friendIds, contactSearch]);

  const clearGpsWatcher = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsTrackingGps(false);
  }, []);

  // Clean up GPS watcher on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const handleLocateOnce = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsError('Geolocation is not supported by this browser.');
      return;
    }
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          speed: pos.coords.speed,
          heading: pos.coords.heading,
          updatedAt: new Date().toISOString(),
        };
        setMyLiveCoords(coords);
        setAutoFollowUid(null);
        setManualFocus({ lat: coords.lat, lng: coords.lng });
      },
      (err) => {
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? 'Location access was denied. Enable GPS/Location permissions in your browser settings to share or center on your position.'
            : 'Unable to determine your current GPS position. Please try again.'
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
    );
  }, []);

  const handleStartLiveSharing = async () => {
    if (!currentUser || !userProfile) return;
    if (selectedRecipients.length === 0) {
      setGpsError('Select at least one person below who is allowed to track your live location.');
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsError('Geolocation is not supported by this browser.');
      return;
    }

    setGpsError(null);
    clearGpsWatcher();
    shareStartedAtRef.current = new Date().toISOString();
    lastPublishTimeRef.current = 0;
    lastPublishedPosRef.current = null;
    setIsTrackingGps(true);

    let notifiedOnce = false;

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const now = Date.now();
        const coordsSnapshot = {
          lat,
          lng,
          accuracy: pos.coords.accuracy,
          speed: pos.coords.speed,
          heading: pos.coords.heading,
          updatedAt: new Date(now).toISOString(),
        };
        setMyLiveCoords(coordsSnapshot);

        const prevPos = lastPublishedPosRef.current;
        const movedMeters = prevPos
          ? calculateDistanceMeters(prevPos.lat, prevPos.lng, lat, lng)
          : Infinity;

        // Publish immediately on first fix, or every 4s / >= 10m movement
        if (now - lastPublishTimeRef.current >= 4000 || movedMeters >= 10) {
          lastPublishTimeRef.current = now;
          lastPublishedPosRef.current = { lat, lng };
          try {
            await publishLiveLocation({
              user: userProfile,
              lat,
              lng,
              accuracy: pos.coords.accuracy,
              speed: pos.coords.speed,
              heading: pos.coords.heading,
              sharedWithIds: selectedRecipientsRef.current,
              statusNote: statusNoteRef.current,
              durationMinutes: durationRef.current,
              startedAt: shareStartedAtRef.current,
            });
            if (!notifiedOnce) {
              notifiedOnce = true;
              setManualFocus({ lat, lng });
              await notifyLocationShared(
                userProfile,
                selectedRecipientsRef.current,
                statusNoteRef.current
              );
              setActionFeedback(
                `Live GPS sharing active with ${selectedRecipientsRef.current.length} ${
                  selectedRecipientsRef.current.length === 1 ? 'person' : 'people'
                }.`
              );
            }
          } catch {
            setGpsError('Could not publish live GPS update to Firestore.');
          }
        }
      },
      (err) => {
        clearGpsWatcher();
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? 'GPS permission denied. Please allow location access in your browser to share your live location.'
            : err.code === err.TIMEOUT
            ? 'GPS signal timed out. Move near a window or retry.'
            : 'Unable to acquire GPS fix right now.'
        );
      },
      {
        enableHighAccuracy: true,
        maximumAge: 4000,
        timeout: 15000,
      }
    );
  };

  const handleStopLiveSharing = async () => {
    clearGpsWatcher();
    if (!currentUser) return;
    try {
      await stopLiveLocation(currentUser.uid);
      setActionFeedback('Live location sharing stopped. Nobody can track your location now.');
    } catch {
      setGpsError('Could not stop live sharing cleanly. Please retry.');
    }
  };

  const handleToggleRecipient = async (uid: string) => {
    const next = selectedRecipients.includes(uid)
      ? selectedRecipients.filter((id) => id !== uid)
      : [...selectedRecipients, uid];
    setSelectedRecipients(next);

    // If currently sharing live, sync updated recipient list immediately
    if (isCurrentlySharing && userProfile && activeMyCoords) {
      if (next.length === 0) {
        await handleStopLiveSharing();
      } else {
        await publishLiveLocation({
          user: userProfile,
          lat: activeMyCoords.lat,
          lng: activeMyCoords.lng,
          accuracy: activeMyCoords.accuracy,
          speed: activeMyCoords.speed,
          heading: activeMyCoords.heading,
          sharedWithIds: next,
          statusNote,
          durationMinutes,
          startedAt: shareStartedAtRef.current || myServerShare?.startedAt,
        }).catch(() => {});
      }
    }
  };

  const handleRequestLocation = async (targetUser: UserProfile) => {
    if (!userProfile) return;
    setNudgedUserIds((prev) => ({ ...prev, [targetUser.uid]: true }));
    try {
      await requestFriendLocationShare(userProfile, targetUser.uid);
      setActionFeedback(
        `Sent a live location request to ${targetUser.fullName}. They must accept and enable sharing before you can track them.`
      );
    } catch {
      setGpsError('Could not send location request.');
    }
  };

  const isCurrentlySharing = Boolean(
    isTrackingGps ||
      (myServerShare &&
        myServerShare.isSharing &&
        !isLocationShareExpired(myServerShare) &&
        myServerShare.sharedWithIds.length > 0)
  );

  const activeMyCoords = useMemo(() => {
    if (myLiveCoords) return myLiveCoords;
    if (myServerShare && myServerShare.isSharing && !isLocationShareExpired(myServerShare)) {
      return {
        lat: myServerShare.lat,
        lng: myServerShare.lng,
        accuracy: myServerShare.accuracy,
        speed: myServerShare.speed,
        heading: myServerShare.heading,
        updatedAt: myServerShare.updatedAt,
      };
    }
    return null;
  }, [myLiveCoords, myServerShare]);

  // Auto-follow selected tracked person whenever their coordinates update
  const activeFocusCoords = useMemo(() => {
    if (autoFollowUid) {
      const target = sharedWithMe.find((s) => s.userId === autoFollowUid);
      if (target) {
        return { lat: target.lat, lng: target.lng };
      }
    }
    return manualFocus;
  }, [autoFollowUid, sharedWithMe, manualFocus]);

  const allVisiblePoints = useMemo(() => {
    const pts: Array<{ lat: number; lng: number }> = [];
    if (activeMyCoords) {
      pts.push({ lat: activeMyCoords.lat, lng: activeMyCoords.lng });
    }
    sharedWithMe.forEach((s) => {
      pts.push({ lat: s.lat, lng: s.lng });
    });
    return pts;
  }, [activeMyCoords, sharedWithMe]);

  const handleSelectTrackedPerson = (share: LiveLocationShare) => {
    setSelectedTrackedUid(share.userId);
    setAutoFollowUid(share.userId);
    setManualFocus({ lat: share.lat, lng: share.lng });
  };

  return (
    <div className="max-w-6xl mx-auto py-4 sm:py-6 px-3 sm:px-5 space-y-5">
      {/* Header Banner */}
      <section className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800/90 rounded-3xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#003893] dark:text-blue-400">
              <Radio className="w-3.5 h-3.5 text-[#DC143C] dark:text-rose-400 shrink-0" />
              <span>Real-Time GPS · Google Maps</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                &middot;
              </span>
              <span className="text-emerald-600 dark:text-emerald-400">Consent-Based Sharing</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Live Location Sharing &amp; Tracker
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
              Share your live GPS position with chosen friends or family and track anyone who shares their live location with you in real time.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {isCurrentlySharing ? (
              <button
                type="button"
                onClick={handleStopLiveSharing}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#DC143C] hover:bg-[#b81031] text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop Sharing Now</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStartLiveSharing}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#003893] hover:bg-[#002c73] text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                <Radio className="w-4 h-4" />
                <span>Share My Live Location</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleLocateOnce}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#182034] hover:bg-slate-200/80 dark:hover:bg-[#1f2942] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Crosshair className="w-4 h-4" />
              <span>Locate Me</span>
            </button>
          </div>
        </div>

        {/* Feedback / GPS Error Alerts */}
        {gpsError && (
          <div className="mt-4 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{gpsError}</span>
          </div>
        )}

        {actionFeedback && !gpsError && (
          <div className="mt-4 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{actionFeedback}</span>
          </div>
        )}
      </section>

      {/* Main Grid: Interactive Google Map + Tracking & Sharing Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left / Main Column: Interactive Google Map */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800/90 rounded-3xl overflow-hidden shadow-sm">
            {/* Map Toolbar */}
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                <MapPin className="w-4 h-4 text-[#DC143C] dark:text-rose-400 shrink-0" />
                <span>
                  Tracking {sharedWithMe.length}{' '}
                  {sharedWithMe.length === 1 ? 'person' : 'people'}
                </span>
                {activeMyCoords && (
                  <>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                      &middot;
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 font-medium">
                      Your GPS {activeMyCoords.accuracy ? `±${Math.round(activeMyCoords.accuracy)}m` : 'Active'}
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {(['roadmap', 'hybrid', 'terrain'] as const).map((typeId) => (
                  <button
                    key={typeId}
                    type="button"
                    onClick={() => setMapTypeId(typeId)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold capitalize transition-colors cursor-pointer ${
                      mapTypeId === typeId
                        ? 'bg-[#003893] text-white'
                        : 'bg-slate-100 dark:bg-[#182034] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {typeId === 'hybrid' ? 'Satellite' : typeId}
                  </button>
                ))}
                {allVisiblePoints.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setAutoFollowUid(null);
                      setFitPointsTrigger((n) => n + 1);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#182034] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Fit all active pins in view"
                  >
                    <Maximize2 className="w-3 h-3" />
                    <span>Fit All</span>
                  </button>
                )}
              </div>
            </div>

            {/* Map Viewport (Explicit CSS height per CF2) */}
            <div className="relative w-full h-[420px] sm:h-[500px] lg:h-[560px] bg-slate-900">
              {loadingKey ? (
                <div className="w-full h-full flex flex-col items-center justify-center text-slate-300 gap-2">
                  <Compass className="w-7 h-7 animate-spin text-blue-400" />
                  <p className="text-xs font-semibold">Initializing Live Map...</p>
                </div>
              ) : !mapsApiKey ? (
                (() => {
                  const center = activeFocusCoords || activeMyCoords || NEPAL_DEFAULT_CENTER;
                  const delta = 0.035;
                  const bbox = `${(center.lng - delta).toFixed(5)},${(center.lat - delta).toFixed(5)},${(center.lng + delta).toFixed(5)},${(center.lat + delta).toFixed(5)}`;
                  const osmEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${center.lat.toFixed(6)},${center.lng.toFixed(6)}`;
                  return (
                    <div className="relative w-full h-full bg-slate-900">
                      <iframe
                        title="Connect Nepal Live Location Map"
                        src={osmEmbedUrl}
                        className="w-full h-full border-0"
                        loading="lazy"
                      />
                      <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/90 backdrop-blur-md text-white text-[11px] shadow-lg border border-slate-700/80">
                        <span className="font-medium">
                          Showing interactive OpenStreetMap view ({center.lat.toFixed(4)}, {center.lng.toFixed(4)}) · Set <code className="font-mono text-amber-300">VITE_GOOGLE_MAPS_API_KEY</code> for Google Maps
                        </span>
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${center.lat},${center.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-blue-300 hover:text-blue-200 underline shrink-0"
                        >
                          <span>Open in Google Maps</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <APIProvider
                  apiKey={mapsApiKey}
                  libraries={['marker']}
                  language="en"
                  region="NP"
                >
                  <MapsStatusOverlay />
                  <GoogleMap
                    mapId="DEMO_MAP_ID"
                    internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                    defaultCenter={NEPAL_DEFAULT_CENTER}
                    defaultZoom={12}
                    mapTypeId={mapTypeId}
                    gestureHandling="greedy"
                    streetViewControl={false}
                    mapTypeControl={false}
                    fullscreenControl={true}
                    className="w-full h-full"
                    onDragstart={() => setAutoFollowUid(null)}
                  >
                    <MapCameraController
                      focusCoords={activeFocusCoords}
                      fitPointsTrigger={fitPointsTrigger}
                      allPoints={allVisiblePoints}
                    />

                    {/* Current User Marker */}
                    {activeMyCoords && userProfile && (
                      <AdvancedMarker
                        position={{ lat: activeMyCoords.lat, lng: activeMyCoords.lng }}
                        title="Your live GPS position"
                        zIndex={40}
                      >
                        <div className="flex flex-col items-center select-none">
                          <div className="relative rounded-full p-0.5 bg-[#003893] ring-4 ring-blue-500/35 shadow-lg">
                            <img
                              src={
                                userProfile.photoURL ||
                                `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                                  userProfile.username || 'me'
                                )}`
                              }
                              alt="You"
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded-full object-cover bg-slate-800"
                            />
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white ${
                                isCurrentlySharing ? 'bg-[#DC143C]' : 'bg-blue-500'
                              }`}
                            />
                          </div>
                          <div className="mt-1 px-2 py-0.5 rounded-lg bg-[#003893] text-white text-[11px] font-bold shadow-md whitespace-nowrap">
                            {isCurrentlySharing ? 'You · Sharing' : 'You'}
                          </div>
                        </div>
                      </AdvancedMarker>
                    )}

                    {/* Tracked People Sharing Live Location With Me */}
                    {sharedWithMe.map((share) => (
                      <TrackedPersonMarker
                        key={share.userId}
                        share={share}
                        isSelected={selectedTrackedUid === share.userId}
                        myCoords={activeMyCoords}
                        onSelect={(uid) => {
                          setSelectedTrackedUid(uid);
                          setAutoFollowUid(uid);
                        }}
                        onCloseInfo={() => setSelectedTrackedUid(null)}
                        onMessage={
                          onSelectUserToChat
                            ? (uid) => {
                                const target = usersById[uid];
                                if (target) onSelectUserToChat(target);
                              }
                            : undefined
                        }
                        onViewProfile={onOpenUserProfile}
                      />
                    ))}
                  </GoogleMap>
                </APIProvider>
              )}

              {/* Auto-Follow Active Indicator Bar */}
              {autoFollowUid && (
                <div className="absolute bottom-3 left-3 z-10 bg-slate-900/90 text-white px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg">
                  <Navigation className="w-3.5 h-3.5 text-emerald-400" />
                  <span>
                    Following{' '}
                    {sharedWithMe.find((s) => s.userId === autoFollowUid)?.userName || 'User'} live
                  </span>
                  <button
                    type="button"
                    onClick={() => setAutoFollowUid(null)}
                    className="ml-1 text-slate-300 hover:text-white underline cursor-pointer"
                  >
                    Free Pan
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* People Currently Sharing Their Location With You */}
          <section className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800/90 rounded-3xl p-5 shadow-sm space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-500" />
                <h2 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                  People Sharing With You ({sharedWithMe.length})
                </h2>
              </div>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Real-time Firestore sync
              </span>
            </div>

            {sharedWithMe.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 dark:bg-[#161D30] border border-slate-200/70 dark:border-slate-800 p-5 text-center space-y-1.5">
                <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                  No one is sharing their live location with you right now
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                  To track another person, ask them to open <strong>Live Map</strong> and enable sharing with you, or tap <strong>Request</strong> next to their name on the right.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {sharedWithMe.map((share) => {
                  const isFocused = selectedTrackedUid === share.userId;
                  const dist = activeMyCoords
                    ? formatDistance(
                        calculateDistanceMeters(
                          activeMyCoords.lat,
                          activeMyCoords.lng,
                          share.lat,
                          share.lng
                        )
                      )
                    : null;
                  const targetUser = usersById[share.userId];

                  return (
                    <div
                      key={share.userId}
                      className={`p-3.5 rounded-2xl border transition-all space-y-2.5 ${
                        isFocused
                          ? 'bg-rose-50/70 dark:bg-rose-950/25 border-[#DC143C]/60'
                          : 'bg-slate-50 dark:bg-[#161D30] border-slate-200/80 dark:border-slate-800 hover:border-[#003893]/50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectTrackedPerson(share)}
                        className="w-full flex items-center gap-3 text-left cursor-pointer"
                      >
                        <div className="relative shrink-0">
                          <img
                            src={
                              share.userPhotoURL ||
                              `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                                share.username || share.userId
                              )}`
                            }
                            alt={share.userName}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                          />
                          <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-[#161D30]" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-sm text-slate-900 dark:text-white truncate">
                            {share.userName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                            Updated {formatLocationUpdatedAgo(share.updatedAt)}
                            {dist ? ` · ${dist}` : ''}
                          </p>
                          {share.statusNote && (
                            <p className="text-[11px] text-slate-700 dark:text-slate-300 truncate mt-0.5">
                              “{share.statusNote}”
                            </p>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleSelectTrackedPerson(share)}
                          className="flex-1 min-h-[36px] px-3 py-1.5 rounded-xl bg-[#003893] hover:bg-[#002c73] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Crosshair className="w-3.5 h-3.5" />
                          <span>Track Live</span>
                        </button>
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${share.lat},${share.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-700 hover:border-[#003893] text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          <span>Route</span>
                        </a>
                        {targetUser && onSelectUserToChat && (
                          <button
                            type="button"
                            onClick={() => onSelectUserToChat(targetUser)}
                            className="min-h-[36px] min-w-[36px] p-2 rounded-xl bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-[#003893] flex items-center justify-center cursor-pointer"
                            title={`Message ${share.userName}`}
                            aria-label={`Message ${share.userName}`}
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Share Controls & Recipient Selector */}
        <aside className="lg:col-span-4 space-y-4">
          <section className="bg-white dark:bg-[#111624] border border-slate-200/80 dark:border-slate-800/90 rounded-3xl p-5 shadow-sm space-y-4">
            <div className="space-y-1">
              <h2 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                Share Your Live Location
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Only the people you select below can view your real-time GPS pin. You can revoke access anytime.
              </p>
            </div>

            {/* Live Status Card when active */}
            {isCurrentlySharing && activeMyCoords && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-1.5 text-xs">
                <div className="flex items-center justify-between font-bold text-emerald-800 dark:text-emerald-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5" />
                    Broadcasting GPS Live
                  </span>
                  <span className="tabular-nums text-[11px]">
                    {selectedRecipients.length} allowed
                  </span>
                </div>
                <p className="text-[11px] text-emerald-700/90 dark:text-emerald-300/80 font-mono tabular-nums">
                  {activeMyCoords.lat.toFixed(5)}, {activeMyCoords.lng.toFixed(5)}
                  {activeMyCoords.accuracy ? ` (±${Math.round(activeMyCoords.accuracy)}m)` : ''}
                </p>
                {myServerShare?.expiresAt && (
                  <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/75 tabular-nums">
                    Auto-expires at{' '}
                    {new Date(myServerShare.expiresAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                )}
              </div>
            )}

            {/* Duration Selector */}
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>Sharing Duration</span>
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {SHARE_DURATIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDurationMinutes(opt.minutes)}
                    className={`min-h-[36px] px-2 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                      durationMinutes === opt.minutes
                        ? 'bg-[#003893] text-white border-[#003893]'
                        : 'bg-slate-50 dark:bg-[#182034] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#003893]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Status Note */}
            <div className="space-y-1.5">
              <label
                htmlFor="live-location-note"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                Status Note (Optional)
              </label>
              <input
                id="live-location-note"
                type="text"
                maxLength={120}
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="e.g. On my way to Thamel, arriving in 15m"
                className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#171E30] border border-transparent focus:border-[#003893] text-xs text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none"
              />
            </div>

            {/* Recipient Picker + Request Location */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  Who Can See You ({selectedRecipients.length})
                </span>
                {selectedRecipients.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedRecipients([])}
                    className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={contactSearch}
                  onChange={(e) => setContactSearch(e.target.value)}
                  placeholder="Search friends or @username..."
                  className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#171E30] text-xs text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-[#003893]"
                />
              </div>

              <div className="max-h-[260px] overflow-y-auto space-y-1.5 pr-0.5">
                {filteredContacts.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
                    No matching users found.
                  </p>
                ) : (
                  filteredContacts.map((person) => {
                    const checked = selectedRecipients.includes(person.uid);
                    const isFriend = friendIds.has(person.uid);
                    const alreadyNudged = Boolean(nudgedUserIds[person.uid]);

                    return (
                      <div
                        key={person.uid}
                        className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                          checked
                            ? 'bg-blue-50/80 dark:bg-blue-950/35 border-[#003893]/50'
                            : 'bg-slate-50 dark:bg-[#161D30] border-slate-200/70 dark:border-slate-800'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleRecipient(person.uid)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <span
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                              checked
                                ? 'bg-[#003893] border-[#003893] text-white'
                                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-[#111624]'
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5" />}
                          </span>
                          <img
                            src={
                              person.photoURL ||
                              `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                                person.username || person.uid
                              )}`
                            }
                            alt={person.fullName}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {person.fullName}
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              @{person.username}
                              {isFriend ? ' · Friend' : ''}
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          disabled={alreadyNudged}
                          onClick={() => handleRequestLocation(person)}
                          className="px-2 py-1.5 rounded-lg bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-700 hover:border-[#003893] text-[10px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          title={`Ask ${person.fullName} to share their live location with you`}
                        >
                          <BellRing className="w-3 h-3 text-[#DC143C] dark:text-rose-400" />
                          <span>{alreadyNudged ? 'Sent' : 'Request'}</span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Primary Start/Stop CTA inside panel */}
            <button
              type="button"
              onClick={isCurrentlySharing ? handleStopLiveSharing : handleStartLiveSharing}
              className={`w-full min-h-[44px] px-4 py-2.5 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                isCurrentlySharing
                  ? 'bg-[#DC143C] hover:bg-[#b81031] text-white'
                  : 'bg-[#003893] hover:bg-[#002c73] text-white'
              }`}
            >
              {isCurrentlySharing ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop Sharing Live Location</span>
                </>
              ) : (
                <>
                  <Radio className="w-4 h-4" />
                  <span>
                    Start Live Sharing
                    {selectedRecipients.length > 0 ? ` (${selectedRecipients.length})` : ''}
                  </span>
                </>
              )}
            </button>

            {/* Privacy & Google Maps End User Terms Notice */}
            <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed pt-1 border-t border-slate-100 dark:border-slate-800">
              Location sharing requires explicit, revocable consent from each person. Map features are powered by Google Maps and subject to the{' '}
              <a
                href="https://maps.google.com/help/terms_maps/?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-slate-700 dark:hover:text-slate-200"
              >
                Google Maps End User Terms
              </a>{' '}
              and{' '}
              <a
                href="https://policies.google.com/privacy?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-slate-700 dark:hover:text-slate-200"
              >
                Google Privacy Policy
              </a>
              .
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
};
