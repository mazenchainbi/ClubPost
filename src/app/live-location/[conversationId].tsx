import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Pressable,
  ScrollView,
  Switch,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUser } from '@clerk/expo';
import * as Location from 'expo-location';
import { Camera, Map, Marker, type CameraRef } from '@maplibre/maplibre-react-native';
import type { RealtimeChannel } from '@supabase/supabase-js';

import { useTheme } from '../../../lib/theme-context';
import { useLanguage } from '../../../lib/language-context';
import { useSupabase } from '../../../lib/supabase';
import {
  distanceInMeters,
  formatDistance,
  isBackgroundLocationEnabled,
  liveLocationTopic,
  parseLiveLocationPayload,
  sendLiveLocation,
  sendLiveLocationEvent,
  startBackgroundLocationSharing,
  stopBackgroundLocationSharing,
  type LiveLocationPoint,
  type LiveLocationSession,
} from '../../../lib/live-location';
import Icon from '../../../components/ui/Icon';
import Banner from '../../../components/ui/Banner';

const DURATIONS = [15, 30, 60] as const;
const SESSION_POLL_INTERVAL_MS = 4_000;
const LOCATION_SEND_INTERVAL_MS = 5_000;
const LOCATION_SEND_DISTANCE_METERS = 12;
const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

function formatRemaining(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function asPoint(location: Location.LocationObject): LiveLocationPoint {
  return {
    latitude: location.coords.latitude,
    longitude: location.coords.longitude,
    accuracy: Number.isFinite(location.coords.accuracy) ? location.coords.accuracy : null,
    timestamp: location.timestamp,
  };
}

export default function LiveLocationScreen() {
  const { colors, shadows } = useTheme();
  const { t: tr } = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const supabase = useSupabase();
  const { user, isLoaded: isUserLoaded } = useUser();
  const cameraRef = useRef<CameraRef>(null);
  const receiveChannelRef = useRef<RealtimeChannel | null>(null);
  const lastSentRef = useRef<LiveLocationPoint | null>(null);
  const lastSentAtRef = useRef(0);
  const hasCenteredBothRef = useRef(false);

  const params = useLocalSearchParams<{ conversationId: string; title?: string }>();
  const conversationId = Number(params.conversationId);
  const currentUserId = user?.id ?? null;
  const peerLabel = params.title || tr('liveLocation.otherParticipant');
  const ownLabel = user?.firstName || tr('liveLocation.you');

  const [peerId, setPeerId] = useState<string | null>(null);
  const [session, setSession] = useState<LiveLocationSession | null>(null);
  const [ownLocation, setOwnLocation] = useState<LiveLocationPoint | null>(null);
  const [peerLocation, setPeerLocation] = useState<LiveLocationPoint | null>(null);
  const [selectedDuration, setSelectedDuration] = useState<(typeof DURATIONS)[number]>(30);
  const [backgroundEnabled, setBackgroundEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState<string | null>(null);
  const [trackingError, setTrackingError] = useState<string | null>(null);
  const loadSessionInFlightRef = useRef(false);

  const sessionIsExpired = !!session && new Date(session.expires_at).getTime() <= now;
  const sessionIsActive = session?.status === 'active' && !sessionIsExpired;
  const isIncomingInvitation =
    session?.status === 'pending' && session.recipient_id === currentUserId && !sessionIsExpired;
  const isOutgoingInvitation =
    session?.status === 'pending' && session.requester_id === currentUserId && !sessionIsExpired;
  const remainingMs = sessionIsActive && session ? new Date(session.expires_at).getTime() - now : 0;
  const remainingLabel = formatRemaining(remainingMs);
  const activeSessionId = sessionIsActive ? session?.id ?? null : null;

  const loadSession = useCallback(async () => {
    if (!isUserLoaded) return;
    if (!Number.isSafeInteger(conversationId) || conversationId <= 0 || !currentUserId) {
      setError(tr('liveLocation.conversationUnavailable'));
      setLoading(false);
      return;
    }
    if (loadSessionInFlightRef.current) return;

    loadSessionInFlightRef.current = true;
    try {
      const [peerResult, sessionResult] = await Promise.all([
        supabase.rpc('get_live_location_peer', { p_conversation_id: conversationId }),
        supabase
          .from('live_location_sessions')
          .select(
            'id, conversation_id, requester_id, recipient_id, duration_minutes, status, requester_consented_at, recipient_consented_at, created_at, expires_at, ended_at, ended_by',
          )
          .eq('conversation_id', conversationId)
          .in('status', ['pending', 'active'])
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      if (peerResult.error) {
        setError(peerResult.error.message);
        return;
      }

      setPeerId(typeof peerResult.data === 'string' ? peerResult.data : null);

      if (sessionResult.error) {
        setError(sessionResult.error.message);
      } else {
        const nextSession = (sessionResult.data ?? null) as LiveLocationSession | null;
        setSession(nextSession);
        if (!nextSession || nextSession.status !== 'active' || new Date(nextSession.expires_at).getTime() <= Date.now()) {
          setOwnLocation(null);
          setPeerLocation(null);
        }
        setError(null);
      }
    } catch (loadError: unknown) {
      setError(errorMessage(loadError, tr('liveLocation.sessionLoadFailed')));
    } finally {
      loadSessionInFlightRef.current = false;
      setLoading(false);
    }
  }, [conversationId, currentUserId, isUserLoaded, supabase, tr]);

  useEffect(() => {
    void loadSession();
    const poll = setInterval(() => void loadSession(), SESSION_POLL_INTERVAL_MS);
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void loadSession();
        setNow(Date.now());
      }
    });
    const clock = setInterval(() => setNow(Date.now()), 1000);

    return () => {
      clearInterval(poll);
      clearInterval(clock);
      appStateSubscription.remove();
    };
  }, [loadSession]);

  useEffect(() => {
    let cancelled = false;
    if (!sessionIsActive || !activeSessionId || !currentUserId) {
      setBackgroundEnabled(false);
      if (session?.id) void stopBackgroundLocationSharing(session.id);
      return;
    }

    void isBackgroundLocationEnabled(activeSessionId)
      .then((enabled) => {
        if (!cancelled) setBackgroundEnabled(enabled);
      })
      .catch((backgroundError: unknown) => {
        console.warn('[live-location] Could not read background setting:', backgroundError);
      });

    return () => {
      cancelled = true;
    };
  }, [activeSessionId, sessionIsActive, currentUserId, session?.id]);

  useEffect(() => {
    if (!activeSessionId || !peerId || !currentUserId) return;

    let cancelled = false;
    let locationSubscription: Location.LocationSubscription | null = null;
    let receivingChannel: RealtimeChannel | null = null;

    const publishIfNeeded = async (point: LiveLocationPoint) => {
      if (cancelled) return;
      const previous = lastSentRef.current;
      const timeSinceLast = Date.now() - lastSentAtRef.current;
      const movedEnough = !previous || distanceInMeters(previous, point) >= LOCATION_SEND_DISTANCE_METERS;
      if (!movedEnough && timeSinceLast < LOCATION_SEND_INTERVAL_MS) return;

      lastSentRef.current = point;
      lastSentAtRef.current = Date.now();
      try {
        await sendLiveLocation(supabase, activeSessionId, currentUserId, point);
        setTrackingError(null);
      } catch (publishError: unknown) {
        if (!cancelled) setTrackingError(errorMessage(publishError, tr('liveLocation.locationSendFailed')));
      }
    };

    const startTracking = async () => {
      const permission = await Location.getForegroundPermissionsAsync();
      if (cancelled) return;
      if (permission.status !== 'granted') {
        setTrackingError(tr('liveLocation.locationPermissionMissing'));
        return;
      }

      receivingChannel = supabase
        .channel(liveLocationTopic(activeSessionId, peerId), { config: { private: true } })
        .on('broadcast', { event: 'location' }, (message) => {
          const parsed = parseLiveLocationPayload(message.payload);
          if (parsed) setPeerLocation(parsed);
        })
        .on('broadcast', { event: 'session_ended' }, () => {
          setSession((current) =>
            current && current.id === activeSessionId
              ? { ...current, status: 'ended', ended_at: new Date().toISOString() }
              : current,
          );
          setPeerLocation(null);
          void stopBackgroundLocationSharing(activeSessionId);
          setBackgroundEnabled(false);
        });

      receiveChannelRef.current = receivingChannel;
      receivingChannel.subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setTrackingError(tr('liveLocation.channelConnectionFailed'));
        }
      });

      const initial = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      if (cancelled) return;

      const initialPoint = asPoint(initial);
      setOwnLocation(initialPoint);
      await publishIfNeeded(initialPoint);

      if (cancelled) return;
      locationSubscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 5_000,
          distanceInterval: 8,
        },
        (location) => {
          const point = asPoint(location);
          setOwnLocation(point);
          void publishIfNeeded(point);
        },
      );

      if (cancelled) locationSubscription.remove();
    };

    void startTracking().catch((trackingErrorValue: unknown) => {
      if (!cancelled) {
        setTrackingError(errorMessage(trackingErrorValue, tr('liveLocation.trackingFailed')));
      }
    });

    return () => {
      cancelled = true;
      locationSubscription?.remove();
      if (receiveChannelRef.current === receivingChannel) receiveChannelRef.current = null;
      if (receivingChannel) void supabase.removeChannel(receivingChannel);
    };
  }, [activeSessionId, sessionIsActive, peerId, currentUserId, supabase, tr]);

  useEffect(() => {
    if (!peerLocation) return;

    const staleCheck = setInterval(() => {
      if (Date.now() - peerLocation.timestamp > 30_000) {
        setPeerLocation((current) =>
          current && Date.now() - current.timestamp > 30_000 ? null : current,
        );
      }
    }, 5_000);

    return () => clearInterval(staleCheck);
  }, [peerLocation]);

  useEffect(() => {
    hasCenteredBothRef.current = false;
  }, [activeSessionId]);

  useEffect(() => {
    if (!ownLocation) return;

    if (peerLocation && !hasCenteredBothRef.current) {
      hasCenteredBothRef.current = true;
      const midpointLongitude = (ownLocation.longitude + peerLocation.longitude) / 2;
      const midpointLatitude = (ownLocation.latitude + peerLocation.latitude) / 2;
      const coordinateSpan = Math.max(
        Math.abs(ownLocation.latitude - peerLocation.latitude),
        Math.abs(ownLocation.longitude - peerLocation.longitude),
      );
      const zoom =
        coordinateSpan > 0.5 ? 8 :
        coordinateSpan > 0.15 ? 10 :
        coordinateSpan > 0.05 ? 12 :
        coordinateSpan > 0.015 ? 14 : 15;

      cameraRef.current?.easeTo({
        center: [midpointLongitude, midpointLatitude],
        zoom,
        duration: 700,
        easing: 'ease',
      });
    } else if (!hasCenteredBothRef.current) {
      cameraRef.current?.easeTo({
        center: [ownLocation.longitude, ownLocation.latitude],
        zoom: 15,
        duration: 500,
        easing: 'ease',
      });
    }
  }, [ownLocation, peerLocation]);

  const distanceLabel = useMemo(() => {
    if (!ownLocation || !peerLocation) return null;
    return formatDistance(distanceInMeters(ownLocation, peerLocation));
  }, [ownLocation, peerLocation]);

  const canStart = !!peerId && !!currentUserId && !busy;

  const confirmLocationPermission = useCallback(async (): Promise<boolean> => {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert(tr('liveLocation.permissionTitle'), tr('liveLocation.permissionExplanation'));
        return false;
      }

      // Fail before creating or accepting a session if the device cannot provide a fix.
      await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      return true;
    } catch (permissionError: unknown) {
      Alert.alert(
        tr('liveLocation.locationUnavailableTitle'),
        errorMessage(permissionError, tr('liveLocation.locationUnavailable')),
      );
      return false;
    }
  }, [tr]);

  const createInvitation = async () => {
    if (!canStart) return;
    setBusy(true);
    setError(null);
    try {
      const allowed = await confirmLocationPermission();
      if (!allowed) return;

      const { data, error: createError } = await supabase.rpc('create_live_location_invitation', {
        p_conversation_id: conversationId,
        p_duration_minutes: selectedDuration,
      });
      if (createError) throw createError;
      setSession(data as LiveLocationSession);
      await loadSession();
    } catch (createError: unknown) {
      setError(errorMessage(createError, tr('liveLocation.invitationFailed')));
    } finally {
      setBusy(false);
    }
  };

  const acceptInvitation = async () => {
    if (!session || busy) return;
    setBusy(true);
    setError(null);
    try {
      const allowed = await confirmLocationPermission();
      if (!allowed) return;

      const { data, error: acceptError } = await supabase.rpc('accept_live_location_invitation', {
        p_session_id: session.id,
      });
      if (acceptError) throw acceptError;
      setSession(data as LiveLocationSession);
      await loadSession();
    } catch (acceptError: unknown) {
      setError(errorMessage(acceptError, tr('liveLocation.acceptFailed')));
    } finally {
      setBusy(false);
    }
  };

  const declineInvitation = async () => {
    if (!session || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { error: declineError } = await supabase.rpc('decline_live_location_invitation', {
        p_session_id: session.id,
      });
      if (declineError) throw declineError;
      setSession(null);
      setOwnLocation(null);
      setPeerLocation(null);
    } catch (declineError: unknown) {
      setError(errorMessage(declineError, tr('liveLocation.declineFailed')));
    } finally {
      setBusy(false);
    }
  };

  const stopSession = async () => {
    if (!session || busy) return;
    setBusy(true);
    setError(null);
    try {
      // Notify the other device first, then persist the session end. The database
      // update independently blocks new private-channel connections.
      try {
        await sendLiveLocationEvent(supabase, session.id, currentUserId ?? '', 'session_ended', {
          timestamp: Date.now(),
        });
      } catch {
        // The database stop below remains authoritative if the peer is offline.
      }

      const { error: stopError } = await supabase.rpc('stop_live_location_session', {
        p_session_id: session.id,
      });
      if (stopError) throw stopError;

      await stopBackgroundLocationSharing(session.id);
      setBackgroundEnabled(false);
      setSession({ ...session, status: 'ended', ended_at: new Date().toISOString() });
      setOwnLocation(null);
      setPeerLocation(null);
    } catch (stopError: unknown) {
      setError(errorMessage(stopError, tr('liveLocation.stopFailed')));
    } finally {
      setBusy(false);
    }
  };

  const toggleBackgroundSharing = async (enabled: boolean) => {
    if (!session || !currentUserId || !sessionIsActive || busy) return;
    setBusy(true);
    try {
      if (enabled) {
        const continueToSettings = await new Promise<boolean>((resolve) => {
          Alert.alert(
            tr('liveLocation.backgroundPermissionTitle'),
            tr('liveLocation.backgroundPermissionExplanation'),
            [
              { text: tr('common.cancel'), style: 'cancel', onPress: () => resolve(false) },
              { text: tr('liveLocation.continueBackground'), onPress: () => resolve(true) },
            ],
            { cancelable: false },
          );
        });
        if (!continueToSettings) return;

        const permission = await Location.requestBackgroundPermissionsAsync();
        if (permission.status !== 'granted') {
          Alert.alert(tr('liveLocation.backgroundPermissionTitle'), tr('liveLocation.backgroundPermissionExplanation'));
          return;
        }
        await startBackgroundLocationSharing(session.id, currentUserId);
        setBackgroundEnabled(true);
      } else {
        await stopBackgroundLocationSharing(session.id);
        setBackgroundEnabled(false);
      }
    } catch (backgroundError: unknown) {
      setTrackingError(errorMessage(backgroundError, tr('liveLocation.backgroundStartFailed')));
    } finally {
      setBusy(false);
    }
  };

  const pageBottomPadding = Math.max(insets.bottom, 16) + 16;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 18,
          paddingVertical: 12,
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}
      >
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/messages'))}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={tr('common.back')}
          style={{ marginRight: 12, padding: 4 }}
        >
          <Icon name="arrow-left" size={22} color={colors.navy} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.navy, fontSize: 18, fontWeight: '800' }}>{tr('liveLocation.title')}</Text>
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
            {peerLabel}
          </Text>
        </View>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: sessionIsActive ? colors.successBg : colors.surfaceAlt,
            borderRadius: 999,
            paddingHorizontal: 10,
            paddingVertical: 6,
          }}
        >
          <View
            style={{
              width: 7,
              height: 7,
              borderRadius: 99,
              marginRight: 6,
              backgroundColor: sessionIsActive ? colors.success : colors.mutedLight,
            }}
          />
          <Text style={{ color: sessionIsActive ? colors.success : colors.muted, fontSize: 11, fontWeight: '700' }}>
            {sessionIsActive ? tr('liveLocation.live') : tr('liveLocation.private')}
          </Text>
        </View>
      </View>

      {error && <View style={{ paddingHorizontal: 16, paddingTop: 12 }}><Banner>{error}</Banner></View>}
      {trackingError && <View style={{ paddingHorizontal: 16, paddingTop: 8 }}><Banner>{trackingError}</Banner></View>}

      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={{ color: colors.muted, marginTop: 12 }}>{tr('liveLocation.loading')}</Text>
        </View>
      ) : !peerId ? (
        <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
          <Text style={{ color: colors.navy, textAlign: 'center', fontWeight: '700', fontSize: 16 }}>
            {tr('liveLocation.conversationUnavailable')}
          </Text>
        </View>
      ) : sessionIsActive && session ? (
        <View style={{ flex: 1 }}>
          {ownLocation ? (
            <Map
              key={activeSessionId ?? 'live-location-map'}
              style={{ flex: 1 }}
              mapStyle={MAP_STYLE_URL}
              attribution
              logo
              compass
              scaleBar
              attributionPosition={{ bottom: 8, right: 8 }}
              logoPosition={{ bottom: 8, left: 8 }}
              compassPosition={{ top: 16, right: 16 }}
              scaleBarPosition={{ top: 16, left: 16 }}
            >
              <Camera
                ref={cameraRef}
                initialViewState={{
                  center: [ownLocation.longitude, ownLocation.latitude],
                  zoom: 15,
                }}
              />
              <Marker lngLat={[ownLocation.longitude, ownLocation.latitude]}>
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 20,
                    backgroundColor: colors.primary,
                    borderWidth: 4,
                    borderColor: colors.white,
                    ...shadows.floating,
                  }}
                />
              </Marker>
              {peerLocation && (
                <Marker lngLat={[peerLocation.longitude, peerLocation.latitude]}>
                  <View
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 20,
                      backgroundColor: '#E2556A',
                      borderWidth: 4,
                      borderColor: colors.white,
                      ...shadows.floating,
                    }}
                  />
                </Marker>
              )}
            </Map>
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
              <ActivityIndicator color={colors.primary} size="large" />
              <Text style={{ color: colors.muted, marginTop: 14, textAlign: 'center' }}>
                {tr('liveLocation.gettingYourLocation')}
              </Text>
            </View>
          )}

          <View
            style={{
              position: 'absolute',
              left: 16,
              right: 16,
              top: 14,
              padding: 14,
              borderRadius: 18,
              backgroundColor: colors.surface,
              ...shadows.card,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.navy, fontWeight: '800', fontSize: 14 }}>
                  {tr('liveLocation.sharingWith', { name: peerLabel })}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>
                  {tr('liveLocation.endsIn', { time: remainingLabel })}
                </Text>
              </View>
              <View style={{ backgroundColor: colors.successBg, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 }}>
                <Text style={{ color: colors.success, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{remainingLabel}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <View style={{ width: 9, height: 9, borderRadius: 10, backgroundColor: colors.primary, marginRight: 7 }} />
                <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>{ownLabel}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <View style={{ width: 9, height: 9, borderRadius: 10, backgroundColor: '#E2556A', marginRight: 7 }} />
                <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>{peerLabel}</Text>
              </View>
              {distanceLabel && (
                <Text style={{ color: colors.navy, fontSize: 12, fontWeight: '800' }}>{distanceLabel}</Text>
              )}
            </View>
            {!peerLocation && (
              <Text style={{ color: colors.muted, fontSize: 12, marginTop: 8 }}>
                {tr('liveLocation.waitingForPeer')}
              </Text>
            )}
          </View>

          <View
            style={{
              position: 'absolute',
              left: 16,
              right: 16,
              bottom: pageBottomPadding,
              paddingHorizontal: 14,
              paddingVertical: 12,
              backgroundColor: colors.surface,
              borderRadius: 18,
              ...shadows.card,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.navy, fontSize: 13, fontWeight: '700' }}>
                  {tr('liveLocation.backgroundTitle')}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3, lineHeight: 15 }}>
                  {tr('liveLocation.backgroundHint')}
                </Text>
              </View>
              <Switch
                value={backgroundEnabled}
                onValueChange={toggleBackgroundSharing}
                disabled={busy}
                trackColor={{ false: colors.border, true: colors.tintStrong }}
                thumbColor={backgroundEnabled ? colors.primary : colors.white}
                accessibilityLabel={tr('liveLocation.backgroundTitle')}
              />
            </View>
            <Pressable
              onPress={stopSession}
              disabled={busy}
              style={({ pressed }) => ({
                marginTop: 12,
                backgroundColor: pressed ? colors.danger : colors.dangerBg,
                borderWidth: 1,
                borderColor: colors.dangerBorder,
                borderRadius: 13,
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: 12,
                opacity: busy ? 0.6 : 1,
              })}
              accessibilityRole="button"
            >
              {busy ? <ActivityIndicator color={colors.danger} /> : (
                <Text style={{ color: colors.danger, fontWeight: '800' }}>{tr('liveLocation.stopSharing')}</Text>
              )}
            </Pressable>
          </View>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, padding: 20, paddingBottom: pageBottomPadding, justifyContent: 'center' }}
          showsVerticalScrollIndicator={false}
        >
          <View
            style={{
              width: 76,
              height: 76,
              alignSelf: 'center',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 24,
              backgroundColor: colors.tint,
              marginBottom: 20,
            }}
          >
            <Icon name="map-pin" size={34} color={colors.primary} />
          </View>

          {isIncomingInvitation ? (
            <>
              <Text style={{ color: colors.navy, fontSize: 23, fontWeight: '800', textAlign: 'center' }}>
                {tr('liveLocation.invitationTitle')}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 10 }}>
                {tr('liveLocation.invitationMessage', { name: peerLabel, minutes: session?.duration_minutes ?? 30 })}
              </Text>
              <View style={{ flexDirection: 'row', gap: 12, marginTop: 26 }}>
                <Pressable
                  onPress={declineInvitation}
                  disabled={busy}
                  style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}
                >
                  <Text style={{ color: colors.navy, fontWeight: '700' }}>{tr('liveLocation.decline')}</Text>
                </Pressable>
                <Pressable
                  onPress={acceptInvitation}
                  disabled={busy}
                  style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 14, borderRadius: 14, backgroundColor: colors.primary, opacity: busy ? 0.6 : 1 }}
                >
                  {busy ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>{tr('liveLocation.acceptAndShare')}</Text>}
                </Pressable>
              </View>
            </>
          ) : isOutgoingInvitation ? (
            <>
              <Text style={{ color: colors.navy, fontSize: 23, fontWeight: '800', textAlign: 'center' }}>
                {tr('liveLocation.waitingTitle')}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 10 }}>
                {tr('liveLocation.waitingMessage', { name: peerLabel })}
              </Text>
              <Text style={{ color: colors.mutedLight, fontSize: 12, textAlign: 'center', marginTop: 10 }}>
                {tr('liveLocation.invitationExpiresInFiveMinutes')}
              </Text>
              <Pressable
                onPress={stopSession}
                disabled={busy}
                style={{ marginTop: 24, borderRadius: 14, borderWidth: 1, borderColor: colors.dangerBorder, backgroundColor: colors.dangerBg, alignItems: 'center', paddingVertical: 14, opacity: busy ? 0.6 : 1 }}
              >
                <Text style={{ color: colors.danger, fontWeight: '800' }}>{tr('liveLocation.cancelInvitation')}</Text>
              </Pressable>
            </>
          ) : sessionIsExpired ? (
            <>
              <Text style={{ color: colors.navy, fontSize: 23, fontWeight: '800', textAlign: 'center' }}>
                {tr('liveLocation.expiredTitle')}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 10 }}>
                {tr('liveLocation.expiredMessage')}
              </Text>
              <Pressable onPress={() => setSession(null)} style={{ marginTop: 24, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', paddingVertical: 14 }}>
                <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>{tr('liveLocation.startNewShare')}</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={{ color: colors.navy, fontSize: 23, fontWeight: '800', textAlign: 'center' }}>
                {tr('liveLocation.inviteTitle')}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 10 }}>
                {tr('liveLocation.inviteSubtitle', { name: peerLabel })}
              </Text>

              <Text style={{ color: colors.navy, fontSize: 13, fontWeight: '800', marginTop: 28, marginBottom: 10 }}>
                {tr('liveLocation.durationLabel')}
              </Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {DURATIONS.map((duration) => {
                  const selected = selectedDuration === duration;
                  return (
                    <Pressable
                      key={duration}
                      onPress={() => setSelectedDuration(duration)}
                      style={{
                        flex: 1,
                        alignItems: 'center',
                        paddingVertical: 13,
                        borderRadius: 14,
                        backgroundColor: selected ? colors.tint : colors.surface,
                        borderWidth: 1,
                        borderColor: selected ? colors.primary : colors.border,
                      }}
                    >
                      <Text style={{ color: selected ? colors.primary : colors.navy, fontWeight: '800' }}>{duration}</Text>
                      <Text style={{ color: selected ? colors.primary : colors.muted, fontSize: 11, marginTop: 2 }}>{tr('liveLocation.minutes')}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={{ marginTop: 20, padding: 14, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Icon name="shield" size={20} color={colors.success} />
                  <Text style={{ color: colors.navy, fontWeight: '800', marginLeft: 9 }}>{tr('liveLocation.privacyTitle')}</Text>
                </View>
                <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 8 }}>
                  {tr('liveLocation.privacyDetails')}
                </Text>
              </View>

              <Pressable
                onPress={createInvitation}
                disabled={!canStart}
                style={({ pressed }) => ({
                  marginTop: 22,
                  borderRadius: 15,
                  paddingVertical: 15,
                  alignItems: 'center',
                  backgroundColor: pressed ? colors.primaryPressed : colors.primary,
                  opacity: canStart ? 1 : 0.55,
                  ...shadows.card,
                })}
              >
                {busy ? <ActivityIndicator color={colors.onPrimary} /> : (
                  <Text style={{ color: colors.onPrimary, fontWeight: '800', fontSize: 15 }}>{tr('liveLocation.sendInvitation')}</Text>
                )}
              </Pressable>
            </>
          )}
        </ScrollView>
      )}
    </View>
  );
}
