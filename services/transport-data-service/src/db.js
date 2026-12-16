import { MongoClient } from "mongodb";
import { config } from "./config.js";

export const client = new MongoClient(config.mongoUri, { serverSelectionTimeoutMS: 5000 });
export const db = client.db(config.mongoDb);

export async function ensureIndexes() {
  await db.collection("stops").createIndex({ location: "2dsphere" });
  await db.collection("places").createIndex({ location: "2dsphere" });
  await db.collection("places").createIndex({ type: 1 });
  await db.collection("line_patterns").createIndex({ mode: 1 });
  await db.collection("cached_transport_data").createIndex({ delete_after: 1 }, { expireAfterSeconds: 0 });
}

export async function ping() {
  try {
    await db.command({ ping: 1 });
    return true;
  } catch {
    return false;
  }
}
