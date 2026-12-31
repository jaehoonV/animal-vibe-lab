/** GoatCounter's counting address for a site code, or null when the code is missing or malformed. */
export const metricsEndpoint = (code: string | undefined): string | null => code && /^[a-z0-9][a-z0-9-]{0,62}$/.test(code) ? `https://${code}.goatcounter.com/count` : null;

/** Production-only meta policies: Vite's development HMR needs a different script policy. */
const appCsp = (metrics: string | null) => [
  "default-src 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval' https://t1.kakaocdn.net/kakao_js_sdk/2.8.5/kakao.min.js",
  "script-src-attr 'none'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  // Kakao's API, web picker/auth frames and app deep links are required by its SDK.
  `connect-src 'self' https://*.kakao.com${metrics ? ` ${metrics}` : ''}`,
  "frame-src 'self' https://*.kakao.com kakaolink: kakaotalk: intent:",
  "form-action 'self' https://*.kakao.com",
].join('; ');

export const SHARE_CSP = "default-src 'none'; base-uri 'none'; object-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'none'";
export const securityMeta = (share = false, metrics: string | null = null): string => `<meta http-equiv="Content-Security-Policy" content="${share ? SHARE_CSP : appCsp(metrics)}" />`;
