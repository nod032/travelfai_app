import { useQuery } from "@tanstack/react-query";
import type { City } from "@shared/schema";

interface CityShowcaseProps {
  onQuickSearch?: (city: string) => void;
}

export default function CityShowcase({ onQuickSearch }: CityShowcaseProps) {
  const { data: cities, isLoading } = useQuery<City[]>({
    queryKey: ["/api/cities"],
  });

  // Determine which cities to display in the showcase.
  // The user specifically requested to keep the original set of highlighted cities.
  const FEATURED_CITY_NAMES = ["Paris", "Kutaisi", "London", "Amsterdam", "Prague", "Barcelona"];

  const showcaseCities = cities
    ? cities.filter(city => FEATURED_CITY_NAMES.includes(city.name))
    // Optional: Sort them to match the order of FEATURED_CITY_NAMES if strict order is needed
    // .sort((a, b) => FEATURED_CITY_NAMES.indexOf(a.name) - FEATURED_CITY_NAMES.indexOf(b.name))
    : [];

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 md:gap-6 mt-12">
      {showcaseCities.map((city) => (
        <div
          key={city.id}
          className="relative group overflow-hidden rounded-lg shadow-lg cursor-pointer transition-transform hover:-translate-y-1"
          onClick={() => onQuickSearch?.(city.name)}
        >
          <img
            src={city.imageUrl || ""}
            alt={`A scenic view of ${city.name}`}
            className="w-full h-48 object-cover transform transition-transform duration-300 group-hover:scale-110"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
          <div className="absolute bottom-0 left-0 p-4">
            <h3 className="text-white text-xl font-semibold">{city.name}</h3>
            <p className="text-white/80 text-sm">{city.country}</p>
          </div>
        </div>
      ))}
    </div>
  );
}