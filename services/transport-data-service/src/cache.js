// Simple MongoDB cache with expiration and a stale fallback.
//
// Rule:
//   1. A fresh cached entry exists          -> return it.
//   2. Otherwise call the external API      -> store and return the result.
//   3. The API fails but an old entry exists -> return the old entry, flagged as stale.
//   4. The API fails and nothing is cached   -> throw SourceUnavailable (HTTP 503).
import { db } from "./db.js";
import { SourceUnavailable } from "./errors.js";

const STALE_KEEP_S = 7 * 24 * 3600; // how long stale entries are kept after expiring

// In-memory status of each external source, shown by /health.
export const SOURCE_STATUS = {};

export function markOk(source) {
  SOURCE_STATUS[source] = { ...SOURCE_STATUS[source], ok: true, last_success: new Date().toISOString(), last_error: null };
}

export function markError(source, error) {
  SOURCE_STATUS[source] = {
    ...SOURCE_STATUS[source],
    ok: false,
    last_error: String(error?.message || error).slice(0, 200),
    last_error_at: new Date().toISOString(),
  };
}

/** Returns { data, stale }. */
export async function cached(key, source, ttlSeconds, fetchFn) {
  const collection = db.collection("cached_transport_data");
  const doc = await collection.findOne({ _id: key });
  const now = new Date();
  if (doc && doc.expires_at > now) return { data: doc.data, stale: false };

  let data;
  try {
    data = await fetchFn();
  } catch (error) {
    console.warn(`source ${source} failed:`, error?.cause ?? error);
    markError(source, error);
    if (doc) return { data: doc.data, stale: true };
    throw new SourceUnavailable(source, error?.message || String(error));
  }

  markOk(source);
  const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
  await collection.replaceOne(
    { _id: key },
    {
      source,
      data,
      cached_at: now,
      expires_at: expiresAt,
      delete_after: new Date(expiresAt.getTime() + STALE_KEEP_S * 1000),
    },
    { upsert: true },
  );
  return { data, stale: false };
}
