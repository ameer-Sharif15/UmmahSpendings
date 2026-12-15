import dns from "node:dns";
import mongoose from "mongoose";

const FALLBACK_DNS_SERVERS = ["1.1.1.1", "8.8.8.8"];
const LOOPBACK_DNS_SERVERS = new Set(["127.0.0.1", "::1"]);

function isLoopbackOnlyDns(): boolean {
  try {
    const servers = dns.getServers();
    return (
      servers.length === 0 ||
      servers.every((server) => LOOPBACK_DNS_SERVERS.has(server))
    );
  } catch {
    return false;
  }
}

function isSrvDnsError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { syscall?: string; message?: string };
  return (
    err.syscall === "querySrv" ||
    (typeof err.message === "string" && err.message.includes("querySrv"))
  );
}

function configureFallbackDns(): void {
  try {
    dns.setServers(FALLBACK_DNS_SERVERS);
  } catch {
    // Ignore if the runtime does not permit changing DNS servers
  }
}

declare global {
  // eslint-disable-next-line no-var
  var _mongooseCache:
    | {
        conn: typeof mongoose | null;
        promise: Promise<typeof mongoose> | null;
      }
    | undefined;
}

const cached = global._mongooseCache ?? { conn: null, promise: null };
global._mongooseCache = cached;

export async function connectToDatabase(): Promise<typeof mongoose> {
  const mongoUri = process.env.MONGODB_URI;

  if (!mongoUri) {
    throw new Error(
      "MONGODB_URI environment variable is not set. Add it to .env.local or your Vercel project settings."
    );
  }

  if (cached.conn && cached.conn.connection.readyState === 1) {
    return cached.conn;
  }

  if (cached.conn && cached.conn.connection.readyState !== 1) {
    cached.conn = null;
    cached.promise = null;
  }

  if (!cached.promise) {
    const usesSrv = mongoUri.startsWith("mongodb+srv://");
    let usedFallbackDns = false;

    if (usesSrv && isLoopbackOnlyDns()) {
      configureFallbackDns();
      usedFallbackDns = true;
    }

    const connectOptions = {
      bufferCommands: false,
      maxPoolSize: 5,
      serverSelectionTimeoutMS: 12000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 15000,
    };

    cached.promise = mongoose
      .connect(mongoUri, connectOptions)
      .catch(async (error) => {
        if (usesSrv && !usedFallbackDns && isSrvDnsError(error)) {
          configureFallbackDns();
          return mongoose.connect(mongoUri, connectOptions);
        }
        throw error;
      });
  }

  try {
    cached.conn = await cached.promise;
  } catch (error) {
    cached.promise = null;
    throw error;
  }

  return cached.conn;
}
