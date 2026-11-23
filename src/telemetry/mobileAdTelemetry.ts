import { Platform } from 'react-native';
import Constants from 'expo-constants';
import type { AdFormatType, AdPlacementType } from '../shared/ads/adTypes.ts';

const POSTHOG_API_KEY =
  process.env.EXPO_PUBLIC_POSTHOG_KEY ||
  (Constants.expoConfig?.extra as any)?.posthogKey ||
  '';

const POSTHOG_HOST =
  process.env.EXPO_PUBLIC_POSTHOG_HOST ||
  (Constants.expoConfig?.extra as any)?.posthogHost ||
  'https://us.i.posthog.com';

const appVersion = Constants.expoConfig?.version || '1.0.0';

export interface MobileAdTelemetryPayload {
  ad_id: string;
  format?: AdFormatType | string;
  placement: AdPlacementType | string;
  sponsor_name?: string | null;
  creative_url?: string;
  redirect_url?: string;
}

const sessionMobileImpressions = new Set<string>();

function dispatchMobilePosthogEvent(_event: string, _properties: Record<string, any>): void {
  // Pure Crash & Error Telemetry Mode: Suppress ad telemetry events
  return;
}

export function trackMobileAdImpression(payload: MobileAdTelemetryPayload): boolean {
  if (!payload || !payload.ad_id) return false;
  const dedupKey = `imp:${payload.placement}:${payload.ad_id}`;
  if (sessionMobileImpressions.has(dedupKey)) return false;

  sessionMobileImpressions.add(dedupKey);

  dispatchMobilePosthogEvent('ad_impression', {
    ad_id: payload.ad_id,
    format: payload.format,
    placement: payload.placement,
    sponsor_name: payload.sponsor_name || undefined,
  });

  return true;
}

export function trackMobileAdClick(payload: MobileAdTelemetryPayload): void {
  if (!payload || !payload.ad_id) return;

  dispatchMobilePosthogEvent('ad_click', {
    ad_id: payload.ad_id,
    format: payload.format,
    placement: payload.placement,
    sponsor_name: payload.sponsor_name || undefined,
  });
}
