import { z } from "zod";

import { CACHE_WEATHER_TTL_MS } from "../../shared/constants.ts";
import { DISTRICT_COORDS } from "../db.ts";
import { LruTtlCache } from "../lib/cache.ts";

export interface WeatherForecastAdvisory {
  available: boolean;
  district: string;
  date: string;
  summary: string;
  condition_label: string;
  precipitation_probability_pct: number | null;
  precipitation_mm: number | null;
  temp_min_c: number | null;
  temp_max_c: number | null;
  wind_max_kmh: number | null;
  warnings: string[];
  advisory_note: string;
  source: string;
}

const weatherCache = new LruTtlCache<WeatherForecastAdvisory>(50, CACHE_WEATHER_TTL_MS);

function describeWmoCode(code: number): string {
  if (code === 0) return "Clear sky";
  if (code <= 3) return "Partly cloudy";
  if (code <= 48) return "Fog / morning mist";
  if (code <= 67) return "Rain showers";
  if (code <= 82) return "Moderate to heavy rain";
  return "Thunderstorm risk";
}

function buildFarmingWarnings(params: {
  rainPct: number;
  precipMm: number;
  windKmh: number;
  tempMax: number;
}): string[] {
  const warnings: string[] = [];
  if (params.rainPct >= 60 || params.precipMm >= 5) {
    warnings.push(
      "High rain likelihood — spraying, fertilizer broadcasting, and combine harvesting may be delayed; confirm field drainage."
    );
  } else if (params.rainPct >= 35) {
    warnings.push(
      "Moderate chance of showers — consider scheduling dry operations (harvesting/spraying) earlier in the morning."
    );
  }
  if (params.windKmh >= 22) {
    warnings.push(
      "Elevated wind speeds expected — drone spraying drift risk is higher; verify safe wind windows with operator."
    );
  }
  if (params.tempMax >= 38) {
    warnings.push(
      "High midday heat — plan operator breaks and hydraulic checks for morning/late afternoon shifts."
    );
  }
  return warnings;
}

function buildUnavailableResult(
  district: string,
  date: string,
  reason: string
): WeatherForecastAdvisory {
  return {
    available: false,
    district,
    date,
    summary: reason,
    condition_label: "Forecast unavailable",
    precipitation_probability_pct: null,
    precipitation_mm: null,
    temp_min_c: null,
    temp_max_c: null,
    wind_max_kmh: null,
    warnings: [],
    advisory_note:
      "Weather context is informational only and never blocks bookings. Please confirm local sky conditions before field mobilization.",
    source: "unavailable",
  };
}

const openMeteoDailySchema = z.object({
  time: z.array(z.string()).min(1),
  weather_code: z.array(z.number().finite()).optional(),
  temperature_2m_max: z.array(z.number().finite()).optional(),
  temperature_2m_min: z.array(z.number().finite()).optional(),
  precipitation_sum: z.array(z.number().finite()).optional(),
  precipitation_probability_max: z.array(z.number().finite()).optional(),
  wind_speed_10m_max: z.array(z.number().finite()).optional(),
});

const openMeteoResponseSchema = z.object({
  daily: openMeteoDailySchema.optional(),
});

type OpenMeteoDaily = z.infer<typeof openMeteoDailySchema>;

function parseOpenMeteoDaily(
  district: string,
  date: string,
  daily: OpenMeteoDaily
): WeatherForecastAdvisory {
  const code = Number(daily.weather_code?.[0] ?? 1);
  const tempMax = Math.round(Number(daily.temperature_2m_max?.[0] ?? 32));
  const tempMin = Math.round(Number(daily.temperature_2m_min?.[0] ?? 24));
  const precipMm = Math.round(Number(daily.precipitation_sum?.[0] ?? 0) * 10) / 10;
  const rainPct = Math.round(Number(daily.precipitation_probability_max?.[0] ?? 0));
  const windKmh = Math.round(Number(daily.wind_speed_10m_max?.[0] ?? 10));
  const conditionLabel = describeWmoCode(code);

  return {
    available: true,
    district,
    date,
    condition_label: conditionLabel,
    precipitation_probability_pct: rainPct,
    precipitation_mm: precipMm,
    temp_min_c: tempMin,
    temp_max_c: tempMax,
    wind_max_kmh: windKmh,
    warnings: buildFarmingWarnings({ rainPct, precipMm, windKmh, tempMax }),
    summary: `${conditionLabel} expected in ${district} on ${date} (${tempMin}°C–${tempMax}°C, ${rainPct}% rain chance, wind up to ${windKmh} km/h).`,
    advisory_note:
      "Forecast guidance only — confirm local micro-climate before mobilizing machinery. Bookings remain under your control.",
    source: "open-meteo",
  };
}

/**
 * Fetches server-side daily forecast for an allowlisted Tamil Nadu district without ever blocking bookings on failure.
 */
export async function getWeatherContext(
  district: string,
  date: string
): Promise<WeatherForecastAdvisory> {
  const normalizedDistrict =
    Object.keys(DISTRICT_COORDS).find((d) => d.toLowerCase() === district.trim().toLowerCase()) ||
    "Thanjavur";
  const cacheKey = `${normalizedDistrict}:${date}`;
  const cached = weatherCache.get(cacheKey);
  if (cached) return cached;

  if (process.env.DISABLE_EXTERNAL_WEATHER === "true") {
    return buildUnavailableResult(
      normalizedDistrict,
      date,
      "Live external weather lookup disabled in current environment."
    );
  }

  const coords = DISTRICT_COORDS[normalizedDistrict];
  const targetUrl = new URL("https://api.open-meteo.com/v1/forecast");
  targetUrl.searchParams.set("latitude", String(coords.lat));
  targetUrl.searchParams.set("longitude", String(coords.lng));
  targetUrl.searchParams.set(
    "daily",
    "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max"
  );
  targetUrl.searchParams.set("timezone", "Asia/Kolkata");
  targetUrl.searchParams.set("start_date", date);
  targetUrl.searchParams.set("end_date", date);

  try {
    const response = await fetch(targetUrl, {
      signal: AbortSignal.timeout(4000),
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      return buildUnavailableResult(
        normalizedDistrict,
        date,
        "Live forecast provider is currently outside range or unreachable."
      );
    }

    const rawJson: unknown = await response.json();
    const parsed = openMeteoResponseSchema.safeParse(rawJson);
    if (!parsed.success || !parsed.data.daily) {
      return buildUnavailableResult(
        normalizedDistrict,
        date,
        "Forecast date is outside the 16-day forecast window; check closer to booking date."
      );
    }

    const advisory = parseOpenMeteoDaily(normalizedDistrict, date, parsed.data.daily);
    weatherCache.set(cacheKey, advisory);
    return advisory;
  } catch {
    return buildUnavailableResult(
      normalizedDistrict,
      date,
      "Live forecast unavailable (network or timeout) — booking remains unaffected."
    );
  }
}
