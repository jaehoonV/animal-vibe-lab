import { arrivedByHandoff } from './handoff';
import { metricsEndpoint } from './security';
import { FROM_MATCH, FROM_SHARE, SITE_URL } from './share';

/**
 * Anonymous totals through GoatCounter. Off unless VITE_GOATCOUNTER_CODE is set at build time.
 * Requests go out directly instead of through GoatCounter's script, so no outside code runs next to people's photos.
 * Only these fixed names are ever sent: never the photo, the measurements, the animal or the page address.
 */
export type MetricEvent = 'visit-from-share' | 'visit-from-match' | 'analysis-complete' | 'share-click' | 'match-view' | 'match-share';
const ENDPOINT = metricsEndpoint(import.meta.env.VITE_GOATCOUNTER_CODE);
export const METRICS_ENABLED = ENDPOINT !== null;

export function metricUrl(endpoint: string, event: MetricEvent | null): string {
  const query = new URLSearchParams(event ? { p: event, e: 'true' } : { p: '/' });
  query.set('rnd', Math.random().toString(36).slice(2, 8));
  return `${endpoint}?${query}`;
}

/** Counts only the deployed site, and respects automated browsers and people who ask not to be tracked. */
export const mayCount = (origin: string, nav: Pick<Navigator, 'webdriver' | 'doNotTrack'> & { globalPrivacyControl?: boolean }): boolean =>
  origin === new URL(SITE_URL).origin && !nav.webdriver && nav.doNotTrack !== '1' && nav.globalPrivacyControl !== true;

function send(event: MetricEvent | null): void {
  if (!ENDPOINT || !mayCount(window.location.origin, navigator)) return;
  // Counting must never affect the page: a blocked or failed request is ignored.
  void fetch(metricUrl(ENDPOINT, event), { mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', keepalive: true }).catch(() => undefined);
}

export const countEvent = (event: MetricEvent): void => send(event);

/** Call once per page load. The share marker leaves the address bar so that a copied address is not counted as a share. */
export function countVisit(): void {
  const url = new URL(window.location.href);
  const from = url.searchParams.get('from');
  const source: MetricEvent | null = from === FROM_SHARE ? 'visit-from-share' : from === FROM_MATCH ? 'visit-from-match' : null;
  if (source) {
    url.searchParams.delete('from');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  }
  // Saving from KakaoTalk reopens the site in the phone's browser: the same person, not a new visit.
  if (arrivedByHandoff) return;
  send(null);
  if (source) send(source);
}
