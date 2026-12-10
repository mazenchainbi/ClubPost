import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { getSharedSupabaseClient } from './supabase';

export const LIVE_LOCATION_TASK = 'clubpost-live-location-updates';
const BACKGROUND_TARGETS_KEY = 'clubpost.liveLocation.backgroundTargets.v1';
const LOCATION_EVENT = 'location';

type BackgroundTarget = {
  sessionId: string;
  userId: string;
};

type LocationBroadcast = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  timestamp: number;
};

type HttpSendResult =
  | { success: true }
  | { success: false; status: number; error: string };

type HttpSendChannel = RealtimeChannel & {
  httpSend: (event: string, payload: Record<string, unknown>) => Promise<HttpSendResult>;
};

export type LiveLocationSession = {
  id: string;
  conversation_id: number;
  requester_id: string;
  recipient_id: string;
  duration_minutes: 15 | 30 | 60;
  status: 'pending' | 'active' | 'declined' | 'ended' | 'expired';
  requester_consented_at: string;
  recipient_consented_at: string | null;
  created_at: string;
  expires_at: string;
  ended_at: string | null;
  ended_by: string | null;
};

export type LiveLocationPoint = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  timestamp: number;
};

export function liveLocationTopic(sessionId: string, userId: string): string {
  return `clubpost-live-location:${sessionId}:${userId}`;
}

export function parseLiveLocationPayload(value: unknown): LiveLocationPoint | null {
  if (!value || typeof value !== 'object') return null;

  const payload = value as Partial<LocationBroadcast>;
  const { latitude, longitude, accuracy, timestamp } = payload;

  if (
    typeof latitude !== 'number' ||
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    typeof longitude !== 'number' ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180 ||
    typeof timestamp !== 'number' ||
    !Number.isFinite(timestamp)
  ) {
    return null;
  }

  // Reject very old, future-dated, or replayed coordinates.
  const age = Date.now() - timestamp;
  if (age > 60_000 || age < -10_000) return null;

  return {
    latitude,
    longitude,
    accuracy: typeof accuracy === 'number' && Number.isFinite(accuracy) ? accuracy : null,
    timestamp,
  };
}

export function distanceInMeters(a: Pick<LiveLocationPoint, 'latitude' | 'longitude'>, b: Pick<LiveLocationPoint, 'latitude' | 'longitude'>): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const earthRadius = 6_371_000;
  const latitudeDelta = toRadians(b.latitude - a.latitude);
  const longitudeDelta = toRadians(b.longitude - a.longitude);
  const latitudeA = toRadians(a.latitude);
  const latitudeB = toRadians(b.latitude);

  const h =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(latitudeA) * Math.cos(latitudeB) * Math.sin(longitudeDelta / 2) ** 2;

  const normalizedH = Math.min(1, Math.max(0, h));
  return 2 * earthRadius * Math.atan2(Math.sqrt(normalizedH), Math.sqrt(1 - normalizedH));
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters)) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(meters >= 10_000 ? 0 : 1)} km`;
}

export async function sendLiveLocationEvent(
  supabase: SupabaseClient,
  sessionId: string,
  userId: string,
  event: 'location' | 'session_ended',
  payload: Record<string, unknown>,
): Promise<void> {
  const channel = supabase.channel(liveLocationTopic(sessionId, userId), {
    config: { private: true },
  }) as HttpSendChannel;

  try {
    // httpSend uses Realtime's REST transport, so background TaskManager callbacks
    // do not depend on a WebSocket remaining alive while the app is backgrounded.
    const result = await channel.httpSend(event, payload);
    if (!result.success) {
      throw new Error(`Live location broadcast failed (${result.status}): ${result.error}`);
    }
  } finally {
    await supabase.removeChannel(channel);
  }
}

export function sendLiveLocation(
  supabase: SupabaseClient,
  sessionId: string,
  userId: string,
  location: LocationBroadcast,
): Promise<void> {
  return sendLiveLocationEvent(supabase, sessionId, userId, LOCATION_EVENT, location);
}

async function readBackgroundTargets(): Promise<BackgroundTarget[]> {
  if (Platform.OS === 'web') return [];
  const raw = await SecureStore.getItemAsync(BACKGROUND_TARGETS_KEY);
  if (!raw) return [];

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is BackgroundTarget =>
        !!item &&
        typeof item === 'object' &&
        typeof (item as BackgroundTarget).sessionId === 'string' &&
        typeof (item as BackgroundTarget).userId === 'string',
    );
  } catch {
    return [];
  }
}

async function writeBackgroundTargets(targets: BackgroundTarget[]): Promise<void> {
  if (Platform.OS === 'web') {
    if (targets.length > 0) {
      throw new Error('Background location sharing is available only in the ClubPost mobile app.');
    }
    return;
  }
  if (targets.length === 0) {
    await SecureStore.deleteItemAsync(BACKGROUND_TARGETS_KEY);
    return;
  }
  await SecureStore.setItemAsync(BACKGROUND_TARGETS_KEY, JSON.stringify(targets), {
    // iOS must allow this non-secret task metadata to be read while the phone is locked.
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
  });
}

async function stopTaskIfNoTargets(): Promise<void> {
  if (Platform.OS === 'web') return;
  const targets = await readBackgroundTargets();
  if (targets.length > 0) return;

  try {
    if (await Location.hasStartedLocationUpdatesAsync(LIVE_LOCATION_TASK)) {
      await Location.stopLocationUpdatesAsync(LIVE_LOCATION_TASK);
    }
  } catch (error) {
    console.warn('[live-location] Could not stop background location task:', error);
  }
}

export async function isBackgroundLocationEnabled(sessionId: string): Promise<boolean> {
  const targets = await readBackgroundTargets();
  return targets.some((target) => target.sessionId === sessionId);
}

export async function startBackgroundLocationSharing(sessionId: string, userId: string): Promise<void> {
  if (Platform.OS === 'web') {
    throw new Error('Background location sharing is available only in the ClubPost mobile app.');
  }
  const targets = await readBackgroundTargets();
  const nextTargets = [
    ...targets.filter((target) => target.sessionId !== sessionId),
    { sessionId, userId },
  ];

  await writeBackgroundTargets(nextTargets);

  try {
    const isStarted = await Location.hasStartedLocationUpdatesAsync(LIVE_LOCATION_TASK);
    if (isStarted) return;

    await Location.startLocationUpdatesAsync(LIVE_LOCATION_TASK, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 10_000,
      distanceInterval: 15,
      deferredUpdatesInterval: 15_000,
      deferredUpdatesDistance: 15,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'ClubPost is sharing your location',
        notificationBody: 'Your live location is visible only to the other participant in this session.',
      },
    });
  } catch (error) {
    await writeBackgroundTargets(targets);
    throw error;
  }
}

export async function stopBackgroundLocationSharing(sessionId?: string): Promise<void> {
  const targets = await readBackgroundTargets();
  const nextTargets = sessionId
    ? targets.filter((target) => target.sessionId !== sessionId)
    : [];

  await writeBackgroundTargets(nextTargets);
  await stopTaskIfNoTargets();
}

// Task definitions must live at module scope. The root Expo Router layout imports
// this module so Expo can register the task before the app starts tracking.
if (Platform.OS !== 'web' && !TaskManager.isTaskDefined(LIVE_LOCATION_TASK)) {
  TaskManager.defineTask(LIVE_LOCATION_TASK, async ({ data, error }) => {
    if (error) {
      console.warn('[live-location] Background task error:', error.message);
      return;
    }

    const payload = data as { locations?: Location.LocationObject[] } | undefined;
    const latest = payload?.locations?.[payload.locations.length - 1];
    if (!latest) return;

    const targets = await readBackgroundTargets();
    if (targets.length === 0) {
      await stopTaskIfNoTargets();
      return;
    }

    let supabase: ReturnType<typeof getSharedSupabaseClient>;
    try {
      supabase = getSharedSupabaseClient();
    } catch (clientError) {
      // A headless task can start before the Clerk provider has hydrated its token callback.
      // Leave the registered task intact; the next OS update can retry after app bootstrap.
      console.warn('[live-location] Background client is not ready yet:', clientError);
      return;
    }

    const stillActive: BackgroundTarget[] = [];

    for (const target of targets) {
      try {
        const { data: session, error: sessionError } = await supabase
          .from('live_location_sessions')
          .select('requester_id, recipient_id, status, expires_at')
          .eq('id', target.sessionId)
          .maybeSingle();

        if (sessionError) {
          // A temporary network/API error must not silently cancel a user's share.
          stillActive.push(target);
          continue;
        }

        const belongsToUser =
          session?.requester_id === target.userId || session?.recipient_id === target.userId;
        const isActive =
          !!session &&
          belongsToUser &&
          session.status === 'active' &&
          new Date(session.expires_at).getTime() > Date.now();

        if (!isActive) continue;

        await sendLiveLocation(supabase, target.sessionId, target.userId, {
          latitude: latest.coords.latitude,
          longitude: latest.coords.longitude,
          accuracy: Number.isFinite(latest.coords.accuracy) ? latest.coords.accuracy : null,
          timestamp: latest.timestamp,
        });

        stillActive.push(target);
      } catch (taskError) {
        // A transient network error should not discard a still-consented session.
        console.warn('[live-location] Background update failed:', taskError);
        stillActive.push(target);
      }
    }

    if (stillActive.length !== targets.length) {
      await writeBackgroundTargets(stillActive);
      await stopTaskIfNoTargets();
    }
  });
}
