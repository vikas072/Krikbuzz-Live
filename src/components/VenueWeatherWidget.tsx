import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Droplets,
  Sun,
  Thermometer,
  Wind,
} from 'lucide-react';

interface VenueWeatherWidgetProps {
  venue: string;
  inningsNumber: number;
  runRate?: number;
}

interface VenueProfile {
  lat: number;
  lon: number;
  soilType: string;
  parScore: number;
  pitchSummary: string;
  paceVsSpin: string;
  fallbackTemp: number;
  fallbackHumidity: number;
  fallbackWind: number;
}

interface WeatherReading {
  tempC: number;
  humidity: number;
  windKmh: number;
  weatherCode: number;
  isLive: boolean;
  fetchedAt: number;
}

const CACHE_TTL_MS = 10 * 60 * 1000;

const VENUE_PROFILES: Array<{ match: string; profile: VenueProfile }> = [
  {
    match: 'wankhede',
    profile: {
      lat: 18.9389,
      lon: 72.8258,
      soilType: 'Red soil',
      parScore: 186,
      pitchSummary: 'True bounce with brisk outfield; rewards positive strokeplay.',
      paceVsSpin: 'Seamers get early swing; spinners grip slightly late.',
      fallbackTemp: 28,
      fallbackHumidity: 68,
      fallbackWind: 14,
    },
  },
  {
    match: 'chinnaswamy',
    profile: {
      lat: 12.9788,
      lon: 77.5996,
      soilType: 'Hard deck',
      parScore: 196,
      pitchSummary: 'Short boundaries and even pace; high-scoring batting track.',
      paceVsSpin: 'Cutters and slower bouncers hold best at the death.',
      fallbackTemp: 24,
      fallbackHumidity: 58,
      fallbackWind: 11,
    },
  },
  {
    match: 'melbourne',
    profile: {
      lat: -37.82,
      lon: 144.9834,
      soilType: 'Drop-in loam',
      parScore: 168,
      pitchSummary: 'Spacious square boundaries with extra seam carry and bounce.',
      paceVsSpin: 'Pace dominates powerplay; back-of-a-length excels.',
      fallbackTemp: 19,
      fallbackHumidity: 54,
      fallbackWind: 18,
    },
  },
  {
    match: 'sydney',
    profile: {
      lat: -33.8915,
      lon: 151.2248,
      soilType: 'Clay loam',
      parScore: 174,
      pitchSummary: 'Balanced surface offering early carry before slowing down.',
      paceVsSpin: 'Spinners gain turn through the middle overs.',
      fallbackTemp: 21,
      fallbackHumidity: 60,
      fallbackWind: 16,
    },
  },
  {
    match: 'ahmedabad',
    profile: {
      lat: 23.0917,
      lon: 72.5975,
      soilType: 'Mixed soil',
      parScore: 182,
      pitchSummary: 'Good batting value once set; ball skids cleanly under lights.',
      paceVsSpin: 'Hard lengths trouble batters; dew aids chasing side.',
      fallbackTemp: 29,
      fallbackHumidity: 49,
      fallbackWind: 10,
    },
  },
];

const DEFAULT_PROFILE = VENUE_PROFILES[0].profile;

function resolveVenueProfile(venue: string): VenueProfile {
  const lower = venue.toLowerCase();
  return VENUE_PROFILES.find((item) => lower.includes(item.match))?.profile ?? DEFAULT_PROFILE;
}

function getWeatherCondition(code: number): { label: string; Icon: typeof Sun } {
  if (code === 0) return { label: 'Clear Sky', Icon: Sun };
  if (code <= 2) return { label: 'Partly Cloudy', Icon: CloudSun };
  if (code === 3) return { label: 'Overcast', Icon: Cloud };
  if (code === 45 || code === 48) return { label: 'Hazy / Fog', Icon: CloudFog };
  if (code >= 51 && code <= 57) return { label: 'Drizzle', Icon: CloudDrizzle };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return { label: 'Showers', Icon: CloudRain };
  }
  if (code >= 95) return { label: 'Thunderstorm', Icon: CloudLightning };
  return { label: 'Clear', Icon: CloudSun };
}

function buildCacheKey(venue: string): string {
  return `krikbuzz_weather_${venue.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
}

export function VenueWeatherWidget({ venue, inningsNumber, runRate }: VenueWeatherWidgetProps) {
  const profile = useMemo(() => resolveVenueProfile(venue), [venue]);
  const [pitchOpen, setPitchOpen] = useState(false);

  const [weather, setWeather] = useState<WeatherReading>(() => {
    try {
      const cachedRaw = window.sessionStorage.getItem(buildCacheKey(venue));
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as WeatherReading;
        if (Date.now() - parsed.fetchedAt < CACHE_TTL_MS) {
          return parsed;
        }
      }
    } catch {
      // Ignore storage access errors
    }
    return {
      tempC: profile.fallbackTemp,
      humidity: profile.fallbackHumidity,
      windKmh: profile.fallbackWind,
      weatherCode: 1,
      isLive: false,
      fetchedAt: 0,
    };
  });

  useEffect(() => {
    const cacheKey = buildCacheKey(venue);
    const controller = new AbortController();

    const loadWeather = async () => {
      try {
        const cachedRaw = window.sessionStorage.getItem(cacheKey);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw) as WeatherReading;
          if (Date.now() - parsed.fetchedAt < CACHE_TTL_MS) {
            setWeather(parsed);
            return;
          }
        }
      } catch {
        // Ignore storage read issues
      }

      const timeoutId = window.setTimeout(() => controller.abort(), 5000);
      try {
        const url =
          `https://api.open-meteo.com/v1/forecast` +
          `?latitude=${profile.lat}&longitude=${profile.lon}` +
          `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code` +
          `&wind_speed_unit=kmh`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) return;
        const data = (await res.json()) as {
          current?: {
            temperature_2m?: number;
            relative_humidity_2m?: number;
            wind_speed_10m?: number;
            weather_code?: number;
          };
        };
        const current = data.current;
        if (!current || typeof current.temperature_2m !== 'number') return;

        const next: WeatherReading = {
          tempC: Math.round(current.temperature_2m),
          humidity: Math.round(current.relative_humidity_2m ?? profile.fallbackHumidity),
          windKmh: Math.round(current.wind_speed_10m ?? profile.fallbackWind),
          weatherCode: current.weather_code ?? 0,
          isLive: true,
          fetchedAt: Date.now(),
        };
        setWeather(next);
        try {
          window.sessionStorage.setItem(cacheKey, JSON.stringify(next));
        } catch {
          // Ignore storage quota issues
        }
      } catch {
        // Gracefully keep venue baseline if offline or blocked
      } finally {
        window.clearTimeout(timeoutId);
      }
    };

    void loadWeather();
    const interval = window.setInterval(() => {
      void loadWeather();
    }, CACHE_TTL_MS);

    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [profile, venue]);

  const { label: conditionLabel, Icon: ConditionIcon } = getWeatherCondition(weather.weatherCode);

  const dewNote =
    weather.humidity >= 65
      ? inningsNumber >= 2
        ? 'High dew likely; ball skidding onto the bat.'
        : 'Dew risk rises later; fielding side may defend wet ball.'
      : 'Low dew risk; steady grip expected for spinners.';

  const windNote =
    weather.windKmh >= 16
      ? 'Breeze offers crosswind drift for seamers and shorter hits downwind.'
      : 'Calm breeze; minimal aerial drift across the outfield.';

  const paceComparison =
    runRate != null && runRate > 0
      ? runRate >= 9.5
        ? 'Scoring rate well above par — true batting deck.'
        : runRate <= 7.0
          ? 'Bowlers keeping run rate in check.'
          : 'Tracking close to typical venue par.'
      : `Typical T20 first-innings par: ${profile.parScore}.`;

  return (
    <div
      aria-label="Venue weather and pitch report"
      className="mt-4 rounded-xl border border-white/10 bg-[#070B14]/70 px-3.5 py-2.5 backdrop-blur-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {/* Live weather metrics */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-sky-300">
            <ConditionIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{conditionLabel}</span>
            {weather.isLive && (
              <span className="text-[10px] font-mono uppercase tracking-wider text-lime-400">
                Live
              </span>
            )}
          </span>

          <span className="inline-flex items-center gap-1 text-slate-200" title="Air temperature">
            <Thermometer className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span className="font-mono font-semibold tabular-nums">{weather.tempC}°C</span>
          </span>

          <span className="inline-flex items-center gap-1 text-slate-200" title="Relative humidity">
            <Droplets className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            <span className="font-mono font-semibold tabular-nums">{weather.humidity}%</span>
          </span>

          <span className="inline-flex items-center gap-1 text-slate-200" title="Wind speed">
            <Wind className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
            <span className="font-mono font-semibold tabular-nums">{weather.windKmh} km/h</span>
          </span>
        </div>

        {/* Pitch Report toggle */}
        <button
          type="button"
          onClick={() => setPitchOpen((prev) => !prev)}
          aria-expanded={pitchOpen}
          className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.08] hover:text-white whitespace-nowrap"
        >
          <span className="text-lime-400">Pitch Report</span>
          <span className="hidden text-slate-400 sm:inline">· {profile.soilType}</span>
          {pitchOpen ? (
            <ChevronUp className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          )}
        </button>
      </div>

      {pitchOpen && (
        <div className="mt-2.5 grid grid-cols-1 gap-2 border-t border-white/[0.08] pt-2.5 text-xs sm:grid-cols-3">
          <div>
            <p className="font-medium text-slate-400">Surface ({profile.soilType})</p>
            <p className="mt-0.5 leading-relaxed text-slate-200">{profile.pitchSummary}</p>
          </div>
          <div>
            <p className="font-medium text-slate-400">Bowling &amp; Par</p>
            <p className="mt-0.5 leading-relaxed text-slate-200">
              {profile.paceVsSpin} Par {profile.parScore}.
            </p>
          </div>
          <div>
            <p className="font-medium text-slate-400">Conditions Impact</p>
            <p className="mt-0.5 leading-relaxed text-slate-200">
              {dewNote} {windNote} {paceComparison}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
