import type { WeatherCondition } from "./engine";

export interface WeatherSettings {
  enabled: boolean;
  latitude: number;
  longitude: number;
  locationLabel: string;
}

interface CachedWeather {
  condition: WeatherCondition;
  fetchedAt: number;
  lat: number;
  lon: number;
}

const WEATHER_CACHE_KEY = "plethora-ambient-weather-cache-v1";
const CACHE_TTL_MS = 30 * 60 * 1000;

export function mapWmoCodeToCondition(code: number): WeatherCondition {
  if (code === 0 || code === 1) return "clear";
  if (code === 2 || code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 95) return "storm";
  return "clear";
}

/**
 * Fetch local weather from Open-Meteo (free, no API key) ONLY when explicitly
 * opted in. Uses a 30-minute localStorage cache and falls back to `"clear"` offline.
 */
export async function fetchAmbientWeather(
  settings: WeatherSettings,
  fetchFn: typeof fetch = fetch
): Promise<{ condition: WeatherCondition; fromCache: boolean; provider: string }> {
  if (!settings.enabled) {
    return { condition: "clear", fromCache: true, provider: "disabled" };
  }

  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CachedWeather;
      if (
        Date.now() - parsed.fetchedAt < CACHE_TTL_MS &&
        Math.abs(parsed.lat - settings.latitude) < 0.05 &&
        Math.abs(parsed.lon - settings.longitude) < 0.05
      ) {
        return { condition: parsed.condition, fromCache: true, provider: "Open-Meteo (cached)" };
      }
    }
  } catch {
    // Ignore corrupt cache
  }

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
      settings.latitude.toFixed(2)
    )}&longitude=${encodeURIComponent(settings.longitude.toFixed(2))}&current=weather_code`;
    const res = await fetchFn(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { current?: { weather_code?: number } };
    const code = data?.current?.weather_code ?? 0;
    const condition = mapWmoCodeToCondition(code);
    try {
      const payload: CachedWeather = {
        condition,
        fetchedAt: Date.now(),
        lat: settings.latitude,
        lon: settings.longitude,
      };
      localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(payload));
    } catch {
      // Storage full
    }
    return { condition, fromCache: false, provider: "Open-Meteo" };
  } catch {
    return { condition: "clear", fromCache: true, provider: "offline-fallback" };
  }
}
