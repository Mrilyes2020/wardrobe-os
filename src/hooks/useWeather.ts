import { useQuery } from "@tanstack/react-query";
import { DEFAULT_UNIVERSITY_CITY } from "@/lib/constants";
import { fetchCityWeather, type WeatherForecast } from "@/lib/weather";
import { wardrobeKeys } from "./queryKeys";

export function useCityWeather(city?: string | null) {
  const targetCity = city?.trim() || DEFAULT_UNIVERSITY_CITY;

  return useQuery<WeatherForecast | null>({
    queryKey: wardrobeKeys.weather(targetCity),
    queryFn: ({ signal }) => fetchCityWeather(targetCity, signal),
    staleTime: 30 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
}

export const useWeather = useCityWeather;
