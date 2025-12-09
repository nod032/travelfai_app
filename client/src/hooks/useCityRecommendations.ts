// client/src/hooks/useCityRecommendations.ts

import { useQuery } from "@tanstack/react-query";
import type { CityRecommendation } from "@shared/schema";

interface UseCityRecommendationsProps {
  cityName: string;
  userInterests: string[];
  budget: number;
  duration: number;
  enabled?: boolean;
}

export function useCityRecommendations({
  cityName,
  userInterests,
  budget,
  duration,
  enabled = true,
}: UseCityRecommendationsProps) {
  return useQuery<CityRecommendation, Error>({
    queryKey: ["city-recommendations", cityName, userInterests, budget, duration],
    queryFn: async () => {
      const response = await fetch("/api/city-recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cityName, userInterests, budget, duration }),
      });

      const text = await response.text();
      if (!response.ok) {
        // throw with real status + body
        throw new Error(`(${response.status}) ${text}`);
      }

      return JSON.parse(text) as CityRecommendation;
    },
    enabled: enabled && !!cityName,
    staleTime: 1000 * 60 * 30, // 30 min
    retry: false,
  });
}
