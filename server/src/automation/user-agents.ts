// Real mobile User-Agent strings (iOS Safari + Android Chrome)
export const MOBILE_USER_AGENTS = [
  // iOS Safari
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4.1 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_3_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.3.1 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 16_7_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (iPad; CPU OS 17_4_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4.1 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6.1 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',

  // Android Chrome
  'Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.6367.82 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.6367.82 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 13; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.6367.82 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.6367.82 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 13; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.6367.82 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 12; moto g82 5G) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.6367.82 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 14; OnePlus 12) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.6367.82 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 13; Redmi Note 12 5G) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.6367.82 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 14; Pixel 7a) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.6312.118 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.6261.119 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 12; SM-A325F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.6167.180 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 11; M2004J19C) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.210 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 14; SM-F946B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.6367.82 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 13; CPH2269) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.6367.82 Mobile Safari/537.36',

  // Samsung Browser
  'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/24.0 Chrome/117.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 13; SM-A536B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36',
]

// Mobile viewport resolutions
export const MOBILE_VIEWPORTS = [
  { width: 375, height: 667 },  // iPhone SE
  { width: 390, height: 844 },  // iPhone 14
  { width: 393, height: 852 },  // iPhone 15
  { width: 414, height: 896 },  // iPhone 11 Pro Max
  { width: 412, height: 915 },  // Android typical
  { width: 360, height: 780 },  // Android typical
  { width: 393, height: 873 },  // Pixel 7
  { width: 384, height: 832 },  // Samsung Galaxy
  { width: 428, height: 926 },  // iPhone 12 Pro Max
  { width: 360, height: 800 },  // Android common
]

interface ReferrerEntry {
  url: string | null
  weight: number
}

const REFERRER_POOL: ReferrerEntry[] = [
  // Direct (no Referer header)
  { url: null,                                  weight: 20 },
  // Google
  { url: 'https://www.google.com/',             weight: 15 },
  { url: 'https://www.google.it/',              weight: 10 },
  // Instagram
  { url: 'https://www.instagram.com/',          weight: 7 },
  { url: 'https://www.instagram.com/reels/',    weight: 7 },
  { url: 'https://www.instagram.com/stories/',  weight: 6 },
  // Telegram
  { url: 'https://t.me/',                       weight: 5 },
  { url: 'https://t.me/s/',                     weight: 5 },
  { url: 'https://web.telegram.org/',           weight: 5 },
  // Facebook
  { url: 'https://www.facebook.com/',           weight: 6 },
  { url: 'https://m.facebook.com/',             weight: 4 },
  // WhatsApp
  { url: 'https://api.whatsapp.com/',           weight: 4 },
  { url: 'https://web.whatsapp.com/',           weight: 3 },
  // TikTok
  { url: 'https://www.tiktok.com/',             weight: 5 },
  // Pinterest
  { url: 'https://www.pinterest.it/',           weight: 3 },
]

const REFERRER_TOTAL = REFERRER_POOL.reduce((sum, e) => sum + e.weight, 0)

export function weightedReferrer(): string | null {
  let r = Math.random() * REFERRER_TOTAL
  for (const entry of REFERRER_POOL) {
    r -= entry.weight
    if (r <= 0) return entry.url
  }
  return REFERRER_POOL[REFERRER_POOL.length - 1].url
}

export function randomItem<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}
