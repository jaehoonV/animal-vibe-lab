/** Production-only meta policies: Vite's development HMR needs a different script policy. */
export const APP_CSP = [
  "default-src 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval' https://t1.kakaocdn.net/kakao_js_sdk/2.8.5/kakao.min.js",
  "script-src-attr 'none'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  // Kakao's API, web picker/auth frames and app deep links are required by its SDK.
  "connect-src 'self' https://*.kakao.com",
  "frame-src 'self' https://*.kakao.com kakaolink: kakaotalk: intent:",
  "form-action 'self' https://*.kakao.com",
].join('; ');

export const SHARE_CSP = "default-src 'none'; base-uri 'none'; object-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'none'";
export const securityMeta = (share = false): string => `<meta http-equiv="Content-Security-Policy" content="${share ? SHARE_CSP : APP_CSP}" />`;
