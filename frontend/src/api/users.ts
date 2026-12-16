// GraphQL calls to the User Service (proxied under /graphql by Vite or nginx).
import { frError } from "../fr";
import type { Preferences, SavedJourney, SearchEntry, User } from "../types";

export class SessionExpired extends Error {}

async function gql<T>(query: string, variables?: Record<string, unknown>, token?: string | null): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/graphql", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ query, variables }),
    });
  } catch {
    throw new Error("Impossible de joindre le service. Vérifiez que l'application est lancée.");
  }
  if (response.status === 401) throw new SessionExpired("Votre session a expiré. Connectez-vous à nouveau.");
  const body = await response.json().catch(() => {
    throw new Error("Le service des comptes ne répond pas. Réessayez dans un instant."); // e.g. nginx answers 502
  });
  if (body.errors?.length) throw new Error(frError(body.errors[0].message));
  return body.data as T;
}

const USER_FIELDS = `id email displayName createdAt
  preferences { priority allowedModes maxWalkMeters hasOwnBike }`;

const SAVED_FIELDS = `id title originLabel destinationLabel modes durationMin costEur co2Grams transfers journeyRef details createdAt`;

type AuthPayload = { token: string; user: User };

export async function register(email: string, password: string, displayName?: string): Promise<AuthPayload> {
  const data = await gql<{ register: AuthPayload }>(
    `mutation Register($email: String!, $password: String!, $displayName: String) {
       register(email: $email, password: $password, displayName: $displayName) { token user { ${USER_FIELDS} } }
     }`,
    { email, password, displayName },
  );
  return data.register;
}

export async function login(email: string, password: string): Promise<AuthPayload> {
  const data = await gql<{ login: AuthPayload }>(
    `mutation Login($email: String!, $password: String!) {
       login(email: $email, password: $password) { token user { ${USER_FIELDS} } }
     }`,
    { email, password },
  );
  return data.login;
}

export async function me(token: string): Promise<User | null> {
  const data = await gql<{ me: User | null }>(`query Me { me { ${USER_FIELDS} } }`, {}, token);
  return data.me;
}

export async function updatePreferences(token: string, input: Partial<Preferences>): Promise<Preferences> {
  const data = await gql<{ updatePreferences: Preferences }>(
    `mutation UpdatePreferences($input: PreferencesInput!) {
       updatePreferences(input: $input) { priority allowedModes maxWalkMeters hasOwnBike }
     }`,
    { input },
    token,
  );
  return data.updatePreferences;
}

export async function savedJourneys(token: string): Promise<SavedJourney[]> {
  const data = await gql<{ savedJourneys: SavedJourney[] }>(`query Saved { savedJourneys { ${SAVED_FIELDS} } }`, {}, token);
  return data.savedJourneys;
}

export async function saveJourney(token: string, input: Omit<SavedJourney, "id" | "createdAt">): Promise<SavedJourney> {
  const data = await gql<{ saveJourney: SavedJourney }>(
    `mutation Save($input: SaveJourneyInput!) { saveJourney(input: $input) { ${SAVED_FIELDS} } }`,
    { input },
    token,
  );
  return data.saveJourney;
}

export async function deleteSavedJourney(token: string, id: string): Promise<boolean> {
  const data = await gql<{ deleteSavedJourney: boolean }>(
    `mutation Delete($id: ID!) { deleteSavedJourney(id: $id) }`,
    { id },
    token,
  );
  return data.deleteSavedJourney;
}

const HISTORY_FIELDS = `id origin { label lat lon } destination { label lat lon } priority resultCount bestTitle bestDurationMin details searchedAt`;

export async function searchHistory(token: string, limit?: number): Promise<SearchEntry[]> {
  const data = await gql<{ searchHistory: SearchEntry[] }>(
    `query History($limit: Int) { searchHistory(limit: $limit) { ${HISTORY_FIELDS} } }`,
    { limit },
    token,
  );
  return data.searchHistory;
}

export async function recordSearch(token: string, input: Omit<SearchEntry, "id" | "searchedAt">): Promise<SearchEntry> {
  const data = await gql<{ recordSearch: SearchEntry }>(
    `mutation Record($input: RecordSearchInput!) { recordSearch(input: $input) { ${HISTORY_FIELDS} } }`,
    { input },
    token,
  );
  return data.recordSearch;
}

export async function deleteSearch(token: string, id: string): Promise<boolean> {
  const data = await gql<{ deleteSearch: boolean }>(`mutation DeleteSearch($id: ID!) { deleteSearch(id: $id) }`, { id }, token);
  return data.deleteSearch;
}

export async function clearSearchHistory(token: string): Promise<number> {
  const data = await gql<{ clearSearchHistory: number }>(`mutation Clear { clearSearchHistory }`, {}, token);
  return data.clearSearchHistory;
}
