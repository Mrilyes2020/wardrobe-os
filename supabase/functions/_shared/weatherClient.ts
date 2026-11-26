export interface CityCoords {
  nameEn: string;
  nameAr: string;
  latitude: number;
  longitude: number;
}

export const CITY_COORDINATES: Record<string, CityCoords> = {
  boumerdes: {
    nameEn: "Boumerdes",
    nameAr: "بومرداس",
    latitude: 36.7667,
    longitude: 3.4772,
  },
  bousaada: {
    nameEn: "Bou Saada",
    nameAr: "بوسعادة",
    latitude: 35.2092,
    longitude: 4.1817,
  },
  algiers: {
    nameEn: "Algiers",
    nameAr: "الجزائر",
    latitude: 36.7538,
    longitude: 3.0588,
  },
};

export function resolveCityCoordinates(city: string): CityCoords {
  const normalized = city.trim().toLowerCase().replaceAll(/\s+/g, "");
  if (
    normalized.includes("bousaada") ||
    normalized.includes("boussaada") ||
    city.includes("بوسعادة")
  ) {
    return CITY_COORDINATES.bousaada;
  }
  if (
    normalized.includes("algiers") ||
    normalized.includes("alger") ||
    city.includes("الجزائر")
  ) {
    return CITY_COORDINATES.algiers;
  }
  return CITY_COORDINATES.boumerdes;
}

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
  recommendLayer: "light" | "moderate" | "warm";
  recommendOuterwear: boolean;
  clothingAdviceAr: string;
  fetchedAt: string;
}

function describeWeatherCode(code: number): { conditionAr: string; emoji: string; rainy: boolean } {
  if (code === 0) return { conditionAr: "سماء صافية", emoji: "☀️", rainy: false };
  if (code <= 3) return { conditionAr: "غائم جزئياً", emoji: "⛅", rainy: false };
  if (code === 45 || code === 48) return { conditionAr: "ضبابي", emoji: "🌫️", rainy: false };
  if (code >= 51 && code <= 67) return { conditionAr: "ممطر", emoji: "🌧️", rainy: true };
  if (code >= 71 && code <= 77) return { conditionAr: "بارد جداً / ثلوج", emoji: "❄️", rainy: true };
  if (code >= 80 && code <= 82) return { conditionAr: "زخات مطر", emoji: "🌦️", rainy: true };
  if (code >= 95) return { conditionAr: "عاصفة رعدية", emoji: "⛈️", rainy: true };
  return { conditionAr: "طقس معتدل", emoji: "🌤️", rainy: false };
}

export async function fetchCityWeather(city: string): Promise<WeatherForecast | null> {
  const coords = resolveCityCoordinates(city);
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${coords.latitude}&longitude=${coords.longitude}` +
    `&current=temperature_2m,apparent_temperature,weather_code,precipitation` +
    `&daily=precipitation_probability_max&timezone=Africa%2FAlgiers&forecast_days=1`;

  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const temp = Number(data?.current?.temperature_2m);
    const apparent = Number(data?.current?.apparent_temperature ?? temp);
    const code = Number(data?.current?.weather_code ?? 1);
    const precipNow = Number(data?.current?.precipitation ?? 0);
    const precipProb = Number(data?.daily?.precipitation_probability_max?.[0] ?? 0);

    if (!Number.isFinite(temp)) return null;

    const info = describeWeatherCode(code);
    const isRainy = info.rainy || precipNow > 0 || precipProb >= 45;
    const recommendLayer: "light" | "moderate" | "warm" =
      temp >= 25 ? "light" : temp >= 17 ? "moderate" : "warm";
    const recommendOuterwear = temp < 19 || isRainy;

    let clothingAdviceAr = "جو معتدل، قطعة علوية مريحة كافية.";
    if (isRainy) {
      clothingAdviceAr = "هناك احتمال أمطار — يُنصح بجاكيت مقاوم للمطر وحذاء مغلق.";
    } else if (temp < 15) {
      clothingAdviceAr = "الجو بارد — ارتدِ طبقات دافئة ومعطفاً أو هودي.";
    } else if (temp < 20) {
      clothingAdviceAr = "الجو لطيف يميل للبرودة — يُفضل وجود سترة خفيفة.";
    } else if (temp >= 27) {
      clothingAdviceAr = "الجو حار — اختر ملابس صيفية قطنية وخفيفة.";
    }

    return {
      city: coords.nameEn,
      cityAr: coords.nameAr,
      temperatureC: Math.round(temp),
      apparentTempC: Math.round(apparent),
      precipitationProb: Math.round(precipProb),
      isRainy,
      weatherCode: code,
      conditionAr: info.conditionAr,
      emoji: info.emoji,
      recommendLayer,
      recommendOuterwear,
      clothingAdviceAr,
      fetchedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}
