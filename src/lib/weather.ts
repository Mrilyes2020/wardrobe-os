export interface CityCoordinates {
  lat: number;
  lon: number;
  nameEn: string;
  nameAr: string;
}

export const CITY_COORDINATES: Record<string, CityCoordinates> = {
  Boumerdes: {
    lat: 36.7667,
    lon: 3.4772,
    nameEn: "Boumerdes",
    nameAr: "بومرداس",
  },
  "Bou Saada": {
    lat: 35.2092,
    lon: 4.1817,
    nameEn: "Bou Saada",
    nameAr: "بوسعادة",
  },
  Algiers: {
    lat: 36.7538,
    lon: 3.0588,
    nameEn: "Algiers",
    nameAr: "الجزائر العاصمة",
  },
};

export interface WeatherForecast {
  city: string;
  cityAr: string;
  temperatureC: number;
  apparentTempC: number;
  precipitationProb: number;
  isRainy: boolean;
  weatherCode: number;
  conditionAr: string;
  emoji: string;
  clothingAdviceAr: string;
  recommendLayer: "light" | "moderate" | "warm";
  recommendOuterwear: boolean;
  fetchedAt: string;
}

const CITY_ALIASES: Record<string, keyof typeof CITY_COORDINATES> = {
  boumerdes: "Boumerdes",
  بومرداس: "Boumerdes",
  "bou saada": "Bou Saada",
  bousaada: "Bou Saada",
  "bou-saada": "Bou Saada",
  بوسعادة: "Bou Saada",
  algiers: "Algiers",
  alger: "Algiers",
  الجزائر: "Algiers",
  "الجزائر العاصمة": "Algiers",
};

export function resolveCityCoordinates(city: string): CityCoordinates {
  const trimmed = city.trim();
  if (trimmed in CITY_COORDINATES) {
    return CITY_COORDINATES[trimmed];
  }
  const normalized = trimmed.toLowerCase();
  const mappedKey = CITY_ALIASES[normalized];
  if (mappedKey) {
    return CITY_COORDINATES[mappedKey];
  }
  return CITY_COORDINATES.Boumerdes;
}

interface WmoCondition {
  conditionAr: string;
  emoji: string;
  isRainy: boolean;
}

function interpretWmoCode(code: number): WmoCondition {
  if (code === 0) return { conditionAr: "سماء صافية", emoji: "☀️", isRainy: false };
  if (code === 1 || code === 2) {
    return { conditionAr: "غائم جزئياً", emoji: "⛅", isRainy: false };
  }
  if (code === 3) return { conditionAr: "غائم", emoji: "☁️", isRainy: false };
  if (code === 45 || code === 48) {
    return { conditionAr: "ضبابي", emoji: "🌫️", isRainy: false };
  }
  if (code >= 51 && code <= 57) {
    return { conditionAr: "رذاذ خفيف", emoji: "🌦️", isRainy: true };
  }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return { conditionAr: "أمطار", emoji: "🌧️", isRainy: true };
  }
  if (code >= 71 && code <= 77) {
    return { conditionAr: "ثلوج / برد شديد", emoji: "❄️", isRainy: true };
  }
  if (code >= 95) {
    return { conditionAr: "عاصفة رعدية", emoji: "⛈️", isRainy: true };
  }
  return { conditionAr: "طقس متقلب", emoji: "🌤️", isRainy: false };
}

export function buildClothingAdvice(params: {
  temperatureC: number;
  apparentTempC: number;
  isRainy: boolean;
  precipitationProb: number;
}): {
  recommendLayer: "light" | "moderate" | "warm";
  recommendOuterwear: boolean;
  clothingAdviceAr: string;
} {
  const effectiveTemp = Math.min(params.temperatureC, params.apparentTempC);
  const rainLikely = params.isRainy || params.precipitationProb >= 45;

  if (effectiveTemp < 14) {
    return {
      recommendLayer: "warm",
      recommendOuterwear: true,
      clothingAdviceAr: rainLikely
        ? "الجو بارد وماطر — ارتدِ ملابس دافئة وجاكيتاً مقاومًا للمطر."
        : "الجو بارد — يُنصح بطبقات دافئة مع جاكيت أو معطف.",
    };
  }

  if (effectiveTemp < 21) {
    return {
      recommendLayer: "moderate",
      recommendOuterwear: rainLikely || effectiveTemp < 18,
      clothingAdviceAr: rainLikely
        ? "الجو معتدل مع احتمال أمطار — خذ معك جاكيتاً خفيفاً."
        : effectiveTemp < 18
          ? "الجو لطيف ومائل للبرودة — يفضل إضافة سويتر أو جاكيت خفيف."
          : "الجو معتدل ومناسب لملابس الخريف أو الربيع المريحة.",
    };
  }

  if (effectiveTemp < 27) {
    return {
      recommendLayer: "light",
      recommendOuterwear: rainLikely,
      clothingAdviceAr: rainLikely
        ? "الجو دافئ لكن قد تمطر — ملابس خفيفة مع جاكيت رقيق احتياطي."
        : "الجو دافئ ومعتدل — تيشيرت أو قميص خفيف يكفي.",
    };
  }

  return {
    recommendLayer: "light",
    recommendOuterwear: false,
    clothingAdviceAr: "الجو حار — اختر ملابس صيفية خفيفة وقطنية فاتحة اللون.",
  };
}

export function getWeatherAdvice(forecast: WeatherForecast | null): string {
  if (!forecast) {
    return "تعذر جلب حالة الطقس حالياً — اختر ملابس مريحة تناسب جو اليوم.";
  }
  return `${forecast.emoji} ${forecast.cityAr} (${Math.round(forecast.temperatureC)}°م): ${forecast.clothingAdviceAr}`;
}

interface OpenMeteoResponse {
  current?: {
    temperature_2m?: number;
    apparent_temperature?: number;
    precipitation?: number;
    rain?: number;
    weather_code?: number;
  };
  hourly?: {
    precipitation_probability?: number[];
  };
}

export async function fetchCityWeather(
  city: string,
  signal?: AbortSignal
): Promise<WeatherForecast | null> {
  const coords = resolveCityCoordinates(city);
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(coords.lat));
  url.searchParams.set("longitude", String(coords.lon));
  url.searchParams.set(
    "current",
    "temperature_2m,apparent_temperature,precipitation,rain,weather_code"
  );
  url.searchParams.set("hourly", "precipitation_probability");
  url.searchParams.set("forecast_days", "1");
  url.searchParams.set("timezone", "Africa/Algiers");

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timeoutId);
      return null;
    }
    signal.addEventListener("abort", onExternalAbort, { once: true });
  }

  try {
    const response = await fetch(url.toString(), {
      method: "GET",
      signal: controller.signal,
    });

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as OpenMeteoResponse;
    const current = data.current;
    if (!current || typeof current.temperature_2m !== "number") {
      return null;
    }

    const temperatureC = current.temperature_2m;
    const apparentTempC =
      typeof current.apparent_temperature === "number"
        ? current.apparent_temperature
        : temperatureC;
    const weatherCode =
      typeof current.weather_code === "number" ? current.weather_code : 0;
    const wmo = interpretWmoCode(weatherCode);

    const hourlyProbs = Array.isArray(data.hourly?.precipitation_probability)
      ? data.hourly.precipitation_probability
      : [];
    const currentHourIndex = Math.min(
      Math.max(0, new Date().getHours()),
      Math.max(0, hourlyProbs.length - 1)
    );
    const precipitationProb =
      typeof hourlyProbs[currentHourIndex] === "number"
        ? hourlyProbs[currentHourIndex]
        : 0;

    const isRainy =
      wmo.isRainy ||
      (typeof current.rain === "number" && current.rain > 0) ||
      (typeof current.precipitation === "number" && current.precipitation > 0) ||
      precipitationProb >= 55;

    const advice = buildClothingAdvice({
      temperatureC,
      apparentTempC,
      isRainy,
      precipitationProb,
    });

    return {
      city: coords.nameEn,
      cityAr: coords.nameAr,
      temperatureC,
      apparentTempC,
      precipitationProb,
      isRainy,
      weatherCode,
      conditionAr: wmo.conditionAr,
      emoji: wmo.emoji,
      clothingAdviceAr: advice.clothingAdviceAr,
      recommendLayer: advice.recommendLayer,
      recommendOuterwear: advice.recommendOuterwear,
      fetchedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener("abort", onExternalAbort);
    }
  }
}
