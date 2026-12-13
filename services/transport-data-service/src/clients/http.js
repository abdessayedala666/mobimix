// HTTP helpers for all external API calls (Node's built-in fetch).
import { config } from "../config.js";

const USER_AGENT = "MobiMix-student-project/1.0";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function withParams(url, params = {}) {
  const u = new URL(url);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) u.searchParams.set(key, String(value));
  }
  return u;
}

/** GET that retries once on network errors, rate limiting (429) and 5xx answers. */
export async function fetchWithRetry(url, { params, headers = {}, retries = 1, timeoutMs = config.httpTimeoutMs } = {}) {
  const target = withParams(url, params);
  let response;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      response = await fetch(target, {
        headers: { "User-Agent": USER_AGENT, ...headers },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.status !== 429 && response.status < 500) return response;
    } catch (error) {
      if (attempt === retries) throw error;
    }
    if (attempt < retries) await sleep(500 * (attempt + 1));
  }
  return response;
}

/** GET + JSON, throwing on any non-2xx answer. */
export async function getJson(url, options) {
  const response = await fetchWithRetry(url, options);
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).host}`);
  return response.json();
}
