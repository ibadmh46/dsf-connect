'use client';

import React, { useEffect, useState, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import Darbar3DMap, {
  Landmark,
  MemberLocation,
  ATROSHI_MOSQUE_LAT,
  ATROSHI_MOSQUE_LNG,
  calcMeters,
} from '@/components/Darbar3DMap';
import {
  PublicDutyRosterTab,
  AdminDutySquadBuilder,
  DutySquad,
  DutySquadMember,
} from '@/components/DutyRosterManager';
import {
  Shield,
  MessageSquare,
  Calendar,
  Users,
  CheckCircle2,
  Bell,
  LogOut,
  Send,
  Plus,
  Clock,
  MapPin,
  Lock,
  AlertTriangle,
  Trash2,
  UserCheck,
  UserX,
  Crown,
  Search,
  Sparkles,
  KeyRound,
  Navigation,
  BookOpen,
  ThumbsUp,
  Eye,
  Settings,
  Camera,
  ImagePlus,
  X,
  Phone,
  RefreshCw,
  Volume2,
  VolumeX,
  Type,
  Radio,
  ClipboardList,
  Download,
  Star,
} from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type Profile = {
  id: string;
  full_name: string;
  district: string;
  phone: string;
  avatar_url?: string | null;
  reference_by: string | null;
  role: 'member' | 'admin';
  is_banned: boolean;
  duty_status: 'on_duty' | 'free';
  duty_started_at: string | null;
  created_at: string;
};

type Group = {
  id: string;
  name: string;
  description: string | null;
};

type Message = {
  id: string;
  group_id: string;
  sender_id: string;
  content: string;
  created_at: string;
};

type DirectMessage = {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  created_at: string;
};

type EventItem = {
  id: string;
  title: string;
  event_date: string;
  bangla_date_info: string | null;
  is_featured: boolean;
  notes: string | null;
};

type Notice = {
  id: string;
  title: string;
  body: string;
  image_url?: string | null;
  created_at: string;
};

type NoticeAck = {
  notice_id: string;
  user_id: string;
  created_at: string;
};

type NoticeView = {
  notice_id: string;
  user_id: string;
  viewed_at: string;
};

type Guideline = {
  id: string;
  content: string;
  sort_order: number;
  created_at: string;
};

type AttendanceRecord = {
  id: string;
  user_id: string;
  check_in_date: string;
  method: string;
  created_at: string;
};

const MAX_DISTANCE_METERS = 1500;
const OFFLINE_CACHE_KEY = 'dsf_offline_cache_v1';
const WEATHER_CACHE_KEY = 'dsf_weather_cache_v1';
// টেম্পোরারি ফোর্স লগআউট (সব ডিভাইস রিসেট হয়ে গেলে ভার্সন বাড়াতে বা মুছে ফেলতে পারেন)
const FORCE_LOGOUT_KEY = 'dsf_force_logout_v1';

function toBanglaDigits(input: string | number) {
  const bn = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(input).replace(/\d/g, (d) => bn[Number(d)]);
}

function formatDurationBn(startedAt: string | null, nowMs: number) {
  if (!startedAt) return '০ মিনিট';
  const diffMs = Math.max(0, nowMs - new Date(startedAt).getTime());
  const totalMinutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) {
    return `${toBanglaDigits(hours)} ঘণ্টা ${toBanglaDigits(minutes)} মিনিট`;
  }
  return `${toBanglaDigits(minutes)} মিনিট`;
}

export default function DSFConnectApp() {
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [district, setDistrict] = useState('');
  const [referenceInput, setReferenceInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authInfo, setAuthInfo] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<
    'home' | 'duty' | 'guidelines' | 'map' | 'chat' | 'attendance' | 'members' | 'settings' | 'admin'
  >('home');

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [newGroupName, setNewGroupName] = useState('');
  const [showNewGroupBox, setShowNewGroupBox] = useState(false);

  // Private 1-to-1 chat states
  const [chatMode, setChatMode] = useState<'group' | 'dm'>('group');
  const [selectedDmUserId, setSelectedDmUserId] = useState<string>('');
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>([]);
  const [newDmMessage, setNewDmMessage] = useState('');
  const [dmSearch, setDmSearch] = useState('');

  const [events, setEvents] = useState<EventItem[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [noticeAcks, setNoticeAcks] = useState<NoticeAck[]>([]);
  const [noticeViews, setNoticeViews] = useState<NoticeView[]>([]);
  const [expandedAckNoticeId, setExpandedAckNoticeId] = useState<string | null>(null);

  const [guidelines, setGuidelines] = useState<Guideline[]>([]);
  const [guidelineInput, setGuidelineInput] = useState('');
  const [attendances, setAttendances] = useState<AttendanceRecord[]>([]);
  const [landmarks, setLandmarks] = useState<Landmark[]>([]);
  const [memberLocations, setMemberLocations] = useState<MemberLocation[]>([]);

  const [dutySquads, setDutySquads] = useState<DutySquad[]>([]);
  const [dutySquadMembers, setDutySquadMembers] = useState<DutySquadMember[]>([]);
  const [myDutyAlert, setMyDutyAlert] = useState<{ title: string; body: string } | null>(null);

  const [settings, setSettings] = useState<{ reference_code: string; darbar_pin: string }>({
    reference_code: 'DSF2027',
    darbar_pin: '7860',
  });

  const [avatarUploading, setAvatarUploading] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDistrict, setEditDistrict] = useState('');
  const [newPhoneInput, setNewPhoneInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [settingsNotice, setSettingsNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [savingProfileInfo, setSavingProfileInfo] = useState(false);
  const [savingPhone, setSavingPhone] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [autoGpsEnabled, setAutoGpsEnabled] = useState(true);
  const [alertSoundEnabled, setAlertSoundEnabled] = useState(true);
  const [largeTextMode, setLargeTextMode] = useState(false);

  const [viewMode, setViewMode] = useState<'auto' | 'desktop' | 'mobile'>('auto');
  const [forceLogoutDone, setForceLogoutDone] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = window.localStorage.getItem('dsf_admin_view_mode');
    if (saved === 'auto' || saved === 'desktop' || saved === 'mobile') {
      setViewMode(saved);
    }
  }, []);

  function updateAdminViewMode(mode: 'auto' | 'desktop' | 'mobile') {
    setViewMode(mode);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('dsf_admin_view_mode', mode);
    }
  }

  const [pinInput, setPinInput] = useState('');
  const [attendanceMsg, setAttendanceMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [gpsChecking, setGpsChecking] = useState(false);

  const [memberSearch, setMemberSearch] = useState('');

  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeImageFile, setNoticeImageFile] = useState<File | null>(null);
  const [noticeImagePreview, setNoticeImagePreview] = useState<string | null>(null);
  const [postingNotice, setPostingNotice] = useState(false);

  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventBanglaInfo, setEventBanglaInfo] = useState('');
  const [eventNotes, setEventNotes] = useState('');
  const [editRefCode, setEditRefCode] = useState('');
  const [editDarbarPin, setEditDarbarPin] = useState('');

  const [nowMs, setNowMs] = useState<number>(0);
  const [weather, setWeather] = useState<{ tempC: number; label: string; humidity?: number } | null>(null);

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallGate, setShowInstallGate] = useState(false);
  const [isIosDevice, setIsIosDevice] = useState(false);
  const [installState, setInstallState] = useState<'idle' | 'installing' | 'done'>('idle');
  const [installProgress, setInstallProgress] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(5);

  const chatBottomRef = useRef<HTMLDivElement | null>(null);
  const lastSentPosRef = useRef<{ lat: number; lng: number; time: number } | null>(null);

  async function clearClientCaches() {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(OFFLINE_CACHE_KEY);
      window.localStorage.removeItem(WEATHER_CACHE_KEY);
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update().catch(() => {})));
      }
    } catch {}
  }

  async function handleFullLogoutAndReset() {
    await clearClientCaches();
    try {
      await supabase.auth.signOut({ scope: 'global' });
    } catch {
      await supabase.auth.signOut();
    }
    setUserId(null);
    setProfile(null);
    setActiveTab('home');
  }

  // টেম্পোরারি এককালীন ফোর্স লগআউট (সব ডিভাইসের পুরনো ক্যাশ ও সেশন রিসেট)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const alreadyDone = window.localStorage.getItem(FORCE_LOGOUT_KEY);
    if (alreadyDone === '1') {
      setForceLogoutDone(true);
      return;
    }

    (async () => {
      await clearClientCaches();
      try {
        await supabase.auth.signOut({ scope: 'global' });
      } catch {}
      window.localStorage.setItem(FORCE_LOGOUT_KEY, '1');
      setUserId(null);
      setProfile(null);
      setLoading(false);
      setForceLogoutDone(true);
    })();
  }, []);

  // Unlock Web Audio on first user gesture so notification chimes work reliably on mobile
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const unlockAudio = () => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
      } catch {}
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
    };
    window.addEventListener('click', unlockAudio);
    window.addEventListener('touchstart', unlockAudio);
    return () => {
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
    };
  }, []);

  // Load cached and live weather for Atroshi / Faridpur
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const cached = window.localStorage.getItem(WEATHER_CACHE_KEY);
      if (cached) {
        setWeather(JSON.parse(cached));
      }
    } catch {}

    if (!navigator.onLine) return;
    fetch(
      'https://api.open-meteo.com/v1/forecast?latitude=23.60&longitude=89.84¤t=temperature_2m,relative_humidity_2m,weather_code&timezone=Asia%2FDhaka'
    )
      .then((r) => r.json())
      .then((d) => {
        const tempC = d?.current?.temperature_2m;
        const humidity = d?.current?.relative_humidity_2m;
        const code = d?.current?.weather_code ?? 0;
        if (typeof tempC === 'number') {
          const label =
            code === 0
              ? 'পরিষ্কার আকাশ'
              : code <= 3
              ? 'আংশিক মেঘলা'
              : code >= 51 && code <= 67
              ? 'বৃষ্টি / গুঁড়ি'
              : code >= 80
              ? 'বৃষ্টিপাত'
              : 'মেঘলা আকাশ';
          const info = { tempC: Math.round(tempC), label, humidity };
          setWeather(info);
          try {
            window.localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(info));
          } catch {}
        }
      })
      .catch(() => {
        setWeather((prev) => prev ?? { tempC: 24, label: 'আংশিক মেঘলা' });
      });
  }, [userId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const ua = window.navigator.userAgent.toLowerCase();
    const ios = /iphone|ipad|ipod/.test(ua);
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    if (ios) {
      setIsIosDevice(true);
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get('install') === '1' && !standalone) {
      setShowInstallGate(true);
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setInstallProgress(100);
      setSecondsLeft(0);
      setInstallState('done');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (installState !== 'installing') return;

    const totalDurationSec = 5;
    const startTime = Date.now();

    const timer = setInterval(() => {
      const elapsedSec = (Date.now() - startTime) / 1000;
      const pct = Math.min(100, Math.round((elapsedSec / totalDurationSec) * 100));
      const remSec = Math.max(0, Math.ceil(totalDurationSec - elapsedSec));

      setInstallProgress(pct);
      setSecondsLeft(remSec);

      if (elapsedSec >= totalDurationSec) {
        clearInterval(timer);
        setInstallProgress(100);
        setSecondsLeft(0);
        setInstallState('done');
      }
    }, 100);

    return () => clearInterval(timer);
  }, [installState]);

  async function handleStartStoreInstall() {
    if (installState === 'installing') return;

    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        await deferredPrompt.userChoice;
        setDeferredPrompt(null);
      } catch {}
    }

    setInstallProgress(4);
    setSecondsLeft(5);
    setInstallState('installing');
  }

  function enterMainAppFromGate() {
    setShowInstallGate(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('install');
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  }

  useEffect(() => {
    let intervalId: ReturnType<typeof setInterval> | null = null;
    const alignAndTick = () => {
      setNowMs(Date.now());
    };
    alignAndTick();
    const msUntilNextSecond = 1000 - (Date.now() % 1000);
    const timeoutId = setTimeout(() => {
      alignAndTick();
      intervalId = setInterval(alignAndTick, 1000);
    }, msUntilNextSecond);

    return () => {
      clearTimeout(timeoutId);
      if (intervalId) clearInterval(intervalId);
    };
  }, []);

  function restoreOfflineSnapshot(uid?: string | null) {
    if (typeof window === 'undefined') return false;
    try {
      const raw = window.localStorage.getItem(OFFLINE_CACHE_KEY);
      if (!raw) return false;
      const snap = JSON.parse(raw);

      if (snap.profiles) {
        setProfiles(snap.profiles as Profile[]);
      }

      const targetUid = uid || userId || snap.lastUserId;
      const cachedMine =
        (targetUid && snap.profiles
          ? (snap.profiles as Profile[]).find((p) => p.id === targetUid)
          : null) ||
        (snap.currentProfile as Profile | null) ||
        (snap.profiles && snap.profiles[0] ? (snap.profiles[0] as Profile) : null);

      if (cachedMine) {
        setUserId(cachedMine.id);
        setProfile(cachedMine);
        setEditName(cachedMine.full_name || '');
        setEditDistrict(cachedMine.district || '');
        setNewPhoneInput(cachedMine.phone || '');
      }

      if (snap.groups && snap.groups.length > 0) {
        setGroups(snap.groups as Group[]);
        setSelectedGroupId((prev) => prev || snap.groups[0].id);
      }
      if (snap.events) setEvents(snap.events as EventItem[]);
      if (snap.notices) setNotices(snap.notices as Notice[]);
      if (snap.noticeAcks) setNoticeAcks(snap.noticeAcks as NoticeAck[]);
      if (snap.noticeViews) setNoticeViews(snap.noticeViews as NoticeView[]);
      if (snap.guidelines) setGuidelines(snap.guidelines as Guideline[]);
      if (snap.attendances) setAttendances(snap.attendances as AttendanceRecord[]);
      if (snap.landmarks) setLandmarks(snap.landmarks as Landmark[]);
      if (snap.memberLocations) setMemberLocations(snap.memberLocations as MemberLocation[]);
      if (snap.dutySquads) setDutySquads(snap.dutySquads as DutySquad[]);
      if (snap.dutySquadMembers) setDutySquadMembers(snap.dutySquadMembers as DutySquadMember[]);
      if (snap.settings) {
        setSettings(snap.settings);
        setEditRefCode(snap.settings.reference_code || 'DSF2027');
        setEditDarbarPin(snap.settings.darbar_pin || '7860');
      }
      return Boolean(cachedMine);
    } catch {
      return false;
    }
  }

  useEffect(() => {
    if (!forceLogoutDone) return;

    const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (isOfflineNow) {
      restoreOfflineSnapshot();
      setLoading(false);
    }

    supabase.auth
      .getSession()
      .then(({ data }) => {
        const uid = data.session?.user?.id ?? null;
        if (uid) {
          setUserId(uid);
          loadAllData(uid);
        } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
          restoreOfflineSnapshot();
          setLoading(false);
        } else {
          setUserId(null);
          setProfile(null);
          setLoading(false);
        }
      })
      .catch(() => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          restoreOfflineSnapshot();
        }
        setLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      const uid = session?.user?.id ?? null;
      if (uid) {
        setUserId(uid);
        loadAllData(uid);
      } else if (event === 'SIGNED_OUT') {
        setUserId(null);
        setProfile(null);
        setLoading(false);
      } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
        restoreOfflineSnapshot();
        setLoading(false);
      }
    });

    const handleOnline = () => {
      if (userId) {
        loadAllData(userId);
      }
    };
    window.addEventListener('online', handleOnline);

    return () => {
      listener.subscription.unsubscribe();
      window.removeEventListener('online', handleOnline);
    };
  }, [forceLogoutDone, userId]);

  async function loadAllData(uid: string) {
    setLoading(true);
    try {
      const [
        profRes,
        allProfRes,
        grpRes,
        evtRes,
        notRes,
        ackRes,
        viewRes,
        guideRes,
        attRes,
        setRes,
        lmRes,
        locRes,
        squadRes,
        squadMemRes,
      ] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', uid).single(),
        supabase.from('profiles').select('*').order('created_at', { ascending: true }),
        supabase.from('groups').select('*').order('created_at', { ascending: true }),
        supabase.from('events').select('*').order('event_date', { ascending: true }),
        supabase.from('notices').select('*').order('created_at', { ascending: false }).limit(20),
        supabase.from('notice_acks').select('*'),
        supabase.from('notice_views').select('*'),
        supabase
          .from('guidelines')
          .select('*')
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true }),
        supabase.from('attendance').select('*').order('created_at', { ascending: false }).limit(50),
        supabase.from('app_settings').select('*').eq('id', 1).single(),
        supabase.from('darbar_landmarks').select('*').order('created_at', { ascending: true }),
        supabase.from('member_locations').select('*'),
        supabase.from('duty_squads').select('*').order('created_at', { ascending: false }),
        supabase.from('duty_squad_members').select('*'),
      ]);

      let nextSettings = settings;
      if (profRes.data) {
        const p = profRes.data as Profile;
        setProfile(p);
        setEditName(p.full_name || '');
        setEditDistrict(p.district || '');
        setNewPhoneInput(p.phone || '');
      }
      if (allProfRes.data) {
        const list = allProfRes.data as Profile[];
        setProfiles(list);
        const firstOther = list.find((p) => p.id !== uid && !p.is_banned);
        if (firstOther) {
          setSelectedDmUserId((prev) => prev || firstOther.id);
        }
      }
      if (grpRes.data && grpRes.data.length > 0) {
        setGroups(grpRes.data as Group[]);
        setSelectedGroupId((prev) => prev || grpRes.data[0].id);
      }
      if (evtRes.data) setEvents(evtRes.data as EventItem[]);
      if (notRes.data) setNotices(notRes.data as Notice[]);
      if (ackRes.data) setNoticeAcks(ackRes.data as NoticeAck[]);
      if (viewRes.data) setNoticeViews(viewRes.data as NoticeView[]);
      if (guideRes.data) setGuidelines(guideRes.data as Guideline[]);
      if (attRes.data) setAttendances(attRes.data as AttendanceRecord[]);
      if (lmRes.data) setLandmarks(lmRes.data as Landmark[]);
      if (locRes.data) setMemberLocations(locRes.data as MemberLocation[]);
      if (squadRes.data) setDutySquads(squadRes.data as DutySquad[]);
      if (squadMemRes.data) setDutySquadMembers(squadMemRes.data as DutySquadMember[]);
      if (setRes.data) {
        nextSettings = {
          reference_code: setRes.data.reference_code,
          darbar_pin: setRes.data.darbar_pin,
        };
        setSettings(nextSettings);
        setEditRefCode(setRes.data.reference_code);
        setEditDarbarPin(setRes.data.darbar_pin);
      }

      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            OFFLINE_CACHE_KEY,
            JSON.stringify({
              savedAt: Date.now(),
              lastUserId: uid,
              currentProfile: profRes.data || null,
              profiles: allProfRes.data || [],
              groups: grpRes.data || [],
              events: evtRes.data || [],
              notices: notRes.data || [],
              noticeAcks: ackRes.data || [],
              noticeViews: viewRes.data || [],
              guidelines: guideRes.data || [],
              attendances: attRes.data || [],
              landmarks: lmRes.data || [],
              memberLocations: locRes.data || [],
              dutySquads: squadRes.data || [],
              dutySquadMembers: squadMemRes.data || [],
              settings: nextSettings,
            })
          );
        } catch {}
      }
    } catch {
      restoreOfflineSnapshot(uid);
    } finally {
      setLoading(false);
    }
  }

  function playGentleChime() {
    if (!alertSoundEnabled || typeof window === 'undefined') return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch {}
  }

  useEffect(() => {
    if (!profile || !autoGpsEnabled || profile.duty_status !== 'on_duty' || profile.is_banned) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;

    const watchId = navigator.geolocation.watchPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const now = Date.now();
        const prev = lastSentPosRef.current;

        if (prev) {
          const elapsedSec = (now - prev.time) / 1000;
          const movedMeters = calcMeters(prev.lat, prev.lng, lat, lng);
          if (elapsedSec < 5 || movedMeters < 4) return;
        }

        lastSentPosRef.current = { lat, lng, time: now };
        await supabase.from('member_locations').upsert({
          user_id: profile.id,
          lat,
          lng,
          source: 'live_gps',
          assigned_landmark_name: null,
          updated_at: new Date().toISOString(),
        });
      },
      () => {},
      {
        enableHighAccuracy: true,
        maximumAge: 4000,
        timeout: 10000,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [profile?.id, profile?.duty_status, profile?.is_banned, autoGpsEnabled]);

  useEffect(() => {
    if (!selectedGroupId || !userId || chatMode !== 'group') return;
    supabase
      .from('messages')
      .select('*')
      .eq('group_id', selectedGroupId)
      .order('created_at', { ascending: true })
      .limit(100)
      .then(
        ({ data }) => {
          if (data) setMessages(data as Message[]);
        },
        () => {}
      );
  }, [selectedGroupId, userId, chatMode]);

  useEffect(() => {
    if (!userId || !selectedDmUserId || chatMode !== 'dm') return;
    supabase
      .from('direct_messages')
      .select('*')
      .or(
        `and(sender_id.eq.${userId},receiver_id.eq.${selectedDmUserId}),and(sender_id.eq.${selectedDmUserId},receiver_id.eq.${userId})`
      )
      .order('created_at', { ascending: true })
      .limit(100)
      .then(
        ({ data }) => {
          if (data) setDirectMessages(data as DirectMessage[]);
        },
        () => {}
      );
  }, [userId, selectedDmUserId, chatMode]);

  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel('dsf-live-channel')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const msg = payload.new as Message;
          setMessages((prev) => {
            if (prev.some((m) => m.id === msg.id)) return prev;
            return msg.group_id === selectedGroupId ? [...prev, msg] : prev;
          });
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'messages' },
        (payload) => {
          const deletedId = (payload.old as { id?: string })?.id;
          if (deletedId) {
            setMessages((prev) => prev.filter((m) => m.id !== deletedId));
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'direct_messages' },
        (payload) => {
          const dm = payload.new as DirectMessage;
          const involvesMe = dm.sender_id === userId || dm.receiver_id === userId;
          const matchesOpenThread =
            (dm.sender_id === userId && dm.receiver_id === selectedDmUserId) ||
            (dm.sender_id === selectedDmUserId && dm.receiver_id === userId);
          if (involvesMe && dm.sender_id !== userId) {
            playGentleChime();
          }
          if (matchesOpenThread) {
            setDirectMessages((prev) => (prev.some((m) => m.id === dm.id) ? prev : [...prev, dm]));
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'direct_messages' },
        (payload) => {
          const deletedId = (payload.old as { id?: string })?.id;
          if (deletedId) {
            setDirectMessages((prev) => prev.filter((m) => m.id !== deletedId));
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        () => {
          supabase
            .from('profiles')
            .select('*')
            .order('created_at', { ascending: true })
            .then(({ data }) => {
              if (data) {
                setProfiles(data as Profile[]);
                const mine = (data as Profile[]).find((p) => p.id === userId);
                if (mine) setProfile(mine);
              }
            });
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'member_locations' },
        () => {
          supabase
            .from('member_locations')
            .select('*')
            .then(({ data }) => {
              if (data) setMemberLocations(data as MemberLocation[]);
            });
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notice_acks' },
        () => {
          supabase
            .from('notice_acks')
            .select('*')
            .then(({ data }) => {
              if (data) setNoticeAcks(data as NoticeAck[]);
            });
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notice_views' },
        () => {
          supabase
            .from('notice_views')
            .select('*')
            .then(({ data }) => {
              if (data) setNoticeViews(data as NoticeView[]);
            });
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'duty_squads' },
        () => {
          supabase
            .from('duty_squads')
            .select('*')
            .order('created_at', { ascending: false })
            .then(({ data }) => {
              if (data) setDutySquads(data as DutySquad[]);
            });
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'duty_squad_members' },
        () => {
          supabase
            .from('duty_squad_members')
            .select('*')
            .then(({ data }) => {
              if (data) setDutySquadMembers(data as DutySquadMember[]);
            });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'duty_notifications',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const notif = payload.new as { title: string; body: string };
          setMyDutyAlert({ title: notif.title, body: notif.body });
          playGentleChime();
          if (
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            new Notification(notif.title, {
              body: notif.body,
              icon: '/dsf-logo.jpg',
            });
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notices' },
        (payload) => {
          const notice = payload.new as Notice;
          setNotices((prev) => [notice, ...prev]);
          playGentleChime();
          if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
            new Notification(`DSF জরুরি বার্তা: ${notice.title}`, {
              body: notice.body,
              icon: '/dsf-logo.jpg',
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, selectedGroupId, selectedDmUserId, alertSoundEnabled]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, directMessages, chatMode]);

  useEffect(() => {
    if (!profile || activeTab !== 'home' || notices.length === 0) return;

    const unseenNotices = notices.filter(
      (n) => !noticeViews.some((v) => v.notice_id === n.id && v.user_id === profile.id)
    );
    if (unseenNotices.length === 0) return;

    const newEntries: NoticeView[] = unseenNotices.map((n) => ({
      notice_id: n.id,
      user_id: profile.id,
      viewed_at: new Date().toISOString(),
    }));

    setNoticeViews((prev) => [...prev, ...newEntries]);

    supabase
      .from('notice_views')
      .upsert(
        unseenNotices.map((n) => ({
          notice_id: n.id,
          user_id: profile.id,
        })),
        { onConflict: 'notice_id,user_id' }
      )
      .then(() => {});
  }, [activeTab, notices, profile?.id]);

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthInfo('');
    setAuthLoading(true);

    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length < 11) {
      setAuthError('সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন।');
      setAuthLoading(false);
      return;
    }
    const syntheticEmail = `${cleanPhone}@dsfconnect.app`;

    if (authMode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({
        email: syntheticEmail,
        password,
      });
      if (error) {
        setAuthError('মোবাইল নম্বর বা পাসওয়ার্ড ভুল হয়েছে।');
      }
    } else {
      if (!fullName.trim() || !district.trim()) {
        setAuthError('আপনার পূর্ণ নাম এবং নিজ জেলা অবশ্যই লিখুন।');
        setAuthLoading(false);
        return;
      }
      const { data: setRow } = await supabase.from('app_settings').select('reference_code').eq('id', 1).single();
      const validCode = setRow?.reference_code || 'DSF2027';
      if (referenceInput.trim().toUpperCase() !== validCode.toUpperCase()) {
        setAuthError('সঠিক DSF রেফারেন্স কোড দিন (দায়িত্বশীল ভাইয়ের কাছ থেকে কোড নিন)।');
        setAuthLoading(false);
        return;
      }

      const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
        email: syntheticEmail,
        password,
      });

      if (signUpErr || !signUpData.user) {
        setAuthError(signUpErr?.message || 'রেজিস্ট্রেশন সম্পন্ন হয়নি, আবার চেষ্টা করুন।');
        setAuthLoading(false);
        return;
      }

      const { error: profErr } = await supabase.from('profiles').insert({
        id: signUpData.user.id,
        full_name: fullName.trim(),
        district: district.trim(),
        phone: cleanPhone,
        reference_by: referenceInput.trim(),
        role: 'member',
      });

      if (profErr) {
        setAuthError('প্রোফাইল সেভ করতে সমস্যা হয়েছে: ' + profErr.message);
      } else {
        await loadAllData(signUpData.user.id);
      }
    }
    setAuthLoading(false);
  }

  async function handleForgotPasswordInfo() {
    setAuthError('');
    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length < 11) {
      setAuthError('পাসওয়ার্ড রিসেট করতে ওপরে আপনার ১১ সংখ্যার মোবাইল নম্বর লিখুন।');
      return;
    }
    setAuthInfo(
      `আপনার অ্যাকাউন্ট (${cleanPhone}) পাসওয়ার্ড দিয়ে খোলা হয়েছে। লগইন করার পর "সেটিংস" থেকে সহজেই নতুন পাসওয়ার্ড সেট করতে পারবেন; আর লগইন করতে না পারলে অ্যাডমিন ভাইয়ের সাথে যোগাযোগ করুন।`
    );
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    if (!profile || !e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    setSettingsNotice(null);

    if (!file.type.startsWith('image/')) {
      setSettingsNotice({ type: 'err', text: 'অনুগ্রহ করে একটি সঠিক ছবি (JPG/PNG) নির্বাচন করুন।' });
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setSettingsNotice({ type: 'err', text: 'ছবির সাইজ ৩ MB-এর কম হতে হবে।' });
      return;
    }

    setAvatarUploading(true);
    const ext = file.name.split('.').pop() || 'jpg';
    const filePath = `${profile.id}-${Date.now()}.${ext}`;

    const { error: upErr } = await supabase.storage.from('avatars').upload(filePath, file, {
      upsert: true,
    });

    if (upErr) {
      setSettingsNotice({ type: 'err', text: 'ছবি আপলোড হয়নি: ' + upErr.message });
      setAvatarUploading(false);
      return;
    }

    const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(filePath);
    const publicUrl = urlData.publicUrl;

    const { error: profErr } = await supabase
      .from('profiles')
      .update({ avatar_url: publicUrl })
      .eq('id', profile.id);

    setAvatarUploading(false);
    if (!profErr) {
      setProfile({ ...profile, avatar_url: publicUrl });
      setProfiles((prev) => prev.map((p) => (p.id === profile.id ? { ...p, avatar_url: publicUrl } : p)));
      setSettingsNotice({ type: 'ok', text: 'মাশাআল্লাহ! আপনার প্রোফাইল ছবি সফলভাবে আপডেট হয়েছে।' });
    } else {
      setSettingsNotice({ type: 'err', text: 'ছবির লিংক সেভ হয়নি: ' + profErr.message });
    }
  }

  async function handleSaveBasicProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setSettingsNotice(null);
    if (!editName.trim() || !editDistrict.trim()) {
      setSettingsNotice({ type: 'err', text: 'নাম এবং জেলা ফাঁকা রাখা যাবে না।' });
      return;
    }
    setSavingProfileInfo(true);
    const { error } = await supabase
      .from('profiles')
      .update({ full_name: editName.trim(), district: editDistrict.trim() })
      .eq('id', profile.id);
    setSavingProfileInfo(false);

    if (!error) {
      setProfile({ ...profile, full_name: editName.trim(), district: editDistrict.trim() });
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === profile.id ? { ...p, full_name: editName.trim(), district: editDistrict.trim() } : p
        )
      );
      setSettingsNotice({ type: 'ok', text: 'আপনার নাম ও জেলার তথ্য আপডেট হয়েছে।' });
    } else {
      setSettingsNotice({ type: 'err', text: 'আপডেট হয়নি: ' + error.message });
    }
  }

  async function handleChangePhone(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setSettingsNotice(null);
    const clean = newPhoneInput.replace(/\D/g, '');
    if (clean.length < 11) {
      setSettingsNotice({ type: 'err', text: 'সঠিক ১১ সংখ্যার নতুন মোবাইল নম্বর লিখুন।' });
      return;
    }
    setSavingPhone(true);
    const { error } = await supabase.from('profiles').update({ phone: clean }).eq('id', profile.id);
    setSavingPhone(false);

    if (!error) {
      setProfile({ ...profile, phone: clean });
      setProfiles((prev) => prev.map((p) => (p.id === profile.id ? { ...p, phone: clean } : p)));
      setSettingsNotice({ type: 'ok', text: `আপনার মোবাইল নম্বর পরিবর্তন করে ${clean} করা হয়েছে।` });
    } else {
      setSettingsNotice({ type: 'err', text: 'মোবাইল নম্বর পরিবর্তন হয়নি: ' + error.message });
    }
  }

  async function handleUpdatePassword(e: React.FormEvent) {
    e.preventDefault();
    setSettingsNotice(null);
    if (newPasswordInput.length < 6) {
      setSettingsNotice({ type: 'err', text: 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' });
      return;
    }
    if (newPasswordInput !== confirmPasswordInput) {
      setSettingsNotice({ type: 'err', text: 'দুইটি পাসওয়ার্ড এক হয়নি, আবার মিলিয়ে লিখুন।' });
      return;
    }
    setSavingPassword(true);
    const { error } = await supabase.auth.updateUser({ password: newPasswordInput });
    setSavingPassword(false);

    if (!error) {
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      setSettingsNotice({ type: 'ok', text: 'আপনার পাসওয়ার্ড সফলভাবে রিসেট ও আপডেট হয়েছে!' });
    } else {
      setSettingsNotice({ type: 'err', text: 'পাসওয়ার্ড আপডেট হয়নি: ' + error.message });
    }
  }

  async function toggleDutyStatus() {
    if (!profile) return;
    const nextStatus = profile.duty_status === 'on_duty' ? 'free' : 'on_duty';
    const startedAt = nextStatus === 'on_duty' ? new Date().toISOString() : null;

    const { error } = await supabase
      .from('profiles')
      .update({ duty_status: nextStatus, duty_started_at: startedAt })
      .eq('id', profile.id);

    if (!error) {
      setProfile({ ...profile, duty_status: nextStatus, duty_started_at: startedAt });
      if (nextStatus === 'on_duty' && autoGpsEnabled && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(async (pos) => {
          lastSentPosRef.current = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            time: Date.now(),
          };
          await supabase.from('member_locations').upsert({
            user_id: profile.id,
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            source: 'live_gps',
            assigned_landmark_name: null,
            updated_at: new Date().toISOString(),
          });
        });
      }
    }
  }

  async function toggleNoticeAck(noticeId: string) {
    if (!profile) return;
    const alreadyAcked = noticeAcks.some((a) => a.notice_id === noticeId && a.user_id === profile.id);

    if (alreadyAcked) {
      setNoticeAcks((prev) => prev.filter((a) => !(a.notice_id === noticeId && a.user_id === profile.id)));
      await supabase.from('notice_acks').delete().eq('notice_id', noticeId).eq('user_id', profile.id);
    } else {
      const optimistic: NoticeAck = {
        notice_id: noticeId,
        user_id: profile.id,
        created_at: new Date().toISOString(),
      };
      setNoticeAcks((prev) => [...prev, optimistic]);
      const { error } = await supabase.from('notice_acks').insert({
        notice_id: noticeId,
        user_id: profile.id,
      });
      if (error) {
        setNoticeAcks((prev) => prev.filter((a) => !(a.notice_id === noticeId && a.user_id === profile.id)));
      }
    }
  }

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!newMessage.trim() || !profile || !selectedGroupId) return;
    const text = newMessage.trim();
    setNewMessage('');

    const { error } = await supabase.from('messages').insert({
      group_id: selectedGroupId,
      sender_id: profile.id,
      content: text,
    });
    if (error) {
      alert('মেসেজ পাঠানো যায়নি: ' + error.message);
    }
  }

  async function deleteMessage(messageId: string) {
    if (!confirm('এই মেসেজটি মুছে ফেলতে চান?')) return;
    const { error } = await supabase.from('messages').delete().eq('id', messageId);
    if (error) {
      alert('মেসেজ ডিলিট করা যায়নি: ' + error.message);
      return;
    }
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
  }

  async function sendDirectMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!newDmMessage.trim() || !profile || !selectedDmUserId) return;
    const text = newDmMessage.trim();
    setNewDmMessage('');

    const { data, error } = await supabase
      .from('direct_messages')
      .insert({
        sender_id: profile.id,
        receiver_id: selectedDmUserId,
        content: text,
      })
      .select()
      .single();

    if (error) {
      alert('ব্যক্তিগত মেসেজ পাঠানো যায়নি: ' + error.message);
      return;
    }
    if (data) {
      setDirectMessages((prev) =>
        prev.some((m) => m.id === data.id) ? prev : [...prev, data as DirectMessage]
      );
    }
  }

  async function deleteDirectMessage(messageId: string) {
    if (!confirm('এই ব্যক্তিগত মেসেজটি মুছে ফেলতে চান?')) return;
    const { error } = await supabase.from('direct_messages').delete().eq('id', messageId);
    if (error) {
      alert('মেসেজ ডিলিট করা যায়নি: ' + error.message);
      return;
    }
    setDirectMessages((prev) => prev.filter((m) => m.id !== messageId));
  }

  async function createGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!newGroupName.trim() || !profile) return;
    const { data, error } = await supabase
      .from('groups')
      .insert({ name: newGroupName.trim(), created_by: profile.id })
      .select()
      .single();

    if (!error && data) {
      setGroups((prev) => [...prev, data as Group]);
      setSelectedGroupId(data.id);
      setNewGroupName('');
      setShowNewGroupBox(false);
    } else if (error) {
      alert('গ্রুপ তৈরি করা যায়নি: ' + error.message);
    }
  }

  async function deleteGroup(groupId: string) {
    if (groups.length <= 1) {
      alert('অন্তত একটি গ্রুপ রাখা প্রয়োজন।');
      return;
    }
    if (!confirm('এই গ্রুপটি ও এর সব মেসেজ মুছে ফেলতে চান?')) return;
    const { error } = await supabase.from('groups').delete().eq('id', groupId);
    if (error) {
      alert('গ্রুপ ডিলিট করা যায়নি: ' + error.message);
      return;
    }
    const remaining = groups.filter((g) => g.id !== groupId);
    setGroups(remaining);
    if (selectedGroupId === groupId && remaining[0]) {
      setSelectedGroupId(remaining[0].id);
    }
  }

  async function handleGpsAttendance() {
    if (!profile) return;
    setAttendanceMsg(null);
    if (!navigator.geolocation) {
      setAttendanceMsg({ type: 'err', text: 'আপনার ফোনে লোকেশন (GPS) সাপোর্ট করছে না। দরবার পিন ব্যবহার করুন।' });
      return;
    }
    setGpsChecking(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const dist = calcMeters(
          pos.coords.latitude,
          pos.coords.longitude,
          ATROSHI_MOSQUE_LAT,
          ATROSHI_MOSQUE_LNG
        );
        if (dist <= MAX_DISTANCE_METERS) {
          await saveAttendance('GPS লোকেশন (বিশ্ব জাকের মঞ্জিল, আটরশি)');
        } else {
          setAttendanceMsg({
            type: 'err',
            text: `আপনি বর্তমানে বিশ্ব জাকের মঞ্জিল জামে মসজিদ থেকে প্রায় ${toBanglaDigits(Math.round(dist))} মিটার দূরে আছেন।`,
          });
        }
        setGpsChecking(false);
      },
      () => {
        setAttendanceMsg({
          type: 'err',
          text: 'লোকেশন অনুমতি পাওয়া যায়নি। ফোনের Location চালু করুন অথবা দরবার পিন দিন।',
        });
        setGpsChecking(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handlePinAttendance(e: React.FormEvent) {
    e.preventDefault();
    setAttendanceMsg(null);
    if (pinInput.trim() !== settings.darbar_pin) {
      setAttendanceMsg({ type: 'err', text: 'ভুল দরবার পিন! দরবারে উপস্থিত দায়িত্বশীল অ্যাডমিনের কাছ থেকে আজকের পিন জেনে নিন।' });
      return;
    }
    await saveAttendance('দরবার গোপন পিন');
    setPinInput('');
  }

  async function saveAttendance(method: string) {
    if (!profile) return;
    const today = new Date().toISOString().split('T')[0];
    const { error } = await supabase.from('attendance').insert({
      user_id: profile.id,
      check_in_date: today,
      method,
    });
    if (error) {
      if (error.code === '23505') {
        setAttendanceMsg({ type: 'ok', text: 'আজকের তারিখে আপনার দরবার হাজিরা ইতিমধ্যেই সম্পন্ন হয়েছে!' });
      } else {
        setAttendanceMsg({ type: 'err', text: 'হাজিরা সেভ হয়নি: ' + error.message });
      }
    } else {
      setAttendanceMsg({ type: 'ok', text: 'মাশাআল্লাহ! আজকের দরবার শরিফ উপস্থিতি সফলভাবে রেকর্ড হয়েছে।' });
      const { data } = await supabase.from('attendance').select('*').order('created_at', { ascending: false }).limit(50);
      if (data) setAttendances(data as AttendanceRecord[]);
    }
  }

  async function enableNotifications() {
    if (!('Notification' in window)) {
      alert('এই ব্রাউজারে নোটিফিকেশন সাপোর্ট করে না।');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      playGentleChime();
      new Notification('DSF Connect নোটিফিকেশন চালু হয়েছে', {
        body: 'এখন থেকে জরুরি বার্তা, ডিউটি আপডেট ও নির্ধারিত ডিউটির নোটিফিকেশন মোবাইলে পাবেন।',
        icon: '/dsf-logo.jpg',
      });
    }
  }

  async function claimFirstAdmin() {
    if (!profile) return;
    const hasAnyAdmin = profiles.some((p) => p.role === 'admin');
    if (hasAnyAdmin) {
      alert('ইতিমধ্যেই অ্যাডমিন নির্ধারিত আছে।');
      return;
    }
    const { error } = await supabase.from('profiles').update({ role: 'admin' }).eq('id', profile.id);
    if (!error) {
      setProfile({ ...profile, role: 'admin' });
      loadAllData(profile.id);
    }
  }

  function handleSelectNoticeImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] || null;
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('অনুগ্রহ করে একটি সঠিক ছবি (JPG/PNG/WEBP) নির্বাচন করুন।');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      alert('ছবির সাইজ ৪ MB-এর কম হতে হবে।');
      return;
    }
    setNoticeImageFile(file);
    setNoticeImagePreview(URL.createObjectURL(file));
  }

  function clearNoticeImage() {
    setNoticeImageFile(null);
    setNoticeImagePreview(null);
  }

  async function postNotice(e: React.FormEvent) {
    e.preventDefault();
    if (!noticeTitle.trim() || !noticeBody.trim() || !profile) return;
    setPostingNotice(true);

    let uploadedImageUrl: string | null = null;

    if (noticeImageFile) {
      const ext = noticeImageFile.name.split('.').pop() || 'jpg';
      const filePath = `${profile.id}-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('notice-images')
        .upload(filePath, noticeImageFile, { upsert: true });

      if (upErr) {
        alert('ছবি আপলোড হয়নি: ' + upErr.message);
        setPostingNotice(false);
        return;
      }

      const { data: urlData } = supabase.storage
        .from('notice-images')
        .getPublicUrl(filePath);
      uploadedImageUrl = urlData.publicUrl;
    }

    const { error } = await supabase.from('notices').insert({
      title: noticeTitle.trim(),
      body: noticeBody.trim(),
      image_url: uploadedImageUrl,
      created_by: profile.id,
    });

    setPostingNotice(false);

    if (!error) {
      setNoticeTitle('');
      setNoticeBody('');
      clearNoticeImage();
      playGentleChime();
      alert('জরুরি নোটিশ পাঠানো হয়েছে!');
      if (userId) loadAllData(userId);
    } else {
      alert('নোটিশ প্রকাশ করা যায়নি: ' + error.message);
    }
  }

  async function deleteNotice(id: string) {
    if (!confirm('এই জরুরি ঘোষণাটি মুছে ফেলতে চান?')) return;
    const { error } = await supabase.from('notices').delete().eq('id', id);
    if (error) {
      alert('নোটিশ মুছে ফেলা যায়নি: ' + error.message);
      return;
    }
    setNotices((prev) => prev.filter((n) => n.id !== id));
    setNoticeAcks((prev) => prev.filter((a) => a.notice_id !== id));
    setNoticeViews((prev) => prev.filter((v) => v.notice_id !== id));
    if (userId) loadAllData(userId);
  }

  async function addGuideline(e: React.FormEvent) {
    e.preventDefault();
    if (!guidelineInput.trim() || !profile) return;
    const { error } = await supabase.from('guidelines').insert({
      content: guidelineInput.trim(),
      sort_order: guidelines.length + 1,
      created_by: profile.id,
    });
    if (!error && userId) {
      setGuidelineInput('');
      loadAllData(userId);
    } else if (error) {
      alert('নির্দেশনা সেভ হয়নি: ' + error.message);
    }
  }

  async function deleteGuideline(id: string) {
    if (!confirm('এই স্থায়ী নির্দেশনাটি মুছে ফেলতে চান?')) return;
    await supabase.from('guidelines').delete().eq('id', id);
    if (userId) loadAllData(userId);
  }

  async function addEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!eventTitle.trim() || !eventDate) return;
    const { error } = await supabase.from('events').insert({
      title: eventTitle.trim(),
      event_date: new Date(eventDate).toISOString(),
      bangla_date_info: eventBanglaInfo.trim() || null,
      notes: eventNotes.trim() || null,
    });
    if (!error && userId) {
      setEventTitle('');
      setEventDate('');
      setEventBanglaInfo('');
      setEventNotes('');
      loadAllData(userId);
    }
  }

  async function deleteEvent(id: string) {
    if (!confirm('এই ইভেন্টটি মুছে ফেলতে চান?')) return;
    await supabase.from('events').delete().eq('id', id);
    if (userId) loadAllData(userId);
  }

  async function updateAppSettings(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase
      .from('app_settings')
      .update({
        reference_code: editRefCode.trim(),
        darbar_pin: editDarbarPin.trim(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1);
    if (!error) {
      setSettings({ reference_code: editRefCode.trim(), darbar_pin: editDarbarPin.trim() });
      alert('রেফারেন্স কোড ও দরবার হাজিরা পিন আপডেট হয়েছে!');
    }
  }

  async function toggleBanUser(target: Profile) {
    if (target.id === profile?.id) return;
    const nextBan = !target.is_banned;
    if (!confirm(`${target.full_name}-কে ${nextBan ? 'অ্যাপ থেকে রিমুভ/ব্যান' : 'পুনরায় চালু'} করতে চান?`)) return;
    await supabase.from('profiles').update({ is_banned: nextBan }).eq('id', target.id);
    if (userId) loadAllData(userId);
  }

  async function toggleAdminRole(target: Profile) {
    if (target.id === profile?.id) return;
    const nextRole = target.role === 'admin' ? 'member' : 'admin';
    await supabase.from('profiles').update({ role: nextRole }).eq('id', target.id);
    if (userId) loadAllData(userId);
  }

  const upcomingEvents = events.filter((ev) => new Date(ev.event_date).getTime() > nowMs);
  const nextEvent = upcomingEvents[0] || events[0];

  function getCountdownParts(targetIso?: string) {
    if (!targetIso) return { months: 0, days: 0, hours: 0, minutes: 0, seconds: 0 };
    const diffMs = Math.max(0, new Date(targetIso).getTime() - nowMs);
    const totalSeconds = Math.floor(diffMs / 1000);
    const seconds = totalSeconds % 60;
    const totalMinutes = Math.floor(totalSeconds / 60);
    const minutes = totalMinutes % 60;
    const totalHours = Math.floor(totalMinutes / 60);
    const hours = totalHours % 24;
    const totalDays = Math.floor(totalHours / 24);
    const months = Math.floor(totalDays / 30);
    const days = totalDays % 30;
    return { months, days, hours, minutes, seconds };
  }

  const countdown = getCountdownParts(nextEvent?.event_date);
  const onDutyMembers = profiles.filter((p) => p.duty_status === 'on_duty' && !p.is_banned);
  const activeMembers = profiles.filter((p) => !p.is_banned);
  const dmContacts = activeMembers.filter(
    (p) =>
      p.id !== profile?.id &&
      (p.full_name.toLowerCase().includes(dmSearch.toLowerCase()) ||
        p.district.toLowerCase().includes(dmSearch.toLowerCase()))
  );
  const selectedDmUser = profiles.find((p) => p.id === selectedDmUserId) || null;
  const hasAnyAdmin = profiles.some((p) => p.role === 'admin');

  const containerWidthClass =
    viewMode === 'desktop'
      ? 'max-w-7xl'
      : viewMode === 'mobile'
      ? 'max-w-[430px] mx-auto border-x border-amber-500/20'
      : 'max-w-5xl';

  if (showInstallGate) {
    return (
      <div className="min-h-screen bg-[#060807] text-white flex flex-col justify-between p-4 sm:p-6">
        <div className="max-w-md w-full mx-auto my-auto bg-[#0d1210] border border-emerald-500/35 rounded-3xl p-6 shadow-[0_0_45px_rgba(16,185,129,0.14)] space-y-6">
          <div className="flex items-center justify-between text-[11px] font-bold text-emerald-300">
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30">
              DSF Official App Store
            </span>
            <span className="text-amber-300">ফ্রি • অফিশিয়াল</span>
          </div>

          <div className="flex items-center gap-4">
            <img
              src="/dsf-logo.jpg"
              alt="DSF Connect"
              className="w-20 h-20 rounded-2xl border-2 border-amber-400/60 bg-black object-contain p-1 shrink-0 shadow-lg"
            />
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-black text-amber-300 leading-normal py-0.5 truncate">
                DSF Connect
              </h1>
              <p className="text-xs text-emerald-300 font-bold mt-0.5">
                দরবার স্পেশাল ফোর্স • আটরশি
              </p>
              <div className="flex items-center gap-2 mt-2 text-[11px] text-gray-300 font-semibold">
                <span className="inline-flex items-center gap-1 text-amber-300 font-extrabold">
                  ৫.০ <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                </span>
                <span>•</span>
                <span>ডিউটি ও লাইভ ম্যাপ</span>
              </div>
            </div>
          </div>

          <div className="bg-black/65 border border-zinc-800 rounded-2xl p-4 space-y-2">
            <p className="text-xs text-gray-200 leading-relaxed">
              ডিউটি চার্ট, লোকেশন ম্যাপ, জরুরি ঘোষণা ও দরবার হাজিরার জন্য <b>DSF Connect</b> অ্যাপটি ফোনে ইনস্টল করুন।
            </p>
            {isIosDevice && (
              <p className="text-[11px] text-amber-300 font-semibold leading-relaxed">
                iPhone-এ Safari-এর Share (↑) বাটনে চেপে “Add to Home Screen” সিলেক্ট করুন।
              </p>
            )}
          </div>

          {installState === 'installing' && (
            <div className="bg-black/80 border border-emerald-500/40 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span className="text-emerald-300">DSF Connect ইনস্টল হচ্ছে...</span>
                <span className="text-amber-300 tabular-nums">
                  {toBanglaDigits(secondsLeft)} সেকেন্ড বাকি ({toBanglaDigits(installProgress)}%)
                </span>
              </div>
              <div className="w-full h-3 bg-zinc-900 rounded-full overflow-hidden border border-zinc-800">
                <div
                  className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-yellow-400 transition-all duration-150"
                  style={{ width: `${installProgress}%` }}
                />
              </div>
              <p className="text-[11px] text-gray-400">
                ইনস্টল শেষ হতে আর মাত্র {toBanglaDigits(secondsLeft)} সেকেন্ড বাকি আছে।
              </p>
            </div>
          )}

          {installState === 'done' && (
            <div className="bg-emerald-950/70 border border-emerald-400 rounded-2xl p-4 space-y-3">
              <p className="text-xs sm:text-sm font-extrabold text-emerald-200">
                ইনস্টল সম্পন্ন হয়েছে! এখন আপনার ফোনের হোম স্ক্রিনে <b>DSF Connect</b> অ্যাপটি পাবেন।
              </p>
              <button
                type="button"
                onClick={enterMainAppFromGate}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-black font-black text-xs sm:text-sm shadow-lg hover:brightness-110 transition"
              >
                DSF Connect খুলুন
              </button>
            </div>
          )}

          {installState !== 'done' && (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleStartStoreInstall}
                disabled={installState === 'installing'}
                className="w-full py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-70 text-black font-black text-sm flex items-center justify-center gap-2 shadow-lg transition"
              >
                <Download className="w-4 h-4" />
                {installState === 'installing'
                  ? `ইনস্টল হচ্ছে (${toBanglaDigits(secondsLeft)}s বাকি)...`
                  : 'Install DSF Connect App'}
              </button>

              <button
                type="button"
                onClick={enterMainAppFromGate}
                className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-gray-300 font-bold text-xs transition"
              >
                সরাসরি ওয়েবসাইটে যান
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#070908] text-amber-400 flex flex-col items-center justify-center p-6">
        <Shield className="w-14 h-14 animate-pulse text-amber-400 mb-3" />
        <p className="text-lg font-bold tracking-wide">DSF Connect লোড হচ্ছে...</p>
      </div>
    );
  }

  if (profile?.is_banned) {
    return (
      <div className="min-h-screen bg-[#070908] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-red-950/40 border border-red-500/50 rounded-2xl p-8 text-center shadow-2xl">
          <AlertTriangle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-red-400 mb-2">প্রবেশাধিকার স্থগিত</h1>
          <p className="text-sm text-gray-300 mb-6 leading-relaxed">
            অ্যাডমিন প্যানেল কর্তৃক আপনার DSF Connect অ্যাকাউন্টটি স্থগিত বা রিমুভ করা হয়েছে। পুনরায় যুক্ত হতে দায়িত্বশীল অ্যাডমিনের সাথে যোগাযোগ করুন।
          </p>
          <button
            onClick={handleFullLogoutAndReset}
            className="px-6 py-2.5 bg-red-600 hover:bg-red-700 rounded-xl font-bold text-sm"
          >
            লগআউট করুন
          </button>
        </div>
      </div>
    );
  }

  if (!userId || !profile) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#060807] via-[#0b130f] to-[#060807] text-white flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-[#0d1210]/90 border border-amber-500/40 rounded-3xl p-6 sm:p-8 shadow-[0_0_40px_rgba(234,179,8,0.15)]">
          <div className="text-center mb-6">
            <img
              src="/dsf-logo.jpg"
              alt="DSF Logo"
              className="w-24 h-24 object-contain mx-auto mb-3 rounded-2xl border border-amber-400/40 bg-black p-1 shadow-lg"
            />
            <h1 className="text-2xl sm:text-3xl font-extrabold text-amber-300 leading-normal py-0.5">
              DSF Connect
            </h1>
            <p className="text-xs sm:text-sm text-emerald-300 mt-1">
              বিশ্ব জাকের মঞ্জিল, আটরশি • দরবার স্পেশাল ফোর্স
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 bg-black/60 p-1 rounded-xl border border-amber-500/20 mb-6">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthError('');
                setAuthInfo('');
              }}
              className={`py-2.5 rounded-lg text-sm font-bold transition ${
                authMode === 'login'
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-black shadow'
                  : 'text-gray-300 hover:text-white'
              }`}
            >
              লগইন করুন
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setAuthError('');
                setAuthInfo('');
              }}
              className={`py-2.5 rounded-lg text-sm font-bold transition ${
                authMode === 'register'
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-black shadow'
                  : 'text-gray-300 hover:text-white'
              }`}
            >
              নতুন রেজিস্ট্রেশন
            </button>
          </div>

          <form onSubmit={handleAuth} className="space-y-4">
            {authMode === 'register' && (
              <>
                <div>
                  <label className="block text-xs text-amber-300 font-semibold mb-1">আপনার পূর্ণ নাম *</label>
                  <input
                    type="text"
                    required
                    placeholder="যেমন: মোঃ মাহিন হাসান"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full bg-black/70 border border-emerald-700/60 focus:border-amber-400 rounded-xl px-4 py-3 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-amber-300 font-semibold mb-1">নিজ জেলা *</label>
                  <input
                    type="text"
                    required
                    placeholder="যেমন: ফরিদপুর / ঢাকা / ব্রাহ্মণবাড়িয়া"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full bg-black/70 border border-emerald-700/60 focus:border-amber-400 rounded-xl px-4 py-3 text-sm outline-none"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs text-amber-300 font-semibold mb-1">মোবাইল নম্বর (১১ সংখ্যা) *</label>
              <input
                type="tel"
                required
                placeholder="01XXXXXXXXX"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full bg-black/70 border border-emerald-700/60 focus:border-amber-400 rounded-xl px-4 py-3 text-sm outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs text-amber-300 font-semibold">পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর) *</label>
                {authMode === 'login' && (
                  <button
                    type="button"
                    onClick={handleForgotPasswordInfo}
                    className="text-[11px] text-sky-300 hover:text-sky-200 underline"
                  >
                    পাসওয়ার্ড রিসেট?
                  </button>
                )}
              </div>
              <input
                type="password"
                required
                minLength={6}
                placeholder="******"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-black/70 border border-emerald-700/60 focus:border-amber-400 rounded-xl px-4 py-3 text-sm outline-none"
              />
            </div>

            {authMode === 'register' && (
              <div>
                <label className="block text-xs text-amber-300 font-semibold mb-1">
                  DSF রেফারেন্স কোড *
                </label>
                <input
                  type="text"
                  required
                  placeholder="দায়িত্বশীল ভাইয়ের দেওয়া কোড লিখুন"
                  value={referenceInput}
                  onChange={(e) => setReferenceInput(e.target.value)}
                  className="w-full bg-black/70 border border-amber-500/50 focus:border-amber-400 rounded-xl px-4 py-3 text-sm outline-none"
                />
              </div>
            )}

            {authError && (
              <div className="bg-red-950/70 border border-red-500/50 text-red-300 text-xs p-3 rounded-xl">
                {authError}
              </div>
            )}

            {authInfo && (
              <div className="bg-sky-950/60 border border-sky-400/50 text-sky-200 text-xs p-3 rounded-xl leading-relaxed">
                {authInfo}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-black font-extrabold text-sm shadow-lg hover:brightness-110 transition"
            >
              {authLoading
                ? 'অপেক্ষা করুন...'
                : authMode === 'login'
                ? 'প্রবেশ করুন'
                : 'রেজিস্ট্রেশন সম্পন্ন করুন'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen bg-gradient-to-b from-[#060807] via-[#0a110e] to-[#060807] text-white pb-24 ${
        largeTextMode ? 'text-[16px]' : ''
      }`}
    >
      <header className="sticky top-0 z-30 bg-[#080b0a]/95 backdrop-blur border-b border-amber-500/30 px-3 sm:px-4 py-2.5 shadow-lg">
        <div className={`${containerWidthClass} mx-auto flex items-center justify-between gap-2`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/dsf-logo.jpg"
              alt="DSF Connect"
              className="w-10 h-10 rounded-xl border border-amber-400/50 bg-black object-contain p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-base sm:text-lg font-extrabold text-amber-300 leading-normal py-0.5 truncate">
                  DSF Connect
                </h1>
                {profile.role === 'admin' && (
                  <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-400/40 px-1.5 py-0.5 rounded-full font-bold shrink-0">
                    অ্যাডমিন
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-emerald-300 truncate">
                {profile.full_name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={toggleDutyStatus}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl text-[11px] sm:text-xs font-extrabold border transition shadow touch-manipulation ${
                profile.duty_status === 'on_duty'
                  ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200 shadow-emerald-500/20'
                  : 'bg-zinc-900 border-amber-500/30 text-amber-300 hover:bg-zinc-800'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  profile.duty_status === 'on_duty' ? 'bg-emerald-400 animate-ping' : 'bg-gray-500'
                }`}
              />
              {profile.duty_status === 'on_duty'
                ? `On Duty (${formatDurationBn(profile.duty_started_at, nowMs)})`
                : 'ডিউটি শুরু'}
            </button>

            <button
              onClick={() => setActiveTab('settings')}
              title="সেটিংস"
              className={`min-w-[36px] min-h-[36px] flex items-center justify-center p-2 rounded-xl border transition touch-manipulation ${
                activeTab === 'settings'
                  ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                  : 'bg-zinc-900 border-zinc-700 text-gray-300 hover:text-white'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>

            {profile.role === 'admin' && (
              <button
                onClick={() => setActiveTab('admin')}
                title="অ্যাডমিন প্যানেল"
                className={`min-w-[36px] min-h-[36px] flex items-center justify-center p-2 rounded-xl border transition touch-manipulation ${
                  activeTab === 'admin'
                    ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                }`}
              >
                <Lock className="w-4 h-4" />
              </button>
            )}

            <button
              onClick={enableNotifications}
              title="নোটিফিকেশন চালু করুন"
              className="hidden sm:inline-flex p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 hover:bg-amber-500/20"
            >
              <Bell className="w-4 h-4" />
            </button>

            <button
              onClick={handleFullLogoutAndReset}
              title="লগআউট ও ক্যাশ পরিষ্কার"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center p-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 hover:bg-red-500/20 touch-manipulation"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className={`${containerWidthClass} mx-auto px-3 sm:px-4 pt-4 space-y-5`}>
        {myDutyAlert && (
          <div className="bg-gradient-to-r from-emerald-950 to-amber-950 border-2 border-emerald-400 rounded-2xl p-4 flex items-start justify-between gap-3 shadow-2xl">
            <div>
              <p className="text-xs font-black text-amber-300 uppercase">নতুন ডিউটি নির্দেশনা</p>
              <h4 className="text-sm sm:text-base font-extrabold text-white mt-0.5">{myDutyAlert.title}</h4>
              <p className="text-xs text-emerald-200 mt-1">{myDutyAlert.body}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('duty');
                  setMyDutyAlert(null);
                }}
                className="px-3 py-1.5 rounded-xl bg-emerald-400 text-black font-extrabold text-xs"
              >
                চার্ট দেখুন
              </button>
              <button
                type="button"
                onClick={() => setMyDutyAlert(null)}
                className="px-2.5 py-1.5 rounded-xl bg-black/50 text-gray-300 text-xs"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {!hasAnyAdmin && (
          <div className="bg-amber-500/15 border border-amber-400 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm">
              <p className="font-bold text-amber-300">অ্যাপে এখনো কোনো অ্যাডমিন সেট করা নেই</p>
              <p className="text-xs text-gray-300">আপনি এই অ্যাপের নির্মাতা হলে নিচের বাটনে চেপে প্রধান অ্যাডমিন হয়ে যান।</p>
            </div>
            <button
              onClick={claimFirstAdmin}
              className="px-4 py-2 bg-amber-400 text-black font-extrabold text-xs rounded-xl shadow"
            >
              প্রধান অ্যাডমিন হোন
            </button>
          </div>
        )}

        {activeTab === 'home' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => setActiveTab('guidelines')}
                className="bg-[#0e1512] hover:bg-[#14201b] border border-amber-500/35 rounded-2xl p-3 flex items-center gap-2.5 text-left transition touch-manipulation"
              >
                <BookOpen className="w-5 h-5 text-amber-300 shrink-0" />
                <div>
                  <p className="text-xs font-extrabold text-white">নির্দেশনা</p>
                  <p className="text-[10px] text-amber-300/90">স্থায়ী নিয়মাবলি</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('members')}
                className="bg-[#0e1512] hover:bg-[#14201b] border border-emerald-500/35 rounded-2xl p-3 flex items-center gap-2.5 text-left transition touch-manipulation"
              >
                <Users className="w-5 h-5 text-emerald-300 shrink-0" />
                <div>
                  <p className="text-xs font-extrabold text-white">সদস্য ({toBanglaDigits(activeMembers.length)})</p>
                  <p className="text-[10px] text-emerald-300/90">DSF তালিকা</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="bg-[#0e1512] hover:bg-[#14201b] border border-sky-500/35 rounded-2xl p-3 flex items-center gap-2.5 text-left transition touch-manipulation"
              >
                <Settings className="w-5 h-5 text-sky-300 shrink-0" />
                <div>
                  <p className="text-xs font-extrabold text-white">সেটিংস</p>
                  <p className="text-[10px] text-sky-300/90">ছবি ও পাসওয়ার্ড</p>
                </div>
              </button>

              {profile.role === 'admin' ? (
                <button
                  type="button"
                  onClick={() => setActiveTab('admin')}
                  className="bg-[#181012] hover:bg-[#241619] border border-rose-500/40 rounded-2xl p-3 flex items-center gap-2.5 text-left transition touch-manipulation"
                >
                  <Lock className="w-5 h-5 text-rose-400 shrink-0" />
                  <div>
                    <p className="text-xs font-extrabold text-white">অ্যাডমিন প্যানেল</p>
                    <p className="text-[10px] text-rose-300/90">গ্রুপ ও নোটিশ</p>
                  </div>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={enableNotifications}
                  className="bg-[#0e1512] hover:bg-[#14201b] border border-amber-500/35 rounded-2xl p-3 flex items-center gap-2.5 text-left transition touch-manipulation"
                >
                  <Bell className="w-5 h-5 text-amber-300 shrink-0" />
                  <div>
                    <p className="text-xs font-extrabold text-white">নোটিফিকেশন</p>
                    <p className="text-[10px] text-amber-300/90">অ্যালার্ট চালু</p>
                  </div>
                </button>
              )}
            </div>

            {nextEvent && (
              <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#121a16] via-[#0d1612] to-[#1b1407] border border-amber-400/50 p-5 sm:p-6 shadow-[0_0_35px_rgba(234,179,8,0.18)]">
                <div className="flex items-center gap-2 text-amber-400 text-xs font-bold mb-2">
                  <Sparkles className="w-4 h-4" />
                  <span>আসন্ন পবিত্র মাহফিল ও ইভেন্ট কাউন্টডাউন</span>
                </div>
                <h2 className="text-lg sm:text-2xl font-extrabold text-white mb-1">{nextEvent.title}</h2>
                {nextEvent.bangla_date_info && (
                  <p className="text-xs sm:text-sm text-emerald-300 font-semibold mb-4">{nextEvent.bangla_date_info}</p>
                )}

                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 max-w-2xl">
                  <div className="bg-black/70 border border-amber-500/40 rounded-2xl p-3 text-center">
                    <div className="text-xl sm:text-3xl font-black text-amber-400">
                      {toBanglaDigits(countdown.months)}
                    </div>
                    <div className="text-[11px] sm:text-xs text-gray-300 font-semibold mt-1">মাস বাকি</div>
                  </div>
                  <div className="bg-black/70 border border-emerald-500/40 rounded-2xl p-3 text-center">
                    <div className="text-xl sm:text-3xl font-black text-emerald-400">
                      {toBanglaDigits(countdown.days)}
                    </div>
                    <div className="text-[11px] sm:text-xs text-gray-300 font-semibold mt-1">দিন বাকি</div>
                  </div>
                  <div className="bg-black/70 border border-sky-500/40 rounded-2xl p-3 text-center">
                    <div className="text-xl sm:text-3xl font-black text-sky-400">
                      {toBanglaDigits(countdown.hours)}
                    </div>
                    <div className="text-[11px] sm:text-xs text-gray-300 font-semibold mt-1">ঘণ্টা বাকি</div>
                  </div>
                  <div className="bg-black/70 border border-purple-500/40 rounded-2xl p-3 text-center">
                    <div className="text-xl sm:text-3xl font-black text-purple-400">
                      {toBanglaDigits(countdown.minutes)}
                    </div>
                    <div className="text-[11px] sm:text-xs text-gray-300 font-semibold mt-1">মিনিট বাকি</div>
                  </div>
                  <div className="col-span-2 sm:col-span-1 bg-black/70 border border-red-500/40 rounded-2xl p-3 text-center">
                    <div className="text-xl sm:text-3xl font-black text-rose-400 tabular-nums">
                      {toBanglaDigits(countdown.seconds)}
                    </div>
                    <div className="text-[11px] sm:text-xs text-gray-300 font-semibold mt-1">সেকেন্ড বাকি</div>
                  </div>
                </div>
              </div>
            )}

            <div className="bg-gradient-to-r from-[#0e1918] to-[#111c14] border border-sky-500/35 rounded-2xl p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] text-sky-300 font-bold">আটরশি দরবার শরিফ আবহাওয়া</p>
                <p className="text-sm sm:text-base font-extrabold text-white mt-0.5">
                  {weather
                    ? `${weather.label}${
                        typeof weather.humidity === 'number'
                          ? ` • আর্দ্রতা ${toBanglaDigits(weather.humidity)}%`
                          : ''
                      }`
                    : 'আবহাওয়া আপডেট হচ্ছে...'}
                </p>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-amber-300 tabular-nums">
                {weather ? `${toBanglaDigits(weather.tempC)}°C` : '—'}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="bg-[#0e1411] border border-emerald-500/30 rounded-2xl p-4">
                <p className="text-xs text-gray-400">বর্তমানে অন ডিউটি</p>
                <p className="text-2xl font-extrabold text-emerald-400 mt-1">
                  {toBanglaDigits(onDutyMembers.length)} জন
                </p>
              </div>
              <div className="bg-[#0e1411] border border-amber-500/30 rounded-2xl p-4">
                <p className="text-xs text-gray-400">মোট DSF সদস্য</p>
                <p className="text-2xl font-extrabold text-amber-400 mt-1">
                  {toBanglaDigits(activeMembers.length)} জন
                </p>
              </div>
              <div className="col-span-2 sm:col-span-1 bg-[#0e1411] border border-red-500/30 rounded-2xl p-4">
                <p className="text-xs text-gray-400">আপনার বর্তমান অবস্থা</p>
                <p className="text-base font-extrabold text-white mt-1">
                  {profile.duty_status === 'on_duty'
                    ? `ডিউটি চলছে (${formatDurationBn(profile.duty_started_at, nowMs)})`
                    : 'ফ্রি / বিশ্রাম'}
                </p>
              </div>
            </div>

            <div className="bg-[#0d1210] border border-red-500/30 rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-base font-extrabold text-rose-400 flex items-center gap-2">
                  <Bell className="w-4 h-4" />
                  জরুরি ঘোষণা ও ডিউটি বার্তা
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('guidelines')}
                  className="text-[11px] px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 font-bold hover:bg-amber-500/25"
                >
                  স্থায়ী নির্দেশনা →
                </button>
              </div>

              {notices.length === 0 ? (
                <p className="text-xs text-gray-400">এখনো কোনো জরুরি ঘোষণা দেওয়া হয়নি।</p>
              ) : (
                <div className="space-y-3">
                  {notices.map((n) => {
                    const acksForThis = noticeAcks.filter((a) => a.notice_id === n.id);
                    const viewsForThis = noticeViews.filter((v) => v.notice_id === n.id);
                    const hasMineAck = acksForThis.some((a) => a.user_id === profile.id);
                    const isExpanded = expandedAckNoticeId === n.id;

                    return (
                      <div key={n.id} className="bg-black/60 border border-red-500/25 rounded-2xl p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="font-bold text-sm sm:text-base text-amber-300">{n.title}</h4>
                            <span className="text-[11px] text-gray-400">
                              {new Date(n.created_at).toLocaleString('bn-BD', {
                                day: 'numeric',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>

                          {profile.role === 'admin' && (
                            <button
                              onClick={() => deleteNotice(n.id)}
                              className="text-red-400 hover:text-red-300 p-1"
                              title="নোটিশ মুছে ফেলুন"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        <p className="text-xs sm:text-sm text-gray-100 leading-relaxed">{n.body}</p>

                        {n.image_url && (
                          <div className="rounded-2xl overflow-hidden border border-amber-500/30 bg-black/70">
                            <img
                              src={n.image_url}
                              alt={n.title}
                              className="w-full max-h-80 object-contain mx-auto"
                            />
                          </div>
                        )}

                        <div className="pt-3 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-2.5">
                          <button
                            type="button"
                            onClick={() => toggleNoticeAck(n.id)}
                            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold border transition touch-manipulation ${
                              hasMineAck
                                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 shadow-sm'
                                : 'bg-zinc-900 border-amber-500/40 text-amber-300 hover:bg-zinc-800'
                            }`}
                          >
                            <ThumbsUp className="w-4 h-4" />
                            {hasMineAck ? 'বুঝেছি ✓' : 'বুঝেছি (রিঅ্যাক্ট দিন)'}
                          </button>

                          <button
                            type="button"
                            onClick={() => setExpandedAckNoticeId(isExpanded ? null : n.id)}
                            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/50 text-sky-200 text-xs sm:text-sm font-extrabold transition touch-manipulation"
                          >
                            <Eye className="w-4 h-4 text-sky-300" />
                            <span>দেখেছেন: {toBanglaDigits(viewsForThis.length)} জন</span>
                            <span className="text-[11px] text-amber-300 underline ml-1">
                              {isExpanded ? 'বন্ধ করুন' : 'তালিকা'}
                            </span>
                          </button>
                        </div>

                        {isExpanded && (
                          <div className="bg-zinc-950/95 border border-sky-500/35 rounded-2xl p-3.5 space-y-2 text-xs">
                            <p className="text-xs text-sky-300 font-extrabold mb-1.5 flex items-center gap-1.5">
                              <Eye className="w-4 h-4" />
                              যারা নোটিশটি দেখেছেন ({toBanglaDigits(viewsForThis.length)} জন) • রিঅ্যাক্ট:{' '}
                              {toBanglaDigits(acksForThis.length)} জন:
                            </p>
                            {viewsForThis.length === 0 ? (
                              <p className="text-xs text-gray-400">এখনো কেউ দেখেনি।</p>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {viewsForThis.map((vw) => {
                                  const m = profiles.find((p) => p.id === vw.user_id);
                                  const reacted = acksForThis.some((a) => a.user_id === vw.user_id);
                                  return (
                                    <span
                                      key={vw.user_id}
                                      className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${
                                        reacted
                                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                                          : 'bg-sky-500/15 border-sky-400/40 text-sky-200'
                                      }`}
                                    >
                                      {reacted ? '👍 ' : '👁️ '}
                                      {m?.full_name || 'সদস্য'} ({m?.district || 'DSF'})
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-[#0d1210] border border-amber-500/30 rounded-2xl p-4 sm:p-5">
              <h3 className="text-base font-extrabold text-amber-300 flex items-center gap-2 mb-4">
                <Calendar className="w-4 h-4" />
                বাৎসরিক দরবার শরিফ ও ইসলামি ইভেন্ট ক্যালেন্ডার
              </h3>
              <div className="space-y-3">
                {events.map((ev) => {
                  const isPast = new Date(ev.event_date).getTime() < nowMs;
                  return (
                    <div
                      key={ev.id}
                      className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                        ev.is_featured
                          ? 'bg-amber-500/10 border-amber-400/50'
                          : isPast
                          ? 'bg-black/30 border-zinc-800 opacity-60'
                          : 'bg-black/60 border-emerald-700/30'
                      }`}
                    >
                      <div>
                        <p className="font-bold text-sm text-white">{ev.title}</p>
                        {ev.bangla_date_info && (
                          <p className="text-xs text-emerald-300 mt-0.5">{ev.bangla_date_info}</p>
                        )}
                        {ev.notes && <p className="text-[11px] text-gray-400 mt-0.5">{ev.notes}</p>}
                      </div>
                      <div className="text-right">
                        <span className="inline-block px-3 py-1 rounded-lg bg-black border border-amber-500/30 text-xs font-bold text-amber-300">
                          {new Date(ev.event_date).toLocaleDateString('bn-BD', {
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric',
                          })}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'duty' && (
          <PublicDutyRosterTab
            currentUserId={profile.id}
            profiles={profiles}
            squads={dutySquads}
            squadMembers={dutySquadMembers}
            isAdmin={profile.role === 'admin'}
            onGoToAdmin={() => setActiveTab('admin')}
          />
        )}

        {activeTab === 'guidelines' && (
          <div className="space-y-5">
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0e1914] via-[#0b1310] to-[#1a1408] border-2 border-amber-400/60 p-5 sm:p-7 shadow-[0_0_35px_rgba(245,158,11,0.16)]">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-4 border-b border-amber-500/25">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-amber-400/15 border border-amber-400/50 flex items-center justify-center">
                    <BookOpen className="w-6 h-6 text-amber-300" />
                  </div>
                  <div>
                    <h2 className="text-xl sm:text-2xl font-extrabold tracking-wide text-amber-300">
                      নির্দেশনা
                    </h2>
                    <p className="text-xs text-emerald-300 font-semibold">
                      দরবার স্পেশাল ফোর্স (DSF) • স্থায়ী ও পালনীয় নিয়মাবলি
                    </p>
                  </div>
                </div>
                <span className="px-3.5 py-1.5 rounded-full bg-red-500/20 border border-red-400/50 text-rose-300 text-xs font-extrabold">
                  সকল DSF-এর জন্য বাধ্যতামূলক
                </span>
              </div>

              {guidelines.length === 0 ? (
                <p className="text-sm text-gray-400 py-6 text-center">
                  এখনো কোনো স্থায়ী নির্দেশনা যুক্ত করা হয়নি।
                </p>
              ) : (
                <ol className="space-y-3">
                  {guidelines.map((g, idx) => (
                    <li
                      key={g.id}
                      className="flex items-start gap-3.5 bg-black/60 border border-emerald-700/40 rounded-2xl p-4 shadow"
                    >
                      <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-yellow-500 text-black font-black text-sm flex items-center justify-center shrink-0 mt-0.5 shadow">
                        {toBanglaDigits(idx + 1)}
                      </span>
                      <p className="text-sm sm:text-base text-gray-100 font-medium leading-relaxed tracking-wide">
                        {g.content}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        )}

        {activeTab === 'map' && (
          <Darbar3DMap
            currentUser={profile}
            profiles={profiles}
            landmarks={landmarks}
            locations={memberLocations}
            onRefresh={() => userId && loadAllData(userId)}
          />
        )}

        {activeTab === 'chat' && (
          <div className="bg-[#0d1210] border border-amber-500/30 rounded-3xl overflow-hidden flex flex-col h-[78vh] shadow-2xl">
            <div className="grid grid-cols-2 gap-2 p-2.5 bg-[#070a08] border-b border-amber-500/20">
              <button
                type="button"
                onClick={() => setChatMode('group')}
                className={`py-2 rounded-xl text-xs font-extrabold transition ${
                  chatMode === 'group'
                    ? 'bg-amber-400 text-black'
                    : 'bg-zinc-900 text-gray-300 hover:bg-zinc-800'
                }`}
              >
                গ্রুপ / কমিউনিটি
              </button>
              <button
                type="button"
                onClick={() => setChatMode('dm')}
                className={`py-2 rounded-xl text-xs font-extrabold transition ${
                  chatMode === 'dm'
                    ? 'bg-emerald-400 text-black'
                    : 'bg-zinc-900 text-gray-300 hover:bg-zinc-800'
                }`}
              >
                ব্যক্তিগত (1-to-1)
              </button>
            </div>

            {chatMode === 'group' ? (
              <>
                <div className="p-3 bg-[#090d0b] border-b border-amber-500/20 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {groups.map((g) => (
                      <div
                        key={g.id}
                        className={`inline-flex items-center rounded-full border transition shrink-0 ${
                          selectedGroupId === g.id
                            ? 'bg-amber-400 text-black border-amber-300'
                            : 'bg-zinc-900 text-gray-300 border-zinc-800 hover:bg-zinc-800'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedGroupId(g.id)}
                          className="px-3.5 py-1.5 text-xs font-extrabold whitespace-nowrap"
                        >
                          {g.name}
                        </button>
                        {profile.role === 'admin' && groups.length > 1 && (
                          <button
                            type="button"
                            onClick={() => deleteGroup(g.id)}
                            title="গ্রুপ ডিলিট করুন"
                            className={`pr-2.5 pl-1 py-1.5 text-[11px] font-black ${
                              selectedGroupId === g.id
                                ? 'text-red-900 hover:text-red-700'
                                : 'text-gray-400 hover:text-red-400'
                            }`}
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNewGroupBox(!showNewGroupBox)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    নতুন গ্রুপ
                  </button>
                </div>

                {showNewGroupBox && (
                  <form
                    onSubmit={createGroup}
                    className="p-3 bg-emerald-950/30 border-b border-emerald-500/30 flex gap-2"
                  >
                    <input
                      type="text"
                      required
                      placeholder="নতুন গ্রুপের নাম লিখুন (যেমন: মূল গেট টিম)"
                      value={newGroupName}
                      onChange={(e) => setNewGroupName(e.target.value)}
                      className="flex-1 bg-black/80 border border-emerald-600/50 rounded-xl px-3 py-2 text-xs outline-none"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 bg-emerald-500 text-black font-bold text-xs rounded-xl"
                    >
                      তৈরি করুন
                    </button>
                  </form>
                )}

                <div className="flex-1 overflow-y-auto px-3 sm:px-4 py-4 space-y-3 bg-gradient-to-b from-[#070a08] to-[#0c1310]">
                  {messages.map((m) => {
                    const isMine = m.sender_id === profile.id;
                    const sender = profiles.find((p) => p.id === m.sender_id);
                    return (
                      <div key={m.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                        <span className="text-[11px] text-gray-400 mb-1 px-1">
                          {sender?.full_name || 'সদস্য'} ({sender?.district || 'DSF'}) •{' '}
                          {new Date(m.created_at).toLocaleTimeString('bn-BD', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <div
                          className={`flex items-end gap-1.5 max-w-[88%] ${
                            isMine ? 'flex-row' : 'flex-row-reverse'
                          }`}
                        >
                          {(isMine || profile.role === 'admin') && (
                            <button
                              type="button"
                              onClick={() => deleteMessage(m.id)}
                              title="মেসেজ মুছুন"
                              className="p-1.5 rounded-full bg-zinc-900/90 hover:bg-red-950 text-gray-400 hover:text-red-300 border border-zinc-800 shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <div
                            className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed shadow-md break-words ${
                              isMine
                                ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-medium rounded-br-sm'
                                : 'bg-zinc-900 border border-emerald-700/40 text-white rounded-bl-sm'
                            }`}
                          >
                            {m.content}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={chatBottomRef} />
                </div>

                <form
                  onSubmit={sendMessage}
                  className="p-3 bg-[#090d0b] border-t border-amber-500/20 flex items-end gap-2"
                >
                  <textarea
                    rows={2}
                    placeholder="গ্রুপ মেসেজ লিখুন..."
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        if (newMessage.trim()) {
                          sendMessage(e as unknown as React.FormEvent);
                        }
                      }
                    }}
                    className="flex-1 resize-none bg-zinc-900 border border-amber-500/35 focus:border-amber-400 rounded-2xl px-4 py-2.5 text-sm leading-relaxed outline-none min-h-[52px]"
                  />
                  <button
                    type="submit"
                    className="px-4 sm:px-5 h-[52px] bg-amber-400 hover:bg-amber-300 text-black font-extrabold rounded-2xl flex items-center gap-1.5 text-sm shrink-0 shadow"
                  >
                    <Send className="w-4 h-4" />
                    পাঠান
                  </button>
                </form>
              </>
            ) : (
              <>
                <div className="p-3 bg-[#090d0b] border-b border-emerald-500/20 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-emerald-300 font-bold">
                      ব্যক্তিগত চ্যাট • শুধু আপনারা দুইজনই দেখতে পারবেন
                    </span>
                    {selectedDmUser && (
                      <span className="text-[11px] text-amber-300 font-extrabold truncate">
                        {selectedDmUser.full_name}
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder="সদস্যের নাম বা জেলা খুঁজুন..."
                    value={dmSearch}
                    onChange={(e) => setDmSearch(e.target.value)}
                    className="w-full bg-zinc-900 border border-emerald-700/40 rounded-xl px-3 py-1.5 text-xs outline-none"
                  />
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {dmContacts.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedDmUserId(m.id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap border transition shrink-0 ${
                          selectedDmUserId === m.id
                            ? 'bg-emerald-400 text-black border-emerald-300'
                            : 'bg-zinc-900 text-gray-300 border-zinc-800 hover:bg-zinc-800'
                        }`}
                      >
                        {m.full_name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto px-3 sm:px-4 py-4 space-y-3 bg-gradient-to-b from-[#070a08] to-[#0c1310]">
                  {!selectedDmUser ? (
                    <p className="text-xs text-gray-400 text-center py-8">
                      ব্যক্তিগত মেসেজ পাঠাতে একজন সদস্য নির্বাচন করুন।
                    </p>
                  ) : directMessages.length === 0 ? (
                    <p className="text-xs text-gray-400 text-center py-8">
                      {selectedDmUser.full_name}-এর সাথে এখনো কোনো ব্যক্তিগত মেসেজ নেই।
                    </p>
                  ) : (
                    directMessages.map((dm) => {
                      const isMine = dm.sender_id === profile.id;
                      const sender = profiles.find((p) => p.id === dm.sender_id);
                      return (
                        <div key={dm.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                          <span className="text-[11px] text-gray-400 mb-1 px-1">
                            {sender?.full_name || 'সদস্য'} •{' '}
                            {new Date(dm.created_at).toLocaleTimeString('bn-BD', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          <div
                            className={`flex items-end gap-1.5 max-w-[88%] ${
                              isMine ? 'flex-row' : 'flex-row-reverse'
                            }`}
                          >
                            {isMine && (
                              <button
                                type="button"
                                onClick={() => deleteDirectMessage(dm.id)}
                                title="মেসেজ মুছুন"
                                className="p-1.5 rounded-full bg-zinc-900/90 hover:bg-red-950 text-gray-400 hover:text-red-300 border border-zinc-800 shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <div
                              className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed shadow-md break-words ${
                                isMine
                                  ? 'bg-gradient-to-r from-emerald-400 to-teal-400 text-black font-medium rounded-br-sm'
                                  : 'bg-zinc-900 border border-emerald-700/40 text-white rounded-bl-sm'
                              }`}
                            >
                              {dm.content}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={chatBottomRef} />
                </div>

                <form
                  onSubmit={sendDirectMessage}
                  className="p-3 bg-[#090d0b] border-t border-emerald-500/20 flex items-end gap-2"
                >
                  <textarea
                    rows={2}
                    placeholder={
                      selectedDmUser
                        ? `${selectedDmUser.full_name}-কে ব্যক্তিগত মেসেজ লিখুন...`
                        : 'সদস্য নির্বাচন করুন...'
                    }
                    value={newDmMessage}
                    disabled={!selectedDmUser}
                    onChange={(e) => setNewDmMessage(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        if (newDmMessage.trim() && selectedDmUser) {
                          sendDirectMessage(e as unknown as React.FormEvent);
                        }
                      }
                    }}
                    className="flex-1 resize-none bg-zinc-900 border border-emerald-500/35 focus:border-emerald-400 rounded-2xl px-4 py-2.5 text-sm leading-relaxed outline-none min-h-[52px] disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={!selectedDmUser}
                    className="px-4 sm:px-5 h-[52px] bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 text-black font-extrabold rounded-2xl flex items-center gap-1.5 text-sm shrink-0 shadow"
                  >
                    <Send className="w-4 h-4" />
                    পাঠান
                  </button>
                </form>
              </>
            )}
          </div>
        )}

        {activeTab === 'attendance' && (
          <div className="space-y-5">
            <div className="bg-[#0d1210] border border-emerald-500/40 rounded-2xl p-5">
              <h2 className="text-lg font-extrabold text-emerald-300 flex items-center gap-2 mb-2">
                <CheckCircle2 className="w-5 h-5" />
                দরবার শরিফ উপস্থিতি (হাজিরা)
              </h2>
              <p className="text-xs text-gray-300 mb-4 leading-relaxed">
                বিশ্ব জাকের মঞ্জিল, আটরশি দরবার শরিফে উপস্থিত থেকে GPS বা দৈনিক গোপন পিনের মাধ্যমে হাজিরা দিন:
              </p>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="bg-black/60 border border-emerald-600/30 rounded-2xl p-4 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm mb-1">
                      <MapPin className="w-4 h-4" />
                      পদ্ধতি ১: লোকেশন (GPS) যাচাই
                    </div>
                    <p className="text-xs text-gray-400 mb-4">
                      আপনি আটরশি দরবার শরিফের সীমানার ভেতরে থাকলে এই বাটনে চাপলেই হাজিরা হয়ে যাবে।
                    </p>
                  </div>
                  <button
                    onClick={handleGpsAttendance}
                    disabled={gpsChecking}
                    className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs"
                  >
                    {gpsChecking ? 'লোকেশন যাচাই হচ্ছে...' : 'দরবারে উপস্থিতি দিন (GPS)'}
                  </button>
                </div>

                <form
                  onSubmit={handlePinAttendance}
                  className="bg-black/60 border border-amber-500/30 rounded-2xl p-4 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2 text-amber-400 font-bold text-sm mb-1">
                      <KeyRound className="w-4 h-4" />
                      পদ্ধতি ২: আজকের দরবার গোপন পিন
                    </div>
                    <p className="text-xs text-gray-400 mb-3">
                      দরবারে দায়িত্বরত অ্যাডমিনের কাছ থেকে আজকের গোপন পিন নিয়ে লিখুন:
                    </p>
                    <input
                      type="text"
                      required
                      placeholder="আজকের পিন লিখুন"
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      className="w-full bg-zinc-900 border border-amber-500/40 rounded-xl px-3 py-2 text-sm mb-3 outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs"
                  >
                    পিন দিয়ে হাজিরা দিন
                  </button>
                </form>
              </div>

              {attendanceMsg && (
                <div
                  className={`mt-4 p-3.5 rounded-xl text-xs font-bold border ${
                    attendanceMsg.type === 'ok'
                      ? 'bg-emerald-950/70 border-emerald-500 text-emerald-300'
                      : 'bg-red-950/70 border-red-500 text-red-300'
                  }`}
                >
                  {attendanceMsg.text}
                </div>
              )}
            </div>

            <div className="bg-[#0d1210] border border-amber-500/30 rounded-2xl p-5">
              <h3 className="text-sm font-extrabold text-amber-300 mb-3">সাম্প্রতিক দরবার উপস্থিতি তালিকা</h3>
              <div className="space-y-2">
                {attendances.map((a) => {
                  const member = profiles.find((p) => p.id === a.user_id);
                  return (
                    <div
                      key={a.id}
                      className="flex items-center justify-between bg-black/50 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-bold text-white">{member?.full_name || 'সদস্য'}</span>
                        <span className="text-gray-400 ml-2">({member?.district})</span>
                      </div>
                      <div className="text-right">
                        <span className="text-emerald-400 font-semibold block">{a.check_in_date}</span>
                        <span className="text-[10px] text-gray-400">{a.method}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'members' && (
          <div className="bg-[#0d1210] border border-amber-500/30 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-amber-300">
                  DSF সদস্য তালিকা (মোট {toBanglaDigits(activeMembers.length)} জন)
                </h2>
                <p className="text-xs text-gray-400">
                  সদস্যদের নিরাপত্তার স্বার্থে সাধারণ তালিকায় মোবাইল নম্বর গোপন রাখা হয়েছে।
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
                <input
                  type="text"
                  placeholder="নাম বা জেলা দিয়ে খুঁজুন..."
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  className="w-full bg-black/70 border border-amber-500/30 rounded-xl pl-9 pr-3 py-2 text-xs outline-none"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              {activeMembers
                .filter(
                  (m) =>
                    m.full_name.toLowerCase().includes(memberSearch.toLowerCase()) ||
                    m.district.toLowerCase().includes(memberSearch.toLowerCase())
                )
                .map((m) => (
                  <div
                    key={m.id}
                    className="bg-black/60 border border-emerald-800/40 rounded-2xl p-4 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      {m.avatar_url ? (
                        <img
                          src={m.avatar_url}
                          alt={m.full_name}
                          className="w-11 h-11 rounded-full border border-amber-400/60 object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-emerald-950 border border-emerald-600/40 flex items-center justify-center text-sm font-extrabold text-amber-300 shrink-0">
                          {m.full_name.slice(0, 1)}
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-sm text-white">{m.full_name}</h3>
                          {m.role === 'admin' && (
                            <span className="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full font-bold">
                              অ্যাডমিন
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-amber-300/90 mt-0.5">জেলা: {m.district}</p>
                        {profile.role === 'admin' && (
                          <p className="text-[11px] text-gray-400 mt-0.5">মোবাইল: {m.phone}</p>
                        )}
                      </div>
                    </div>

                    <div className="text-right">
                      {m.duty_status === 'on_duty' ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[11px] font-bold">
                          <Clock className="w-3 h-3" />
                          On Duty ({formatDurationBn(m.duty_started_at, nowMs)})
                        </span>
                      ) : (
                        <span className="inline-block px-3 py-1 rounded-full bg-zinc-800 text-gray-400 text-[11px]">
                          ফ্রি
                        </span>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="space-y-6">
            <div className="bg-[#0d1210] border border-amber-500/40 rounded-3xl p-5 sm:p-6 space-y-5">
              <div className="flex items-center gap-2.5 border-b border-amber-500/20 pb-3">
                <Settings className="w-5 h-5 text-amber-300" />
                <div>
                  <h2 className="text-lg font-extrabold text-amber-300">সদস্য সেটিংস ও প্রোফাইল</h2>
                  <p className="text-xs text-gray-400">
                    নিজের ছবি, মোবাইল নম্বর, পাসওয়ার্ড ও অ্যাপের ব্যবহার আরও সহজ করার অপশন
                  </p>
                </div>
              </div>

              {settingsNotice && (
                <div
                  className={`p-3.5 rounded-xl text-xs font-bold border ${
                    settingsNotice.type === 'ok'
                      ? 'bg-emerald-950/70 border-emerald-500 text-emerald-300'
                      : 'bg-red-950/70 border-red-500 text-red-300'
                  }`}
                >
                  {settingsNotice.text}
                </div>
              )}

              <div className="bg-black/60 border border-emerald-700/40 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  {profile.avatar_url ? (
                    <img
                      src={profile.avatar_url}
                      alt={profile.full_name}
                      className="w-16 h-16 rounded-full border-2 border-amber-400 object-cover"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-full bg-zinc-900 border-2 border-amber-400/50 flex items-center justify-center text-xl font-black text-amber-300">
                      {profile.full_name.slice(0, 1)}
                    </div>
                  )}
                  <div>
                    <h3 className="text-sm font-extrabold text-white">{profile.full_name}</h3>
                    <p className="text-xs text-emerald-300">জেলা: {profile.district}</p>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      লগইন মেথড: মোবাইল নম্বর ও পাসওয়ার্ড ({profile.phone})
                    </p>
                  </div>
                </div>

                <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs transition">
                  <Camera className="w-4 h-4" />
                  {avatarUploading ? 'আপলোড হচ্ছে...' : 'ছবি আপলোড দিন'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    disabled={avatarUploading}
                    className="hidden"
                  />
                </label>
              </div>

              <form onSubmit={handleSaveBasicProfile} className="bg-black/60 border border-zinc-800 rounded-2xl p-4 space-y-3">
                <h3 className="text-sm font-extrabold text-amber-300">নাম ও জেলা তথ্য</h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="পূর্ণ নাম"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="bg-zinc-900 border border-emerald-700/40 rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  />
                  <input
                    type="text"
                    required
                    placeholder="নিজ জেলা"
                    value={editDistrict}
                    onChange={(e) => setEditDistrict(e.target.value)}
                    className="bg-zinc-900 border border-emerald-700/40 rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingProfileInfo}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs"
                >
                  {savingProfileInfo ? 'সেভ হচ্ছে...' : 'তথ্য সংরক্ষণ করুন'}
                </button>
              </form>

              <form onSubmit={handleChangePhone} className="bg-black/60 border border-zinc-800 rounded-2xl p-4 space-y-3">
                <h3 className="text-sm font-extrabold text-sky-300 flex items-center gap-1.5">
                  <Phone className="w-4 h-4" />
                  মোবাইল নম্বর পরিবর্তন
                </h3>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="tel"
                    required
                    placeholder="নতুন ১১ সংখ্যার মোবাইল নম্বর (01XXXXXXXXX)"
                    value={newPhoneInput}
                    onChange={(e) => setNewPhoneInput(e.target.value)}
                    className="flex-1 bg-zinc-900 border border-sky-500/40 rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingPhone}
                    className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-black font-extrabold text-xs whitespace-nowrap"
                  >
                    {savingPhone ? 'পরিবর্তন হচ্ছে...' : 'নম্বর পরিবর্তন করুন'}
                  </button>
                </div>
              </form>

              <form onSubmit={handleUpdatePassword} className="bg-black/60 border border-zinc-800 rounded-2xl p-4 space-y-3">
                <h3 className="text-sm font-extrabold text-amber-300 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4" />
                  পাসওয়ার্ড রিসেট / পরিবর্তন
                </h3>
                <p className="text-[11px] text-gray-400">
                  আপনি যেহেতু পাসওয়ার্ড দিয়ে লগইন করেছেন, এখান থেকে যেকোনো সময় নতুন পাসওয়ার্ড সেট করতে পারবেন।
                </p>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)"
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    className="bg-zinc-900 border border-amber-500/40 rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="নতুন পাসওয়ার্ড আবার লিখুন"
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    className="bg-zinc-900 border border-amber-500/40 rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs"
                >
                  {savingPassword ? 'আপডেট হচ্ছে...' : 'পাসওয়ার্ড রিসেট করুন'}
                </button>
              </form>

              <div className="bg-black/60 border border-emerald-700/40 rounded-2xl p-4 space-y-3">
                <h3 className="text-sm font-extrabold text-emerald-300">অ্যাপ স্মুথ ও আরামদায়ক করার অপশন</h3>

                <div className="grid sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setAutoGpsEnabled(!autoGpsEnabled)}
                    className={`p-3 rounded-xl border text-left flex items-center justify-between text-xs font-bold transition ${
                      autoGpsEnabled
                        ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                        : 'bg-zinc-900 border-zinc-700 text-gray-400'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Radio className="w-4 h-4" />
                      অটো GPS লাইভ ট্র্যাকিং
                    </span>
                    <span>{autoGpsEnabled ? 'চালু' : 'বন্ধ'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAlertSoundEnabled(!alertSoundEnabled)}
                    className={`p-3 rounded-xl border text-left flex items-center justify-between text-xs font-bold transition ${
                      alertSoundEnabled
                        ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                        : 'bg-zinc-900 border-zinc-700 text-gray-400'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {alertSoundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                      জরুরি নোটিশ সাউন্ড
                    </span>
                    <span>{alertSoundEnabled ? 'চালু' : 'বন্ধ'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLargeTextMode(!largeTextMode)}
                    className={`p-3 rounded-xl border text-left flex items-center justify-between text-xs font-bold transition ${
                      largeTextMode
                        ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                        : 'bg-zinc-900 border-zinc-700 text-gray-400'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Type className="w-4 h-4" />
                      বড় ও স্পষ্ট পড়ার ফন্ট
                    </span>
                    <span>{largeTextMode ? 'চালু' : 'স্বাভাবিক'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => userId && loadAllData(userId)}
                    className="p-3 rounded-xl border bg-zinc-900 hover:bg-zinc-800 border-emerald-500/40 text-emerald-300 text-xs font-extrabold flex items-center justify-between transition"
                  >
                    <span className="flex items-center gap-2">
                      <RefreshCw className="w-4 h-4" />
                      সব লাইভ ডেটা রিফ্রেশ করুন
                    </span>
                    <span>সিঙ্ক</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleFullLogoutAndReset}
                  className="w-full py-3 rounded-xl bg-red-950/70 hover:bg-red-900/80 border border-red-500/50 text-red-200 font-extrabold text-xs flex items-center justify-center gap-2 transition"
                >
                  <LogOut className="w-4 h-4" />
                  লগআউট ও ক্যাশ পরিষ্কার করুন
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'admin' && profile.role === 'admin' && (
          <div className="space-y-6">
            <AdminDutySquadBuilder
              adminId={profile.id}
              profiles={profiles}
              squads={dutySquads}
              squadMembers={dutySquadMembers}
              onRefresh={() => userId && loadAllData(userId)}
            />

            <form
              onSubmit={postNotice}
              className="bg-[#0d1210] border border-red-500/40 rounded-2xl p-5 space-y-3"
            >
              <h3 className="text-base font-extrabold text-rose-400">
                ১. জরুরি নোটিশ ও ডিউটি আপডেট পাঠান (হোম স্ক্রিনে দেখাবে)
              </h3>
              <input
                type="text"
                required
                placeholder="নোটিশের শিরোনাম"
                value={noticeTitle}
                onChange={(e) => setNoticeTitle(e.target.value)}
                className="w-full bg-black/70 border border-red-500/30 rounded-xl px-4 py-2.5 text-sm outline-none"
              />
              <textarea
                required
                rows={3}
                placeholder="বিস্তারিত বার্তা লিখুন..."
                value={noticeBody}
                onChange={(e) => setNoticeBody(e.target.value)}
                className="w-full bg-black/70 border border-red-500/30 rounded-xl px-4 py-2.5 text-sm outline-none"
              />

              <div className="flex flex-wrap items-center gap-3">
                <label className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-xs font-extrabold transition">
                  <ImagePlus className="w-4 h-4 text-amber-300" />
                  <span>ছবি যুক্ত করুন (ঐচ্ছিক)</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleSelectNoticeImage}
                    className="hidden"
                  />
                </label>

                {noticeImagePreview && (
                  <button
                    type="button"
                    onClick={clearNoticeImage}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-950/70 border border-red-500/40 text-red-300 text-xs font-bold"
                  >
                    <X className="w-3.5 h-3.5" />
                    ছবি সরান
                  </button>
                )}
              </div>

              {noticeImagePreview && (
                <div className="rounded-2xl overflow-hidden border border-amber-500/30 bg-black/60 max-w-sm">
                  <img
                    src={noticeImagePreview}
                    alt="Notice preview"
                    className="w-full max-h-56 object-contain"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={postingNotice}
                className="px-5 py-2.5 bg-red-600 hover:bg-red-500 text-white font-extrabold text-xs rounded-xl"
              >
                {postingNotice ? 'প্রকাশ হচ্ছে...' : 'নোটিশ প্রকাশ করুন'}
              </button>
            </form>

            <div className="bg-[#0d1210] border border-amber-500/40 rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-extrabold text-amber-300">
                ২. স্থায়ী নির্দেশনা যুক্ত করুন (নির্দেশনা ট্যাবে স্থায়ীভাবে থাকবে)
              </h3>
              <form onSubmit={addGuideline} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="নতুন স্থায়ী নির্দেশনা লিখুন..."
                  value={guidelineInput}
                  onChange={(e) => setGuidelineInput(e.target.value)}
                  className="flex-1 bg-black/70 border border-amber-500/40 rounded-xl px-4 py-2.5 text-sm outline-none"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs rounded-xl whitespace-nowrap"
                >
                  নির্দেশনা সেভ করুন
                </button>
              </form>

              {guidelines.length > 0 && (
                <div className="space-y-2 pt-2">
                  {guidelines.map((g, idx) => (
                    <div
                      key={g.id}
                      className="flex items-center justify-between gap-2 bg-black/50 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs"
                    >
                      <span className="text-gray-200 leading-relaxed">
                        <b className="text-amber-300 mr-1.5">{toBanglaDigits(idx + 1)}.</b>
                        {g.content}
                      </span>
                      <button
                        onClick={() => deleteGuideline(g.id)}
                        className="text-red-400 hover:text-red-300 p-1 shrink-0"
                        title="মুছে ফেলুন"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form
              onSubmit={updateAppSettings}
              className="bg-[#0d1210] border border-amber-500/40 rounded-2xl p-5 space-y-3"
            >
              <h3 className="text-base font-extrabold text-amber-300">
                ৩. রেফারেন্স কোড ও দরবার হাজিরা পিন পরিবর্তন
              </h3>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-gray-300 mb-1">নতুন মেম্বার রেফারেন্স কোড</label>
                  <input
                    type="text"
                    required
                    value={editRefCode}
                    onChange={(e) => setEditRefCode(e.target.value)}
                    className="w-full bg-black/70 border border-amber-500/40 rounded-xl px-3 py-2 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-300 mb-1">আজকের দরবার হাজিরা গোপন পিন</label>
                  <input
                    type="text"
                    required
                    value={editDarbarPin}
                    onChange={(e) => setEditDarbarPin(e.target.value)}
                    className="w-full bg-black/70 border border-emerald-500/40 rounded-xl px-3 py-2 text-sm outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 bg-amber-400 text-black font-extrabold text-xs rounded-xl"
              >
                সেটিংস সেভ করুন
              </button>
            </form>

            <div className="bg-[#0d1210] border border-emerald-500/40 rounded-2xl p-5 space-y-4">
              <h3 className="text-base font-extrabold text-emerald-300">৪. নতুন মাহফিল বা ইভেন্ট যুক্ত করুন</h3>
              <form onSubmit={addEvent} className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="ইভেন্টের নাম"
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  className="bg-black/70 border border-emerald-600/40 rounded-xl px-3 py-2.5 text-xs outline-none"
                />
                <input
                  type="datetime-local"
                  required
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="bg-black/70 border border-emerald-600/40 rounded-xl px-3 py-2.5 text-xs outline-none"
                />
                <input
                  type="text"
                  placeholder="বাংলা তারিখ ও বার"
                  value={eventBanglaInfo}
                  onChange={(e) => setEventBanglaInfo(e.target.value)}
                  className="bg-black/70 border border-emerald-600/40 rounded-xl px-3 py-2.5 text-xs outline-none"
                />
                <input
                  type="text"
                  placeholder="সংক্ষিপ্ত নোট (ঐচ্ছিক)"
                  value={eventNotes}
                  onChange={(e) => setEventNotes(e.target.value)}
                  className="bg-black/70 border border-emerald-600/40 rounded-xl px-3 py-2.5 text-xs outline-none"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 py-2.5 bg-emerald-500 text-black font-extrabold text-xs rounded-xl"
                >
                  ক্যালেন্ডারে ইভেন্ট যোগ করুন
                </button>
              </form>

              <div className="space-y-2 pt-2">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between bg-black/50 border border-zinc-800 rounded-xl px-3 py-2 text-xs"
                  >
                    <span>{ev.title}</span>
                    <button
                      onClick={() => deleteEvent(ev.id)}
                      className="text-red-400 hover:text-red-300 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#0d1210] border border-amber-500/40 rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-extrabold text-amber-300">
                ৫. মেম্বার কন্ট্রোল (রিমুভ / ব্যান ও অ্যাডমিন পরিচালনা)
              </h3>
              <div className="space-y-2.5">
                {profiles.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-2 bg-black/60 border border-zinc-800 rounded-xl p-3 text-xs"
                  >
                    <div>
                      <p className="font-bold text-white">
                        {m.full_name}{' '}
                        {m.is_banned && <span className="text-red-400 font-extrabold">(ব্যান করা হয়েছে)</span>}
                      </p>
                      <p className="text-gray-400">
                        জেলা: {m.district} • মোবাইল: {m.phone}
                      </p>
                    </div>
                    {m.id !== profile.id && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => toggleAdminRole(m)}
                          className="px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold flex items-center gap-1"
                        >
                          <Crown className="w-3.5 h-3.5" />
                          {m.role === 'admin' ? 'অ্যাডমিন সরান' : 'অ্যাডমিন বানান'}
                        </button>
                        <button
                          onClick={() => toggleBanUser(m)}
                          className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 ${
                            m.is_banned
                              ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                              : 'bg-red-600/20 text-red-300 border border-red-500/40'
                          }`}
                        >
                          {m.is_banned ? <UserCheck className="w-3.5 h-3.5" /> : <UserX className="w-3.5 h-3.5" />}
                          {m.is_banned ? 'ফিরিয়ে আনুন' : 'কিক / রিমুভ'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="hidden sm:block bg-[#0b100e] border border-zinc-800 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-extrabold text-gray-300">
                    অ্যাডমিন ভিউ মোড (কম্পিউটার / মোবাইল প্রিভিউ)
                  </h4>
                  <p className="text-[11px] text-gray-500">
                    সাধারণ মেম্বারদের স্ক্রিনে এই অপশন দেখানো হয় না।
                  </p>
                </div>
                <span className="text-[11px] font-bold text-amber-300/90">
                  বর্তমান:{' '}
                  {viewMode === 'auto'
                    ? 'Auto'
                    : viewMode === 'desktop'
                    ? 'Desktop (Wide)'
                    : 'Mobile Preview'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => updateAdminViewMode('auto')}
                  className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition ${
                    viewMode === 'auto'
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-zinc-900 border-zinc-800 text-gray-400 hover:text-gray-200'
                  }`}
                >
                  Auto (ডিফল্ট)
                </button>
                <button
                  type="button"
                  onClick={() => updateAdminViewMode('desktop')}
                  className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition ${
                    viewMode === 'desktop'
                      ? 'bg-amber-400 text-black border-amber-300'
                      : 'bg-zinc-900 border-zinc-800 text-gray-400 hover:text-gray-200'
                  }`}
                >
                  Desktop View (Wide)
                </button>
                <button
                  type="button"
                  onClick={() => updateAdminViewMode('mobile')}
                  className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition ${
                    viewMode === 'mobile'
                      ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                      : 'bg-zinc-900 border-zinc-800 text-gray-400 hover:text-gray-200'
                  }`}
                >
                  Mobile View
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <nav className="fixed bottom-0 inset-x-0 z-40 bg-[#080b0a]/95 backdrop-blur border-t border-amber-500/30 px-2 pt-2 pb-[calc(env(safe-area-inset-bottom)+8px)] shadow-[0_-8px_25px_rgba(0,0,0,0.8)]">
        <div className={`${containerWidthClass} mx-auto grid grid-cols-5 gap-1`}>
          <button
            onClick={() => setActiveTab('home')}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-2xl text-[11px] font-extrabold transition touch-manipulation ${
              activeTab === 'home' ? 'text-amber-300 bg-amber-500/15' : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            <Calendar className="w-5 h-5" />
            <span>হোম</span>
          </button>

          <button
            onClick={() => setActiveTab('duty')}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-2xl text-[11px] font-extrabold transition touch-manipulation ${
              activeTab === 'duty' ? 'text-emerald-300 bg-emerald-500/15' : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            <ClipboardList className="w-5 h-5" />
            <span>ডিউটি</span>
          </button>

          <button
            onClick={() => setActiveTab('map')}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-2xl text-[11px] font-extrabold transition touch-manipulation ${
              activeTab === 'map' ? 'text-emerald-300 bg-emerald-500/15' : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            <Navigation className="w-5 h-5" />
            <span>ম্যাপ</span>
          </button>

          <button
            onClick={() => setActiveTab('chat')}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-2xl text-[11px] font-extrabold transition touch-manipulation ${
              activeTab === 'chat' ? 'text-amber-300 bg-amber-500/15' : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            <MessageSquare className="w-5 h-5" />
            <span>চ্যাট</span>
          </button>

          <button
            onClick={() => setActiveTab('attendance')}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-2xl text-[11px] font-extrabold transition touch-manipulation ${
              activeTab === 'attendance' ? 'text-emerald-300 bg-emerald-500/15' : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>হাজিরা</span>
          </button>
        </div>
      </nav>
    </div>
  );
}