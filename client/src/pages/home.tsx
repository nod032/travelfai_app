import { useState, useRef, useEffect } from "react";
import { useRecentTrips } from "@/hooks/useRecentTrips";
import { Plane } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

import TripRequestForm from "@/components/TripRequestForm";
import TripPlanDisplay from "@/components/TripPlanDisplay";
import TravelBuddy from "@/components/TravelBuddy";
import { LastTripCard } from "@/components/LastTripCard";
import TrendingThemesCarousel from "@/components/TrendingThemesCarousel";
import CityShowcase from "@/components/CityShowcase";
import { Card } from "@/components/ui/card";

import type { TripRequest, TripResponse } from "@shared/schema";

export default function Home() {
  const [isGenerating, setIsGenerating] = useState(false);
  const [tripResult, setTripResult] = useState<TripResponse | null>(null);
  const [tripRequest, setTripRequest] = useState<TripRequest | null>(null);
  const { recentTrips } = useRecentTrips();
  const tripResultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (tripResult && tripResultRef.current) {
      tripResultRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [tripResult]);

  const hasRecentTrips = recentTrips.length > 0;

  function handleTripGenerated(result: TripResponse, request: TripRequest) {
    setTripResult(result);
    setTripRequest(request);
    setIsGenerating(false);
  }

  function handleGeneratingStart() {
    setIsGenerating(true);
    setTripResult(null);
    setTripRequest(null);
  }

  const { toast } = useToast();
  const { addTrip } = useRecentTrips();

  async function handleQuickSearch(city: string) {
    try {
      handleGeneratingStart();

      const defaultRequest: TripRequest = {
        origin: city,
        durationDays: 3,
        maxBudget: 1000,
        departureDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        transportPreference: ["train", "flight", "bus", "car"],
        interests: ["museums", "food", "architecture", "nightlife", "shopping", "nature", "history", "art"]
      };

      const response = await apiRequest("POST", "/api/recommendTrip", defaultRequest);
      const result = (await response.json()) as TripResponse;

      addTrip(defaultRequest);
      handleTripGenerated(result, defaultRequest);

      toast({
        title: "Trip Generated Successfully!",
        description: `Your 3-day itinerary from ${city} is ready.`
      });
    } catch (error) {
      console.error("Error generating trip:", error);
      setIsGenerating(false);
      toast({
        title: "Error",
        description: "Failed to generate trip. Please try again.",
        variant: "destructive"
      });
    }
  }

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="space-y-8">
        {/* Hero Section */}
        <section className="text-center py-12">
          <h1 className="text-5xl font-playfair font-bold text-gray-900 mb-4">
            Plan Your Perfect European Adventure
          </h1>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto mb-8">
            Discover some amazing European cities with our AI-powered trip planner.
            Get personalized itineraries based on your interests, budget, and time.
          </p>

          {/* European Cities Showcase */}
          <CityShowcase onQuickSearch={handleQuickSearch} /> {/* <-- 2. USE THE NEW COMPONENT HERE */}

        </section>

        {/* Recent Trip and Trending Themes */}
        {hasRecentTrips && (
          <LastTripCard
            onGeneratingStart={handleGeneratingStart}
            onTripGenerated={handleTripGenerated}
          />
        )}

        <TrendingThemesCarousel onQuickSearch={handleQuickSearch} />

        {/* Trip Request Form */}
        <TripRequestForm
          onTripGenerated={handleTripGenerated}
          onGeneratingStart={handleGeneratingStart}
        />

        {/* Loading State */}
        {isGenerating && (
          <Card className="p-8 text-center animate-fade-in">
            <div className="flex flex-col items-center space-y-4">
              <div className="animate-spin text-primary">
                <Plane className="w-16 h-16" />
              </div>
              <h3 className="text-xl font-playfair font-semibold text-gray-900">
                Creating Your Perfect Trip
              </h3>
              <p className="text-gray-600">
                Our AI is analyzing the best routes, activities, and experiences
                for you...
              </p>
              <div className="w-64 bg-gray-200 rounded-full h-2">
                <div className="bg-primary h-2 rounded-full animate-pulse w-3/4" />
              </div>
            </div>
          </Card>
        )}

        {/* Trip Results */}
        {tripResult && tripRequest && (
          <div ref={tripResultRef}>
            <TripPlanDisplay
              tripResult={tripResult}
              tripRequest={tripRequest}
            />
          </div>
        )}

        {/* Travel Buddy RAG Chat */}
        {tripResult && tripResult.tripDays.length > 0 && (
          <TravelBuddy cities={Array.from(new Map(tripResult.tripDays.map(d => [d.city.toLowerCase(), d.city.charAt(0).toUpperCase() + d.city.slice(1).toLowerCase()])).values())} />
        )}
      </div>
    </main>
  );
}