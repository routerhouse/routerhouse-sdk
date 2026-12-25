// CLI settings file. Holds the default chain, the API base URL and, only when you ask for it (`rh keys set`), your
// Railhaus key. The key is never printed: not by `keys`, not by `doctor`, not in errors.
import { readFileSync, writeFileSync, mkdirSync, chmodSync, existsSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';

export interface Settings { apiKey?: string; baseUrl?: string; chain?: string }

export function configPath(env: Record<string, string | undefined> = process.env): string {
  if (env.ROUTERHOUSE_CONFIG) return env.ROUTERHOUSE_CONFIG;
  if (process.platform === 'win32' && env.APPDATA) return join(env.APPDATA, 'routerhouse', 'config.json');
  return join(env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'routerhouse', 'config.json');
}

export function readSettings(path: string): Settings {
  if (!existsSync(path)) return {};
  try {
    const v = JSON.parse(readFileSync(path, 'utf8'));
    return v && typeof v === 'object' ? (v as Settings) : {};
  } catch {
    throw new Error(`settings file ${path} is not valid JSON (fix or remove it)`);
  }
}

export function writeSettings(path: string, s: Settings): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(s, null, 2) + '\n', { mode: 0o600 });
  try { chmodSync(path, 0o600); } catch { /* Windows: file ACLs apply */ }
}

export function removeSettingsFile(path: string): boolean {
  if (!existsSync(path)) return false;
  unlinkSync(path);
  return true;
}

export type KeySource = 'flag' | 'ROUTERHOUSE_API_KEY' | 'RAILHAUS_KEY' | 'GULLY_RPC_KEY' | 'settings' | null;

/** Order: --api-key, ROUTERHOUSE_API_KEY, RAILHAUS_KEY, the settings file. GULLY_RPC_KEY (the name from before Railhaus) is still read after RAILHAUS_KEY, so older setups keep working. */
export const envKey = (env: Record<string, string | undefined>): { key: string; source: 'ROUTERHOUSE_API_KEY' | 'RAILHAUS_KEY' | 'GULLY_RPC_KEY' } | null => {
  for (const source of ['ROUTERHOUSE_API_KEY', 'RAILHAUS_KEY', 'GULLY_RPC_KEY'] as const) { const key = env[source]; if (key) return { key, source }; }
  return null;
};
export function resolveKey(flag: string | undefined, env: Record<string, string | undefined>, s: Settings): { key?: string; source: KeySource } {
  if (flag) return { key: flag, source: 'flag' };
  const fromEnv = envKey(env);
  if (fromEnv) return fromEnv;
  if (s.apiKey) return { key: s.apiKey, source: 'settings' };
  return { source: null };
}

/** Removes any copy of the key from a message before it is shown. */
export function scrub(msg: string, key?: string): string {
  return key && key.length >= 6 ? msg.split(key).join('[key]') : msg;
}
