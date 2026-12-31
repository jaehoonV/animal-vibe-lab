import { describe, expect, it } from 'vitest';
import { kakaoFeed } from '../lib/kakao';
import { mayCount, METRICS_ENABLED, metricUrl } from '../lib/metrics';
import { metricsEndpoint, securityMeta } from '../lib/security';
import { SITE_URL } from '../lib/share';

const origin = new URL(SITE_URL).origin;
const person = { webdriver: false, doNotTrack: null };

describe('anonymous metrics', () => {
  it('stays off without a valid site code and keeps the policy closed', () => {
    expect(METRICS_ENABLED).toBe(false);
    for (const code of [undefined, '', 'a.b', 'x/y', "a' *", 'A b']) expect(metricsEndpoint(code)).toBeNull();
    expect(securityMeta()).not.toContain('goatcounter');
  });
  it('opens the policy only for the configured counting address', () => {
    const endpoint = metricsEndpoint('my-site');
    expect(endpoint).toBe('https://my-site.goatcounter.com/count');
    expect(securityMeta(false, endpoint)).toContain("connect-src 'self' https://*.kakao.com https://my-site.goatcounter.com/count;");
    expect(securityMeta(false, endpoint).match(/goatcounter/g)).toHaveLength(1);
    expect(securityMeta(true, endpoint)).not.toContain('goatcounter');
  });
  it('sends only a fixed name', () => {
    const visit = new URL(metricUrl('https://x.goatcounter.com/count', null)).searchParams;
    expect([...visit.keys()]).toEqual(['p', 'rnd']); expect(visit.get('p')).toBe('/');
    const event = new URL(metricUrl('https://x.goatcounter.com/count', 'share-click')).searchParams;
    expect([...event.keys()]).toEqual(['p', 'e', 'rnd']); expect(event.get('p')).toBe('share-click');
  });
  it('counts only the deployed site and respects privacy signals and automation', () => {
    expect(mayCount(origin, person)).toBe(true);
    expect(mayCount('http://127.0.0.1:4173', person)).toBe(false);
    expect(mayCount(origin, { ...person, webdriver: true })).toBe(false);
    expect(mayCount(origin, { ...person, doNotTrack: '1' })).toBe(false);
    expect(mayCount(origin, { ...person, globalPrivacyControl: true })).toBe(false);
  });
  it('marks the KakaoTalk start button as a shared visit', () => {
    const feed = kakaoFeed({ title: 't', description: 'd', url: SITE_URL, cardPath: 'c.jpg' });
    expect(feed.buttons[0].link.mobileWebUrl).toBe(`${SITE_URL}?from=share#test`);
  });
});
