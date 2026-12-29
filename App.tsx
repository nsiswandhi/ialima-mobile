import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, Image, Linking, Modal, Platform, Pressable,
  ScrollView, StatusBar, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { Ionicons } from '@expo/vector-icons';
import { API_BASE, GOOGLE_WEB_CLIENT_ID } from './src/config';
import { colors, fonts } from './src/theme';
import Header, { DrawerProfile, NavTarget } from './src/Header';
import VerifiedBadge from './src/VerifiedBadge';
import RightDrawer from './src/RightDrawer';
import DeleteAccountScreen from './src/DeleteAccountScreen';
import ProfileScreen from './src/ProfileScreen';
import SignUpScreen from './src/SignUpScreen';
import ForgotPasswordScreen from './src/ForgotPasswordScreen';
import GoogleCompleteScreen from './src/GoogleCompleteScreen';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import PostLoginSplashScreen from './src/PostLoginSplashScreen';
import MemberDetailScreen from './src/MemberDetailScreen';
import MarketplaceScreen from './src/MarketplaceScreen';
import CommunityScreen from './src/community/CommunityScreen';
import DashboardScreen from './src/DashboardScreen';
import KeyboardAwareScroll from './src/KeyboardAwareScroll';
import MyMarketplaceScreen from './src/marketplace/MyMarketplaceScreen';
import MyKomunitasScreen from './src/community/MyKomunitasScreen';
import StaticPageScreen from './src/StaticPageScreen';
import EventScreen from './src/events/EventScreen';
import MyEventScreen from './src/events/MyEventScreen';
import ArtikelScreen from './src/artikel/ArtikelScreen';
import MyArtikelScreen from './src/artikel/MyArtikelScreen';
import ChatInboxScreen from './src/chat/ChatInboxScreen';
import ChatThreadScreen from './src/chat/ChatThreadScreen';
import BroadcastComposerScreen from './src/chat/BroadcastComposerScreen';
import NotificationsScreen from './src/chat/NotificationsScreen';
import { chatApi, ChatThread } from './src/chat/api';
import { getStableDeviceId } from './src/chat/deviceId';
import { useAndroidBack } from './src/useAndroidBack';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import * as SplashScreen from 'expo-splash-screen';
import * as SecureStore from 'expo-secure-store';
import * as FileSystem from 'expo-file-system/legacy';
import BootScreen from './src/BootScreen';
import ReportSheetHost from './src/report/ReportSheetHost';
import { trackScreen, trackEvent, trackFormResult, recordError, identifyUser, clearUser } from './src/analytics';
import { resetMyRegistrations } from './src/events/registrationsCache';

const SPLASH_SEEN_KEY = 'ia5_post_login_splash_seen';
// Persisted login session — restored on launch so an OS-killed process
// (common on aggressive battery-optimization Android OEMs, or low-RAM
// devices) doesn't force a relogin. `token`/`user` previously lived only in
// React state. The `user` object is small (id/name/email/angkatan/roles/
// is_member/caps) so it's stored alongside the token rather than re-derived
// from a separate endpoint on restore — the existing `meProfile` effect
// below already re-fetches fresher profile display data once `token`+`user`
// are set, so a stale-roles edge case (an admin changes the account's roles
// while the device is offline) self-corrects on the next profile fetch.
const TOKEN_KEY = 'ia5_auth_token';
const USER_KEY = 'ia5_auth_user';

// Keep the native splash up until BootScreen has mounted and taken over —
// avoids a blank-white flash between the native splash and the JS boot screen.
SplashScreen.preventAutoHideAsync().catch(() => {});

// webClientId (not an Android client id) is what makes GoogleSignin.signIn()
// return an idToken whose audience the backend's tokeninfo check can verify.
GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });

// Placeholder store IDs — swap in the real ones once the app is published.
const APPLE_APP_ID = 'REPLACE_WITH_APPLE_APP_ID';
const ANDROID_PACKAGE = 'id.ialima.app';

// Firebase Analytics custom events fired on entering these bottom-tab
// screens, for Firebase In-App Messaging campaigns to trigger on.
const TAB_VIEW_EVENTS: Record<string, string> = {
  dashboard: 'dashboard_view',
  directory: 'alumni_directory_view',
  marketplace: 'brands_view',
  event: 'events_view',
  article: 'articles_view',
  community: 'communities_view',
};

// Controls how a push notification is presented while the app is foregrounded.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

// Brand logo, downloaded from the WordPress site (wp-content/.../logo-apps.png).
const logo = require('./assets/logo.png');

// ---- Types that mirror what the WordPress API returns ----
type Caps = {
  member_features: boolean;
  recognize: boolean;
  verify_same_angkatan: boolean;
  verify_any: boolean;
  appoint_pengurus: boolean;
  manage_community: boolean;
  manage_own_brand: boolean;
  create_angkatan_event: boolean;
  create_org_event: boolean;
  create_community_event: boolean;
  message_angkatan: boolean;
  message_komunitas: boolean;
  message_all: boolean;
};
type User = {
  id: number;
  name: string;
  email: string;
  angkatan?: string;
  roles?: string[];
  is_member?: boolean;
  caps?: Caps;
};
type Member = {
  id: number;
  name: string;
  avatar: { thumbnail: string } | null;
  is_member: boolean;
  angkatan: string;
  job_title: string;
  company: string;
  city: string;
};

function AppInner() {
  const insets = useSafeAreaInsets();

  // Load the brand fonts before rendering so text doesn't flash in a fallback.
  // Import the exact weights directly (the package's barrel index.js references
  // weights that aren't all shipped, so we bypass it with subpath requires).
  const [fontsLoaded] = useFonts({
    Nunito_600SemiBold: require('@expo-google-fonts/nunito/600SemiBold/Nunito_600SemiBold.ttf'),
    Nunito_700Bold: require('@expo-google-fonts/nunito/700Bold/Nunito_700Bold.ttf'),
    Inter_400Regular: require('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'),
    Inter_500Medium: require('@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf'),
    Inter_600SemiBold: require('@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'),
  });

  // Auth state. `token` is the JWT from /login; null means logged out.
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);

  // Whether the persisted-session restore below has resolved. Gates the
  // login/authenticated screens further down so a still-valid session never
  // flashes the login form before it's restored.
  const [sessionRestoring, setSessionRestoring] = useState(true);
  useEffect(() => {
    (async () => {
      try {
        const [savedToken, savedUser] = await Promise.all([
          SecureStore.getItemAsync(TOKEN_KEY),
          SecureStore.getItemAsync(USER_KEY),
        ]);
        if (savedToken && savedUser) {
          const parsedUser = JSON.parse(savedUser); // let the outer catch handle failure
          setToken(savedToken);
          setUser(parsedUser);
          // A restored token can be expired/revoked server-side (it now
          // outlives the app process, unlike before this branch when it only
          // ever lived in memory). Validate it with the same cheap GET the
          // burger-drawer profile card already uses, so a dead session
          // doesn't strand the user on screens that just show their own
          // local API-error with no visible way back to login.
          try {
            const checkRes = await fetch(`${API_BASE}/member/${parsedUser.id}`, {
              headers: { 'X-IA5-Token': savedToken },
            });
            if (checkRes.status === 401) {
              logout();
            }
          } catch {
            // Network error during validation — don't lock the user out on a
            // connectivity blip; screens below have their own error handling
            // for a genuinely unreachable API.
          }
        }
      } catch {
        // Corrupt/unavailable storage — fall through to the login screen.
      } finally {
        setSessionRestoring(false);
      }
    })();
  }, []);

  // Whether the one-time post-login splash carousel has already been shown on
  // this device. null = not read from storage yet.
  const [splashSeen, setSplashSeen] = useState<boolean | null>(null);
  useEffect(() => {
    SecureStore.getItemAsync(SPLASH_SEEN_KEY)
      .then((v) => setSplashSeen(v === '1'))
      .catch(() => setSplashSeen(true)); // storage unavailable — never block login on it
  }, []);
  function markSplashSeen() {
    setSplashSeen(true);
    SecureStore.setItemAsync(SPLASH_SEEN_KEY, '1').catch(() => {});
  }

  // Login form fields.
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Which auth screen shows when logged out.
  const [authView, setAuthView] = useState<'login' | 'signup' | 'forgot' | 'google-complete'>('login');
  // Set when google-login returns needs_registration — holds what
  // GoogleCompleteScreen needs (the id_token to resubmit + display fields).
  const [googlePending, setGooglePending] = useState<{ idToken: string; email: string; name: string } | null>(null);

  // Which authenticated tab is showing. Login lands on the Dashboard. The
  // browse tabs (directory/community/marketplace/event/article) live in the
  // bottom pill bar; the rest are burger-only destinations.
  type Tab =
    | 'dashboard' | 'directory' | 'community' | 'marketplace' | 'profile'
    | 'my-marketplace' | 'my-komunitas' | 'my-event' | 'event' | 'article' | 'my-artikel'
    | 'chat' | 'notifications' | 'broadcast'
    | 'about' | 'privacy' | 'terms' | 'delete-account';
  const [tab, setTab] = useState<Tab>('dashboard');
  useEffect(() => {
    trackScreen(tab);
    // Dedicated custom events for the six browse tabs, on top of the
    // automatic screen_view trackScreen() above — Firebase In-App Messaging
    // campaigns trigger on named custom events, one campaign per event name.
    const viewEvent = TAB_VIEW_EVENTS[tab];
    if (viewEvent) trackEvent(viewEvent);
  }, [tab]);
  // Routes `limacircle://<target>` deep links (e.g. a Firebase In-App
  // Messaging button action) to the same NavTarget destinations the burger
  // menu already supports — see handleNavigate() below. FIAM only displays
  // while the app is already open/foregrounded, so the cold-start
  // (Linking.getInitialURL) case doesn't apply here.
  useEffect(() => {
    const sub = Linking.addEventListener('url', ({ url }) => {
      const target = url.replace(/^[a-z]+:\/\//, '');
      if (target) handleNavigate(target as NavTarget);
    });
    return () => sub.remove();
  }, []);
  // Set true by a fresh (phone/password form) login only — never on a
  // restored session — and consumed below the first time Dashboard is
  // actually visible post-login.
  const justLoggedInRef = useRef(false);
  // Deliberately no dependency array: `tab`'s initial state is already
  // 'dashboard', so handleLogin's setTab('dashboard') is a same-value no-op
  // that a [tab]-only effect would never re-fire on (the common repeat-login
  // case). Running after every render instead, guarded by the ref, catches
  // the moment splashSeen flips true (first-time users see the post-login
  // splash carousel before Dashboard renders) or, for returning users,
  // simply the next render after login.
  useEffect(() => {
    if (justLoggedInRef.current && tab === 'dashboard' && splashSeen) {
      justLoggedInRef.current = false;
      trackEvent('post_login_dashboard_view');
    }
  });
  // A brand id to deep-link into on the Marketplace tab (e.g. from the Dashboard).
  const [marketplaceBrandId, setMarketplaceBrandId] = useState<number | null>(null);
  // A community id to deep-link into on the Komunitas tab (e.g. from the Dashboard).
  const [communityDeepLinkId, setCommunityDeepLinkId] = useState<number | null>(null);
  // An event id to deep-link into on the Event tab (e.g. from the Dashboard).
  const [eventDeepLinkId, setEventDeepLinkId] = useState<number | null>(null);
  // An article id to deep-link into on the Artikel tab (e.g. from the Dashboard).
  const [artikelDeepLinkId, setArtikelDeepLinkId] = useState<number | null>(null);
  // Ad tap routing for the `app://<type>/<id>` internal-link convention
  // (see src/ads/api.ts's resolveAdTap) — reuses the same deep-link setters
  // as onOpenArtikel/onOpenCommunity/onOpenEvent/onOpenBrand above.
  function handleAdInternalLink(type: string, id: number) {
    if (type === 'article') { setArtikelDeepLinkId(id); setTab('article'); }
    else if (type === 'community') { setCommunityDeepLinkId(id); setTab('community'); }
    else if (type === 'event') { setEventDeepLinkId(id); setTab('event'); }
    else if (type === 'marketplace') { setMarketplaceBrandId(id); setTab('marketplace'); }
    else if (type === 'member') { setSelectedMemberId(id); setTab('directory'); }
  }
  // The chat thread to open when the 'chat' tab is showing (set by tapping a
  // thread in the inbox, or by MemberDetailScreen's "Kirim Pesan" button).
  const [openChatThread, setOpenChatThread] = useState<ChatThread | null>(null);
  // Profile card data for the burger drawer — fetched once after login.
  const [meProfile, setMeProfile] = useState<DrawerProfile | undefined>(undefined);
  // Unread notification count for the header burger badge — polled while logged in.
  const [unreadCount, setUnreadCount] = useState(0);

  // Directory + UI state.
  const [members, setMembers] = useState<Member[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Alumni directory filter: angkatan + Anggota Komunitas, in a right-side
  // drawer with select-style fields (pending selections apply on "Terapkan").
  const [filterOpen, setFilterOpen] = useState(false);
  const [angkatanList, setAngkatanList] = useState<string[]>([]);
  const [komunitasList, setKomunitasList] = useState<{ id: number; name: string }[]>([]);
  const [filterAngkatan, setFilterAngkatan] = useState<string | null>(null);
  const [filterKomunitasId, setFilterKomunitasId] = useState<number | null>(null);
  const [pendingAngkatan, setPendingAngkatan] = useState<string | null>(null);
  const [pendingKomunitasId, setPendingKomunitasId] = useState<number | null>(null);
  const [angkatanPickerOpen, setAngkatanPickerOpen] = useState(false);
  const [komunitasPickerOpen, setKomunitasPickerOpen] = useState(false);
  const pendingKomunitasName = komunitasList.find((c) => c.id === pendingKomunitasId)?.name;

  // When a directory card is tapped, show that member's detail screen.
  const [selectedMemberId, setSelectedMemberId] = useState<number | null>(null);

  // Shared success tail for every way of obtaining a session (phone/password
  // login, Google login, Google signup completion) — same persisted-session
  // contract the restore effect above reads back on next launch.
  function applySession(newToken: string, newUser: User) {
    setToken(newToken);
    setUser(newUser);
    SecureStore.setItemAsync(TOKEN_KEY, newToken).catch(() => {});
    SecureStore.setItemAsync(USER_KEY, JSON.stringify(newUser)).catch(() => {});
    setTab('dashboard');
    justLoggedInRef.current = true;
    identifyUser(newUser.id);
    // Directory prefetch happens via the token-keyed effect below — covers
    // this fresh-login case and a restored session identically.
  }

  // Call POST /login, store the token, then load the directory.
  async function handleLogin() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ phone, password }).toString(),
      });
      const data = await res.json();
      if (!res.ok) {
        // WordPress returns { code, message } on error.
        throw new Error(data?.message || 'Login failed');
      }
      applySession(data.token, data.user);
      trackFormResult('login', true);
    } catch (e: any) {
      setError(e.message);
      trackFormResult('login', false, e.message);
      recordError(e, { form: 'login' });
    } finally {
      setLoading(false);
    }
  }

  // Google Sign-In: get a verified id_token from the native picker, then let
  // the backend decide whether it matches an existing account (log straight
  // in) or is brand-new (show the phone/angkatan completion screen).
  async function handleGoogleSignIn() {
    setError(null);
    setLoading(true);
    try {
      await GoogleSignin.hasPlayServices();
      const response = await GoogleSignin.signIn();
      if (response.type !== 'success') return; // user cancelled — not an error

      const idToken = response.data.idToken;
      if (!idToken) throw new Error('Google sign-in did not return an ID token.');

      const res = await fetch(`${API_BASE}/google-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ id_token: idToken }).toString(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || 'Google sign-in failed');

      if (data.needs_registration) {
        setGooglePending({ idToken, email: data.email, name: data.name });
        setAuthView('google-complete');
        return;
      }

      applySession(data.token, data.user);
      trackFormResult('google_login', true);
    } catch (e: any) {
      const message = e?.message || 'Google sign-in failed';
      setError(message);
      trackFormResult('google_login', false, message);
      recordError(e, { form: 'google_login' });
    } finally {
      setLoading(false);
    }
  }

  // Call GET /members (auth-gated) with an optional name search.
  async function loadMembers(q: string) {
    setError(null);
    setLoading(true);
    try {
      const params = new URLSearchParams({ per_page: '50', search: q });
      if (filterAngkatan) params.set('angkatan', filterAngkatan);
      if (filterKomunitasId) params.set('komunitas_id', String(filterKomunitasId));
      const url = `${API_BASE}/members?${params.toString()}`;
      const res = await fetch(url, token ? { headers: { 'X-IA5-Token': token } } : undefined);
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || 'Could not load members');
      setMembers(data.data || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  // Lazily loads the filter popover's option lists the first time it opens.
  async function openMemberFilter() {
    setPendingAngkatan(filterAngkatan);
    setPendingKomunitasId(filterKomunitasId);
    setFilterOpen(true);
    if (!token) return;
    if (angkatanList.length === 0) {
      fetch(`${API_BASE}/angkatan-list`, { headers: { 'X-IA5-Token': token } })
        .then((r) => r.json())
        .then((d) => setAngkatanList(d.data || []))
        .catch(() => {});
    }
    if (komunitasList.length === 0) {
      fetch(`${API_BASE}/communities?per_page=50`, { headers: { 'X-IA5-Token': token } })
        .then((r) => r.json())
        .then((d) => setKomunitasList((d.data || []).map((c: any) => ({ id: c.id, name: c.name }))))
        .catch(() => {});
    }
  }

  function applyMemberFilter() {
    setFilterAngkatan(pendingAngkatan);
    setFilterKomunitasId(pendingKomunitasId);
    setFilterOpen(false);
  }

  function resetMemberFilter() {
    setPendingAngkatan(null);
    setPendingKomunitasId(null);
    setFilterAngkatan(null);
    setFilterKomunitasId(null);
    setFilterOpen(false);
  }

  // Loads the directory once a session becomes active (fresh login OR a
  // restored session on app relaunch — the persisted-session effect above
  // only restores `token`/`user`, so without this the Directory tab stayed
  // empty until a manual pull-to-refresh) and re-runs it whenever the filter
  // selection changes (state updates from applyMemberFilter aren't visible
  // to a loadMembers() call made in the same tick, so this effect is the
  // reliable trigger instead).
  useEffect(() => {
    if (!token) return;
    loadMembers(search);
  }, [token, filterAngkatan, filterKomunitasId]);

  // Feeds the burger drawer's profile card (avatar/angkatan/city/roles) — the
  // same /member/{id} shape ProfileScreen already fetches for itself.
  useEffect(() => {
    if (!token || !user) return;
    let alive = true;
    fetch(`${API_BASE}/member/${user.id}`, { headers: { 'X-IA5-Token': token } })
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => {
        if (!alive || !m) return;
        setMeProfile({
          name: m.name,
          avatar: m.avatar,
          angkatan: m.angkatan,
          city: m.kota_dan_provinsi,
          roles: m.roles,
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [token, user?.id]);

  // Poll the unread notification count while logged in — cheap single GET,
  // same 8-10s cadence as the chat thread poll.
  useEffect(() => {
    if (!token) return;
    let alive = true;
    async function tick() {
      try {
        const res = await chatApi.notifications(token!);
        if (alive) setUnreadCount(res.unread_count);
      } catch {
        // Silent — next tick retries.
      }
    }
    tick();
    const id = setInterval(tick, 15000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [token]);

  // Register this device's Expo push token once per login. Requires a
  // physical device — the Expo Go simulator/emulator cannot receive push.
  useEffect(() => {
    if (!token) return;
    let alive = true;
    (async () => {
      try {
        const { status: existing } = await Notifications.getPermissionsAsync();
        let status = existing;
        if (status !== 'granted') {
          const req = await Notifications.requestPermissionsAsync();
          status = req.status;
        }
        if (status !== 'granted') return;

        const projectId = Constants.expoConfig?.extra?.eas?.projectId;
        const tokenResponse = await Notifications.getExpoPushTokenAsync(
          projectId ? { projectId } : undefined,
        );
        const fallbackDeviceId = Constants.deviceName || 'unknown-device';
        const deviceId = await getStableDeviceId(fallbackDeviceId);
        if (alive) {
          await chatApi.registerPushToken(token!, tokenResponse.data, String(deviceId));
        }
      } catch {
        // Non-fatal — in-app polling still delivers new messages/notifications.
      }
    })();
    return () => {
      alive = false;
    };
  }, [token]);

  // Tapping a delivered notification deep-links into Chat or Notifications.
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as { type?: string; thread_id?: number };
      if (data?.type === 'chat_message' && data.thread_id) {
        chatApi.threads(token || '').then((res) => {
          const t = res.data.find((x) => x.id === data.thread_id);
          if (t) {
            setOpenChatThread(t);
            setTab('chat');
          }
        }).catch(() => {});
      } else if (data?.type === 'broadcast') {
        setTab('notifications');
      }
    });
    return () => sub.remove();
  }, [token]);

  // Routes a burger-menu tap to the right tab, or (Review App) straight to
  // the platform store listing.
  function handleNavigate(target: NavTarget) {
    setSelectedMemberId(null);
    setMarketplaceBrandId(null);
    setCommunityDeepLinkId(null);
    setEventDeepLinkId(null);
    setArtikelDeepLinkId(null);
    setOpenChatThread(null);
    if (target === 'review') {
      const url = Platform.OS === 'ios'
        ? `itms-apps://itunes.apple.com/app/id${APPLE_APP_ID}?action=write-review`
        : `market://details?id=${ANDROID_PACKAGE}`;
      Linking.openURL(url).catch(() => {});
      return;
    }
    setTab(target as Tab);
  }

  function logout() {
    clearUser();
    setToken(null);
    setUser(null);
    SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
    SecureStore.deleteItemAsync(USER_KEY).catch(() => {});
    setMeProfile(undefined);
    setUnreadCount(0);
    setMembers([]);
    setPhone('');
    setPassword('');
    setShowPassword(false);
    setSelectedMemberId(null);
    setTab('dashboard');
    // Session-scoped registration cache — see registrationsCache.ts's comment
    // on why a different alumni logging in next (same app process, no
    // reload) must never see the previous alumni's registrations/QR data.
    resetMyRegistrations();
    // Best-effort: remove any locally-cached QR images so they can't be served
    // to a different alumni who logs in next in the same app session.
    (async () => {
      try {
        const dir = FileSystem.cacheDirectory;
        if (dir) {
          const files = await FileSystem.readDirectoryAsync(dir);
          await Promise.all(
            files
              .filter((f) => f.startsWith('qr-'))
              .map((f) => FileSystem.deleteAsync(dir + f, { idempotent: true })),
          );
        }
      } catch {
        // Non-fatal — stale QR files are a privacy hygiene concern, not a logout blocker.
      }
    })();
  }

  // Android hardware back: pop the outermost level of nav state (a deep-link
  // detail overlay, then the active tab back to Dashboard). Nested screens
  // (CommunityScreen, MarketplaceScreen, etc.) register their own handler for
  // their internal list/detail/form state and this one only fires once those
  // report "not handled" — see useAndroidBack.ts.
  useAndroidBack(() => {
    if (!token) {
      if (authView === 'signup' || authView === 'forgot') {
        setAuthView('login');
        return true;
      }
      return false;
    }
    if (selectedMemberId != null) {
      setSelectedMemberId(null);
      return true;
    }
    if (marketplaceBrandId != null) {
      setMarketplaceBrandId(null);
      return true;
    }
    if (communityDeepLinkId != null) {
      setCommunityDeepLinkId(null);
      return true;
    }
    if (eventDeepLinkId != null) {
      setEventDeepLinkId(null);
      return true;
    }
    if (artikelDeepLinkId != null) {
      setArtikelDeepLinkId(null);
      return true;
    }
    if (tab !== 'dashboard') {
      setTab('dashboard');
      return true;
    }
    return false;
  });

  // Hold rendering until fonts are ready AND the persisted-session restore
  // above has resolved (prevents a flash of the login screen for an
  // already-logged-in user). BootScreen takes over from the native splash
  // the instant it mounts.
  if (!fontsLoaded || sessionRestoring) {
    return <BootScreen />;
  }

  // ---------- SIGN UP SCREEN ----------
  if (!token && authView === 'signup') {
    return <SignUpScreen onBackToLogin={() => setAuthView('login')} />;
  }

  // ---------- FORGOT PASSWORD SCREEN ----------
  if (!token && authView === 'forgot') {
    return <ForgotPasswordScreen onBackToLogin={() => setAuthView('login')} />;
  }

  // ---------- GOOGLE SIGN-UP COMPLETION SCREEN ----------
  if (!token && authView === 'google-complete' && googlePending) {
    return (
      <GoogleCompleteScreen
        email={googlePending.email}
        name={googlePending.name}
        idToken={googlePending.idToken}
        onSuccess={(newToken, newUser) => applySession(newToken, newUser)}
        onBackToLogin={() => { setGooglePending(null); setAuthView('login'); }}
      />
    );
  }

  // ---------- LOGIN SCREEN ----------
  if (!token) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" />
        <KeyboardAwareScroll style={styles.flex} contentContainerStyle={styles.loginScroll}>
        <View style={styles.loginBox}>
          <Image source={logo} style={styles.logo} resizeMode="contain" />
          <Text style={styles.brand}>LIMA Circle</Text>
          <Text style={styles.subtitle}>Alumni Directory</Text>

          <TextInput
            style={styles.input}
            placeholder="Phone or Email"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            keyboardType="default"
            value={phone}
            onChangeText={setPhone}
          />
          <View style={styles.passwordRow}>
            <TextInput
              style={[styles.input, styles.passwordInput]}
              placeholder="Password"
              placeholderTextColor={colors.muted}
              secureTextEntry={!showPassword}
              value={password}
              onChangeText={setPassword}
            />
            <Pressable
              style={styles.eyeBtn}
              onPress={() => setShowPassword((v) => !v)}
              hitSlop={8}
              accessibilityLabel={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
            >
              <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.muted} />
            </Pressable>
          </View>

          <Pressable
            style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
            onPress={handleLogin}
            disabled={loading}
          >
            <Text style={styles.buttonText}>{loading ? 'Signing in…' : 'Sign In'}</Text>
          </Pressable>

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          <Pressable
            style={({ pressed }) => [styles.googleButton, pressed && styles.buttonPressed]}
            onPress={handleGoogleSignIn}
            disabled={loading}
          >
            <Ionicons name="logo-google" size={18} color={colors.primary} />
            <Text style={styles.googleButtonText}>Continue with Google</Text>
          </Pressable>

          {error && <Text style={styles.error}>{error}</Text>}

          <Pressable style={styles.signupLink} onPress={() => setAuthView('forgot')}>
            <Text style={styles.signupLinkText}>Lupa Password?</Text>
          </Pressable>

          <Pressable style={styles.signupLink} onPress={() => setAuthView('signup')}>
            <Text style={styles.signupLinkText}>Don’t have an account? Sign Up here..</Text>
          </Pressable>
        </View>
        </KeyboardAwareScroll>
      </View>
    );
  }

  // ---------- POST-LOGIN SPLASH (first login only) ----------
  if (splashSeen === null) {
    return <BootScreen />;
  }
  if (!splashSeen) {
    return <PostLoginSplashScreen onDone={markSplashSeen} />;
  }

  // ---------- AUTHENTICATED (tabbed) ----------
  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      {tab === 'dashboard' ? (
        <DashboardScreen
          token={token}
          userName={user?.name}
          onOpenBrand={(id) => { setMarketplaceBrandId(id); setTab('marketplace'); }}
          onOpenMember={(id) => { setSelectedMemberId(id); setTab('directory'); }}
          onOpenCommunity={(id) => { setCommunityDeepLinkId(id); setTab('community'); }}
          onOpenEvent={(id) => { setEventDeepLinkId(id); setTab('event'); }}
          onOpenArtikel={(id) => { setArtikelDeepLinkId(id); setTab('article'); }}
          onInternalLink={handleAdInternalLink}
          onLogout={logout}
          profile={meProfile}
          onNavigate={handleNavigate}
          unreadCount={unreadCount}
        />
      ) : tab === 'profile' ? (
        <ProfileScreen
          token={token}
          userId={user!.id}
          onLogout={logout}
          onBackToDirectory={() => setTab('directory')}
          onNameUpdated={(name) => setUser((u) => (u ? { ...u, name } : u))}
          profile={meProfile}
          onNavigate={handleNavigate}
          unreadCount={unreadCount}
          canApproveAngkatan={!!user?.caps?.appoint_pengurus}
        />
      ) : tab === 'marketplace' ? (
        <MarketplaceScreen
          token={token}
          viewerId={user!.id}
          onLogout={logout}
          initialBrandId={marketplaceBrandId}
          canManage={!!user?.caps?.manage_own_brand}
          profile={meProfile}
          onNavigate={handleNavigate}
          unreadCount={unreadCount}
          onInternalLink={handleAdInternalLink}
        />
      ) : tab === 'community' ? (
        <CommunityScreen
          token={token}
          canManage={!!user?.caps?.manage_community}
          onLogout={logout}
          initialCommunityId={communityDeepLinkId}
          profile={meProfile}
          onNavigate={handleNavigate}
          unreadCount={unreadCount}
          onInternalLink={handleAdInternalLink}
        />
      ) : tab === 'my-marketplace' ? (
        <MyMarketplaceScreen
          token={token}
          viewerId={user!.id}
          canManage={!!user?.caps?.manage_own_brand}
          onBack={() => setTab('dashboard')}
          onLogout={logout}
          profile={meProfile}
          onNavigate={handleNavigate}
          unreadCount={unreadCount}
        />
      ) : tab === 'my-komunitas' ? (
        <MyKomunitasScreen
          token={token}
          onBack={() => setTab('dashboard')}
          onLogout={logout}
          isIALima={!!user?.caps?.appoint_pengurus}
          profile={meProfile}
          onNavigate={handleNavigate}
          unreadCount={unreadCount}
        />
      ) : tab === 'event' ? (
        <EventScreen
          token={token}
          canCreate={!!(user?.caps?.create_angkatan_event || user?.caps?.create_org_event || user?.caps?.create_community_event)}
          canOrg={!!user?.caps?.create_org_event}
          canKomunitas={!!user?.caps?.create_community_event}
          canAngkatan={!!user?.caps?.create_angkatan_event}
          onLogout={logout}
          initialEventId={eventDeepLinkId}
          profile={meProfile}
          onNavigate={handleNavigate}
          unreadCount={unreadCount}
          onInternalLink={handleAdInternalLink}
        />
      ) : tab === 'my-event' ? (
        <MyEventScreen
          token={token}
          onBack={() => setTab('dashboard')}
          onLogout={logout}
          canCreate={!!(user?.caps?.create_angkatan_event || user?.caps?.create_org_event || user?.caps?.create_community_event)}
          canOrg={!!user?.caps?.create_org_event}
          canKomunitas={!!user?.caps?.create_community_event}
          canAngkatan={!!user?.caps?.create_angkatan_event}
          isIALima={!!user?.caps?.appoint_pengurus}
          profile={meProfile}
          onNavigate={handleNavigate}
          unreadCount={unreadCount}
        />
      ) : tab === 'article' ? (
        <View style={styles.flex}>
          <Header title="Artikel" onLogout={logout} profile={meProfile} onNavigate={handleNavigate} unreadCount={unreadCount} />
          <ArtikelScreen
            token={token}
            canCreate={true}
            isIALima={!!user?.caps?.appoint_pengurus}
            initialArtikelId={artikelDeepLinkId}
            onInternalLink={handleAdInternalLink}
          />
        </View>
      ) : tab === 'my-artikel' ? (
        <View style={styles.flex}>
          <Header title="My Artikel" onBack={() => setTab('dashboard')} onLogout={logout} profile={meProfile} onNavigate={handleNavigate} unreadCount={unreadCount} />
          <MyArtikelScreen token={token} isIALima={!!user?.caps?.appoint_pengurus} />
        </View>
      ) : tab === 'chat' ? (
        openChatThread ? (
          <ChatThreadScreen
            token={token}
            thread={openChatThread}
            onBack={() => setOpenChatThread(null)}
            onLogout={logout}
            profile={meProfile}
            onNavigate={handleNavigate}
            unreadCount={unreadCount}
          />
        ) : (
          <ChatInboxScreen
            token={token}
            onOpenThread={setOpenChatThread}
            onOpenBroadcast={() => setTab('broadcast')}
            canBroadcast={!!(user?.caps?.message_angkatan || user?.caps?.message_komunitas || user?.caps?.message_all)}
            onLogout={logout}
            profile={meProfile}
            onNavigate={handleNavigate}
            unreadCount={unreadCount}
          />
        )
      ) : tab === 'broadcast' ? (
        <BroadcastComposerScreen
          token={token}
          angkatan={user?.angkatan}
          canMessageAngkatan={!!user?.caps?.message_angkatan}
          canMessageKomunitas={!!user?.caps?.message_komunitas}
          canMessageAll={!!user?.caps?.message_all}
          onBack={() => setTab('chat')}
          onLogout={logout}
          profile={meProfile}
          onNavigate={handleNavigate}
          unreadCount={unreadCount}
        />
      ) : tab === 'notifications' ? (
        <NotificationsScreen
          token={token!}
          onOpenThread={(threadId) => {
            // The inbox already fetched this thread's shape once; re-derive it
            // via a fresh threads() call so ChatThreadScreen gets full data.
            chatApi.threads(token!).then((res) => {
              const t = res.data.find((x) => x.id === threadId);
              if (t) {
                setOpenChatThread(t);
                setTab('chat');
              }
            });
          }}
          onRead={() => setUnreadCount(0)}
          onLogout={logout}
          profile={meProfile}
          onNavigate={handleNavigate}
          unreadCount={unreadCount}
        />
      ) : tab === 'about' ? (
        <StaticPageScreen
          slug="about-lima-circle"
          fallbackTitle="About LIMA Circle"
          onBack={() => setTab('dashboard')}
          onLogout={logout}
          profile={meProfile}
          onNavigate={handleNavigate}
          unreadCount={unreadCount}
        />
      ) : tab === 'privacy' ? (
        <StaticPageScreen
          slug="privacy-policy"
          fallbackTitle="Privacy Policy"
          onBack={() => setTab('dashboard')}
          onLogout={logout}
          profile={meProfile}
          onNavigate={handleNavigate}
          unreadCount={unreadCount}
        />
      ) : tab === 'terms' ? (
        <StaticPageScreen
          slug="terms-and-conditions"
          fallbackTitle="Terms and Conditions"
          onBack={() => setTab('dashboard')}
          onLogout={logout}
          profile={meProfile}
          onNavigate={handleNavigate}
          unreadCount={unreadCount}
        />
      ) : tab === 'delete-account' ? (
        <DeleteAccountScreen
          token={token!}
          onBack={() => setTab('dashboard')}
          onLogout={logout}
          onDeleted={logout}
          profile={meProfile}
          onNavigate={handleNavigate}
          unreadCount={unreadCount}
        />
      ) : selectedMemberId ? (
        <MemberDetailScreen
          memberId={selectedMemberId}
          token={token}
          viewer={user}
          onBack={() => setSelectedMemberId(null)}
          onLogout={logout}
          profile={meProfile}
          onNavigate={handleNavigate}
          unreadCount={unreadCount}
          onOpenThread={(thread) => {
            setSelectedMemberId(null);
            setOpenChatThread(thread);
            setTab('chat');
          }}
        />
      ) : (
      <View style={styles.flex}>
      <Header title="Alumni" onLogout={logout} profile={meProfile} onNavigate={handleNavigate} unreadCount={unreadCount} />

      <View style={styles.searchRow}>
        <TextInput
          style={[styles.input, styles.searchInput]}
          placeholder="Cari nama, jabatan, kota…"
          placeholderTextColor={colors.muted}
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={() => loadMembers(search)}
        />
        <Pressable
          style={({ pressed }) => [styles.searchBtn, pressed && styles.buttonPressed]}
          onPress={() => loadMembers(search)}
        >
          <Text style={styles.searchBtnText}>Go</Text>
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.filterBtn, pressed && styles.buttonPressed]}
          onPress={openMemberFilter}
        >
          <Ionicons name="filter" size={18} color={colors.white} />
        </Pressable>
      </View>

      <RightDrawer visible={filterOpen} onClose={() => setFilterOpen(false)} widthPercent={70}>
        <View style={styles.drawerContent}>
          <Text style={styles.drawerTitle}>Filter Alumni</Text>

          <Text style={styles.filterLabel}>Angkatan</Text>
          <Pressable style={styles.pickerBtn} onPress={() => setAngkatanPickerOpen(true)}>
            <Text style={pendingAngkatan ? styles.pickerBtnText : styles.pickerBtnPlaceholder}>
              {pendingAngkatan || 'Semua Angkatan'}
            </Text>
            <Ionicons name="chevron-down" size={16} color={colors.muted} />
          </Pressable>

          <Text style={styles.filterLabel}>Anggota Komunitas</Text>
          <Pressable style={styles.pickerBtn} onPress={() => setKomunitasPickerOpen(true)}>
            <Text style={pendingKomunitasName ? styles.pickerBtnText : styles.pickerBtnPlaceholder} numberOfLines={1}>
              {pendingKomunitasName || 'Semua Komunitas'}
            </Text>
            <Ionicons name="chevron-down" size={16} color={colors.muted} />
          </Pressable>

          <View style={styles.drawerActions}>
            <Pressable style={styles.drawerResetBtn} onPress={resetMemberFilter}>
              <Text style={styles.drawerResetText}>Reset</Text>
            </Pressable>
            <Pressable style={styles.drawerApplyBtn} onPress={applyMemberFilter}>
              <Text style={styles.drawerApplyText}>Terapkan Filter</Text>
            </Pressable>
          </View>
        </View>
      </RightDrawer>

      <Modal visible={angkatanPickerOpen} transparent animationType="fade" onRequestClose={() => setAngkatanPickerOpen(false)}>
        <Pressable style={styles.pickerBackdrop} onPress={() => setAngkatanPickerOpen(false)}>
          <Pressable style={styles.typeSheet} onPress={() => {}}>
            <Text style={styles.linkPickerTitle}>Pilih Angkatan</Text>
            <ScrollView style={{ maxHeight: 320 }}>
              <Pressable style={styles.typeOpt} onPress={() => { setPendingAngkatan(null); setAngkatanPickerOpen(false); }}>
                <Text style={styles.typeOptText}>Semua Angkatan</Text>
              </Pressable>
              {angkatanList.map((a) => (
                <Pressable key={a} style={styles.typeOpt} onPress={() => { setPendingAngkatan(a); setAngkatanPickerOpen(false); }}>
                  <Text style={styles.typeOptText}>{a}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={komunitasPickerOpen} transparent animationType="fade" onRequestClose={() => setKomunitasPickerOpen(false)}>
        <Pressable style={styles.pickerBackdrop} onPress={() => setKomunitasPickerOpen(false)}>
          <Pressable style={styles.typeSheet} onPress={() => {}}>
            <Text style={styles.linkPickerTitle}>Pilih Komunitas</Text>
            <ScrollView style={{ maxHeight: 320 }}>
              <Pressable style={styles.typeOpt} onPress={() => { setPendingKomunitasId(null); setKomunitasPickerOpen(false); }}>
                <Text style={styles.typeOptText}>Semua Komunitas</Text>
              </Pressable>
              {komunitasList.map((c) => (
                <Pressable key={c.id} style={styles.typeOpt} onPress={() => { setPendingKomunitasId(c.id); setKomunitasPickerOpen(false); }}>
                  <Text style={styles.typeOptText}>{c.name}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {loading && <ActivityIndicator style={{ marginTop: 20 }} color={colors.primary} />}
      {error && <Text style={styles.error}>{error}</Text>}

      <FlatList
        data={members}
        keyExtractor={(m) => String(m.id)}
        contentContainerStyle={{ padding: 12 }}
        onRefresh={() => loadMembers(search)}
        refreshing={loading}
        ListEmptyComponent={
          !loading ? <Text style={styles.empty}>No members found.</Text> : null
        }
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
            onPress={() => setSelectedMemberId(item.id)}
          >
            <View style={{ position: 'relative' }}>
              {item.avatar?.thumbnail ? (
                <Image source={{ uri: item.avatar.thumbnail }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, styles.avatarFallback]}>
                  <Text style={styles.avatarLetter}>{item.name?.charAt(0) || '?'}</Text>
                </View>
              )}
              {item.is_member && <VerifiedBadge />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.meta}>
                {[item.job_title, item.company].filter(Boolean).join(' · ')}
              </Text>
              <View style={styles.metaRow}>
                {!!item.angkatan && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>Angkatan {item.angkatan}</Text>
                  </View>
                )}
                {!!item.city && <Text style={[styles.metaLight, styles.metaCity]} numberOfLines={1}>{item.city}</Text>}
              </View>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        )}
      />
      </View>
      )}

      {/* Bottom tab bar — floating icon-only pill, pad by the bottom inset so
          it clears the gesture nav. */}
      <View style={[styles.tabBarWrap, { paddingBottom: insets.bottom || 10 }]}>
        <View style={styles.tabBar}>
          {([
            { key: 'directory', icon: 'people' },
            { key: 'community', icon: 'people-circle' },
            { key: 'marketplace', icon: 'storefront' },
            { key: 'event', icon: 'calendar' },
            { key: 'article', icon: 'newspaper' },
          ] as const).map((t) => {
            const active = tab === t.key;
            return (
              <Pressable
                key={t.key}
                style={[styles.tabItem, active && styles.tabItemActive]}
                onPress={() => {
                  setSelectedMemberId(null);
                  setMarketplaceBrandId(null);
                  setCommunityDeepLinkId(null);
                  setEventDeepLinkId(null);
                  setArtikelDeepLinkId(null);
                  setTab(t.key);
                }}
              >
                <Ionicons
                  name={(active ? t.icon : `${t.icon}-outline`) as any}
                  size={24}
                  color={active ? colors.white : colors.muted}
                />
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

export default function App() {
  // SafeAreaProvider must wrap the tree so useSafeAreaInsets() works everywhere.
  return (
    <SafeAreaProvider>
      <AppInner />
      <ReportSheetHost />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  center: { justifyContent: 'center', alignItems: 'center' },

  // ---- Bottom tab bar — floating icon-only pill ----
  tabBarWrap: { paddingHorizontal: 12, backgroundColor: colors.bg },
  tabBar: {
    flexDirection: 'row', height: 56, borderRadius: 24, overflow: 'hidden',
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', height: '100%' },
  tabItemActive: { backgroundColor: colors.primary },

  // ---- Login ----
  loginScroll: { flexGrow: 1, justifyContent: 'center' },
  loginBox: { flex: 1, justifyContent: 'center', padding: 28, maxWidth: 420, width: '100%', alignSelf: 'center' },
  logo: { width: 96, height: 96, alignSelf: 'center', marginBottom: 12 },
  brand: { fontFamily: fonts.heading, fontSize: 30, textAlign: 'center', color: colors.primary },
  subtitle: { fontFamily: fonts.body, fontSize: 15, color: colors.muted, textAlign: 'center', marginBottom: 28 },

  input: {
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 13, fontSize: 16, marginBottom: 12,
    fontFamily: fonts.body, color: colors.heading,
  },
  passwordRow: { position: 'relative' },
  passwordInput: { paddingRight: 44 },
  eyeBtn: { position: 'absolute', right: 2, top: 0, bottom: 12, justifyContent: 'center', paddingHorizontal: 12 },
  button: {
    backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 15,
    alignItems: 'center', marginTop: 6,
  },
  buttonPressed: { backgroundColor: colors.primaryDark },
  buttonText: { color: colors.white, fontFamily: fonts.headingSemi, fontSize: 16 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', marginTop: 18, marginBottom: 4, gap: 10 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { color: colors.muted, fontFamily: fonts.body, fontSize: 12 },
  googleButton: {
    flexDirection: 'row', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
    borderRadius: 12, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', gap: 10,
  },
  googleButtonText: { color: colors.heading, fontFamily: fonts.bodySemi, fontSize: 15 },
  error: { color: colors.danger, textAlign: 'center', marginTop: 14, fontFamily: fonts.bodyMedium },
  signupLink: { alignItems: 'center', marginTop: 22 },
  signupLinkText: { color: colors.primary, fontFamily: fonts.bodyMedium, fontSize: 14 },

  // ---- Directory header ----
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end',
    paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14,
    backgroundColor: colors.primary, overflow: 'visible', zIndex: 10,
  },
  headerLogo: {
    position: 'absolute', left: 14, top: 8, width: 78, height: 78, zIndex: 11,
  },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  greetBlock: { alignItems: 'flex-end' },
  hello: { fontFamily: fonts.heading, fontSize: 18, color: colors.white },
  headerSub: { fontFamily: fonts.body, fontSize: 12, color: '#DCE7E1' },
  burger: { width: 26, height: 20, justifyContent: 'space-between', paddingVertical: 2 },
  burgerLine: { height: 2.5, borderRadius: 2, backgroundColor: colors.white },

  // Burger drawer
  menuBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', flexDirection: 'row', justifyContent: 'flex-end' },
  menuPanel: { width: 250, backgroundColor: colors.card, paddingTop: 44, paddingHorizontal: 10 },
  menuHeading: { fontFamily: fonts.heading, fontSize: 20, color: colors.primary, paddingHorizontal: 10, marginBottom: 10 },
  menuItem: { paddingVertical: 14, paddingHorizontal: 10, borderTopWidth: 1, borderTopColor: colors.bgAlt },
  menuItemText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.heading },
  menuLogout: { paddingVertical: 14, paddingHorizontal: 10, borderTopWidth: 1, borderTopColor: colors.border, marginTop: 8 },
  menuLogoutText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.danger },

  // ---- Welcome banner (directory, once after login) ----
  welcomeCard: {
    marginHorizontal: 12, marginTop: 40, backgroundColor: colors.card,
    borderRadius: 14, borderLeftWidth: 4, borderLeftColor: colors.secondary,
    paddingVertical: 14, paddingHorizontal: 16,
    borderWidth: 1, borderColor: colors.border,
    shadowColor: colors.primaryDark, shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  welcomeHi: { fontFamily: fonts.heading, fontSize: 20, color: colors.heading },
  welcomeMsg: { fontFamily: fonts.body, fontSize: 14, color: colors.text, marginTop: 4, lineHeight: 20 },

  // ---- Search ----
  searchRow: { flexDirection: 'row', paddingHorizontal: 16, paddingTop: 46, gap: 8 },
  searchRowTight: { paddingTop: 14 },
  searchInput: {
    flex: 1, backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 14, paddingVertical: 10, fontFamily: fonts.body, fontSize: 14, color: colors.heading,
    marginBottom: 0,
  },
  searchBtn: { backgroundColor: colors.primary, borderRadius: 12, paddingHorizontal: 16, justifyContent: 'center' },
  searchBtnText: { color: colors.white, fontFamily: fonts.bodyMedium, fontSize: 13 },
  filterBtn: {
    backgroundColor: colors.primary, borderRadius: 12, width: 44,
    alignItems: 'center', justifyContent: 'center',
  },
  filterLabel: {
    fontFamily: fonts.bodySemi, fontSize: 11, color: colors.muted, letterSpacing: 0.5,
    textTransform: 'uppercase', marginTop: 18, marginBottom: 8,
  },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 40, fontFamily: fonts.body },

  // ---- Alumni filter drawer ----
  drawerContent: { flex: 1, padding: 20, paddingTop: 50 },
  drawerTitle: { fontFamily: fonts.heading, fontSize: 20, color: colors.heading, marginBottom: 8 },
  pickerBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 13,
  },
  pickerBtnText: { fontFamily: fonts.body, fontSize: 15, color: colors.heading },
  pickerBtnPlaceholder: { fontFamily: fonts.body, fontSize: 15, color: colors.muted },
  drawerActions: { marginTop: 28, gap: 10 },
  drawerApplyBtn: { backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  drawerApplyText: { color: colors.white, fontFamily: fonts.headingSemi, fontSize: 15 },
  drawerResetBtn: { borderRadius: 12, paddingVertical: 14, alignItems: 'center', borderWidth: 1.5, borderColor: colors.border },
  drawerResetText: { color: colors.muted, fontFamily: fonts.bodySemi, fontSize: 14 },

  // ---- Angkatan/Komunitas picker sheets (mirrors CommunityFormScreen's type picker) ----
  pickerBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  typeSheet: { backgroundColor: colors.card, borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, paddingBottom: 28 },
  linkPickerTitle: { fontFamily: fonts.heading, fontSize: 18, color: colors.heading, marginBottom: 14 },
  typeOpt: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  typeOptText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.heading },

  // ---- Member card ----
  card: {
    backgroundColor: colors.card, borderRadius: 14, padding: 14, marginBottom: 10,
    flexDirection: 'row', alignItems: 'center', gap: 14,
    borderWidth: 1, borderColor: colors.border,
    shadowColor: colors.primaryDark, shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: { width: 0, height: 2 },
  },
  cardPressed: { backgroundColor: colors.bgAlt },
  chevron: { fontFamily: fonts.heading, fontSize: 24, color: colors.muted, marginLeft: 4 },
  avatar: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.bgAlt },
  avatarFallback: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  avatarLetter: { fontFamily: fonts.heading, fontSize: 22, color: colors.primary },
  name: { fontFamily: fonts.headingSemi, fontSize: 16, color: colors.heading },
  meta: { fontFamily: fonts.body, fontSize: 13, color: colors.text, marginTop: 3 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  metaLight: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  metaCity: { flexShrink: 1 },
  badge: { backgroundColor: colors.bgAlt, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.primary },
});
