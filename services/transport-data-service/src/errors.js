// Errors are returned as { "detail": { "code": "...", "message": "..." } }.

export class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export class SourceUnavailable extends HttpError {
  constructor(source, message) {
    super(503, "SOURCE_UNAVAILABLE", `${source} unavailable: ${message}`, { source });
    this.source = source;
  }
}

// --- query-string validation helpers ------------------------------------------

export function numberParam(query, name, { min = -Infinity, max = Infinity, fallback } = {}) {
  const raw = query[name];
  if (raw === undefined || raw === "") {
    if (fallback !== undefined) return fallback;
    throw new HttpError(422, "INVALID_PARAMETER", `Query parameter '${name}' is required`);
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new HttpError(422, "INVALID_PARAMETER", `'${name}' must be a number between ${min} and ${max}`);
  }
  return value;
}

export function stringParam(query, name, { minLength = 1, allowed, fallback } = {}) {
  const raw = query[name];
  if (raw === undefined || raw === "") {
    if (fallback !== undefined) return fallback;
    throw new HttpError(422, "INVALID_PARAMETER", `Query parameter '${name}' is required`);
  }
  const value = String(raw);
  if (value.length < minLength) {
    throw new HttpError(422, "INVALID_PARAMETER", `'${name}' must have at least ${minLength} characters`);
  }
  if (allowed && !allowed.includes(value)) {
    throw new HttpError(422, "INVALID_PARAMETER", `'${name}' must be one of ${allowed.join(", ")}`);
  }
  return value;
}

export function lonLatParam(query, name) {
  const raw = stringParam(query, name);
  const [lon, lat] = raw.split(",").map(Number);
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
    throw new HttpError(422, "INVALID_PARAMETER", `expected '${name}=lon,lat', got '${raw}'`);
  }
  return [lon, lat];
}
