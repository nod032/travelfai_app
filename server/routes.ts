import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import {
  tripRequestSchema,
  type TripRequest,
  type TripResponse,
  cityRecommendationRequestSchema,
  type Trip
} from "@shared/schema";
import { getCityRecommendations } from "./genai";
import { getChatResponse } from "./rag";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

export async function registerRoutes(app: Express): Promise<Server> {
  app.post("/api/chat", async (req, res) => {
    try {
      const { message, cities, history } = req.body;
      const responseStr = await getChatResponse({ message, cities, history });

      try {
        const responseObj = JSON.parse(responseStr);
        res.json(responseObj);
      } catch (e) {
        // Fallback if response is plain text
        res.json({ text: responseStr });
      }
    } catch (error) {
      console.error("Chat Error:", error);
      res.status(500).json({ text: "Failed to get chat response" });
    }
  });

  app.post("/api/recommendTrip", async (req, res) => {
    try {
      const tripRequest = tripRequestSchema.parse(req.body) as TripRequest;

      const [transportData, citiesData, trendingThemesData] = await Promise.all([
        loadJsonFile("transportOptions.json"),
        loadJsonFile("cities.json"),
        loadJsonFile("trendingThemes.json")
      ]);

      const tripResponse = await generateTripRecommendation(
        tripRequest,
        transportData,
        citiesData
      );

      res.json(tripResponse);
    } catch (error) {
      console.error("Error generating trip recommendation:", error);
      res.status(400).json({
        message:
          error instanceof Error ? error.message : "Failed to generate trip recommendation"
      });
    }
  });

  app.get("/api/pois/:city", async (req, res) => {
    try {
      const { city } = req.params;
      const poisData = await loadJsonFile(`pois_${city.toLowerCase()}.json`);
      res.json(poisData);
    } catch (error) {
      console.error(`Error loading POIs for ${req.params.city}:`, error);
      res.status(404).json({ message: "POIs not found for this city" });
    }
  });

  app.get("/api/trending-themes", async (req, res) => {
    try {
      const trendingThemes = await loadJsonFile("trendingThemes.json");
      res.json(trendingThemes);
    } catch (error) {
      console.error("Error loading trending themes:", error);
      res.status(500).json({ message: "Failed to load trending themes" });
    }
  });

  app.get("/api/transport", async (req, res) => {
    try {
      const transportOptions = await loadJsonFile("transportOptions.json");
      res.json(transportOptions);
    } catch (error) {
      console.error("Error loading transport options:", error);
      res.status(500).json({ message: "Failed to load transport options" });
    }
  });

  app.get("/api/cities", async (req, res) => {
    try {
      const cities = await storage.getCities();
      res.json(cities);
    } catch (error) {
      console.error("Error loading cities:", error);
      res.status(500).json({ message: "Failed to load cities" });
    }
  });

  app.get("/api/interests", async (req, res) => {
    try {
      const interests = await storage.getInterests();
      res.json(interests);
    } catch (error) {
      console.error("Error loading interests:", error);
      res.status(500).json({ message: "Failed to load interests" });
    }
  });

  app.post("/api/city-recommendations", async (req, res) => {
    try {
      const parsed = cityRecommendationRequestSchema.parse(req.body);
      const { cityName, userInterests, budget, duration } = parsed;

      // 1. Create a stable cache key (Applied CS: Deterministic Hashing)
      // Normalize inputs to ensure "Art, Food" == "Food, Art"? For now, just sort interests.
      const sortedInterests = [...userInterests].sort().join(",");
      const cacheString = `${cityName.toLowerCase()}|${sortedInterests}|${budget}|${duration}`;
      const cacheKey = crypto.createHash("md5").update(cacheString).digest("hex");

      // 2. Check Cache
      console.log(`[CACHE] Checking key: ${cacheKey}`);
      const cached = await storage.getCachedCityRecommendation(cacheKey);
      if (cached) {
        console.log(`[CACHE] ⚡ HIT for ${cityName}`);
        return res.json(cached);
      }

      console.log(`[CACHE] 💨 MISS for ${cityName}. Calling AI...`);
      const recommendations = await getCityRecommendations(
        cityName,
        userInterests,
        budget,
        duration
      );

      // 3. Save to Cache
      console.log(`[CACHE] Saving result for ${cityName}`);
      await storage.cacheCityRecommendation(cacheKey, recommendations);

      return res.json(recommendations);
    } catch (err: any) {
      console.error("❌ /api/city-recommendations error:", err);
      return res
        .status(400)
        .json({ message: err?.message ?? "Unknown error" });
    }
  });

  app.get("/api/city/:cityId/interests", async (req, res) => {
    try {
      const cityId = parseInt(req.params.cityId, 10);
      const cityInterests = await storage.getCityInterests(cityId);
      res.json(cityInterests);
    } catch (error) {
      console.error("Error loading city interests:", error);
      res.status(500).json({ message: "Failed to load city interests" });
    }
  });

  app.post("/api/trips", async (req, res) => {
    console.log("POST /api/trips hit. User:", req.user);
    console.log("Trip Payload:", JSON.stringify(req.body, null, 2));
    try {
      const tripData = req.body;
      if (req.isAuthenticated() && req.user) {
        tripData.userId = (req.user as any).id;
      }

      const saved = await storage.saveTrip(tripData);
      res.status(201).json(saved);
    } catch (err) {
      console.error("❌ Error saving trip:", err);
      if (err instanceof Error) {
        console.error("Stack:", err.stack);
      }
      res.status(500).json({
        message: "Failed to save trip: " + (err as Error).message,
        stack: (err as Error).stack,
        payloadWas: req.body
      });
    }
  });

  app.get("/api/trips", async (req, res) => {
    try {
      const trips = await storage.getTrips();
      res.json(trips);
    } catch (err) {
      console.error("Error loading saved trips:", err);
      res.status(500).json({ message: "Failed to load saved trips" });
    }
  });

  // Favorites API
  app.get("/api/favorites", async (req, res) => {
    if (!req.user) return res.sendStatus(401);
    try {
      const favorites = await storage.getFavoritesByUser((req.user as any).id);
      res.json(favorites);
    } catch (err) {
      res.status(500).json({ message: "Failed to load favorites" });
    }
  });

  app.post("/api/favorites", async (req, res) => {
    console.log("POST /api/favorites hit. User:", req.user);
    if (!req.user) {
      console.log("Unauthorized attempt to add favorite");
      return res.sendStatus(401);
    }
    try {
      const favorite = await storage.createFavorite({
        ...req.body,
        userId: (req.user as any).id,
      });
      res.status(201).json(favorite);
    } catch (err) {
      res.status(500).json({ message: "Failed to add favorite" });
    }
  });

  app.delete("/api/favorites/:id", async (req, res) => {
    if (!req.user) return res.sendStatus(401);
    try {
      await storage.deleteFavorite(parseInt(req.params.id));
      res.sendStatus(200);
    } catch (err) {
      res.status(500).json({ message: "Failed to withdraw favorite" });
    }
  });


  const httpServer = createServer(app);
  return httpServer;
}

const jsonCache = new Map<string, any>();

async function loadJsonFile(filename: string) {
  if (jsonCache.has(filename)) {
    return jsonCache.get(filename);
  }

  const filePath = path.resolve(
    process.cwd(),
    "client",
    "public",
    "data",
    filename
  );
  const fileContent = await fs.readFile(filePath, "utf-8");
  const data = JSON.parse(fileContent);
  jsonCache.set(filename, data);
  return data;
}

async function generateTripRecommendation(
  request: TripRequest,
  transportData: any,
  citiesData: any
): Promise<TripResponse> {
  const { origin, destination, durationDays, maxBudget, transportPreference, interests, departureDate } = request;

  let currentCity = origin;
  let remainingBudget = maxBudget;
  let totalTravelTime = 0;
  const tripDays: TripResponse["tripDays"] = [];
  const visitedCities = new Set([origin]);
  const visitedActivityIds = new Set<string>();

  // Pacing Heuristics
  // - Short trip (<= 3 days): Max 2 cities (usually Origin + 1 Destination).
  // - Medium trip (4-7 days): Max 3 cities.
  // - Long trip (> 7 days): Max 4-5 cities.
  const maxCities = durationDays <= 3 ? 2 : (durationDays <= 7 ? 3 : 5);

  // Track days spent in the current city to enforce minimum stays
  // We assume we are "starting" in origin, but if it's day 1 we treat it as 0 days spent so far if we want to leave immediately.
  let daysInCurrentCity = 0;

  let dayIndex = 1;
  const startDate = new Date(departureDate);

  while (dayIndex <= durationDays) {
    const currentDate = new Date(startDate);
    currentDate.setDate(startDate.getDate() + dayIndex - 1); // fix date calculation

    let nextCity = currentCity;
    let transport = null;

    // Decision Logic: Should we travel today?
    // 1. We must haven't exceeded maxCities.
    // 2. We must have stayed 'long enough' in current city (unless it's start node and we want to leave immediately).
    //    - Heuristic: Stay at least 2 days in a city, unless it's the very first day (Origin) where we might just depart.
    const minStay = (currentCity.toLowerCase() === origin.toLowerCase() && visitedCities.size === 1) ? 1 : 2;
    // However, if the user explicitly wants to go to a destination, and we are at origin, we might allow leaving on Day 1.
    // Let's refine: If Day 1 and we are at origin, we CAN leave. If we are at a 2nd city, stay at least 2 days.

    // We can move if:
    // a) We haven't hit max cities AND we've satisfied minStay (or it's day 1 at origin)
    // b) OR We MUST reach destination and we are running out of time.

    let canMove = (visitedCities.size < maxCities);
    if (dayIndex === 1 && currentCity.toLowerCase() === origin.toLowerCase()) {
      // We can always leave origin day 1 if we want
    } else {
      if (daysInCurrentCity < 2) canMove = false; // Force at least 2 days stay in subsequent cities
    }

    // Check strict destination requirement
    const mustReachDestination = !!destination
      && currentCity.toLowerCase() !== destination.toLowerCase()
      && (durationDays - dayIndex <= 1); // If we are close to end, force move

    if (mustReachDestination) canMove = true;

    if (canMove) {
      const candidateCities = findCandidateCities(
        currentCity,
        visitedCities,
        transportData,
        transportPreference,
        remainingBudget,
        destination,
        mustReachDestination
      );

      if (candidateCities.length > 0) {
        // Score and pick best
        const bestCity = await scoreCities(candidateCities, interests, destination, transportData);
        if (bestCity) {
          // If we decide to move, we consume a day for travel (partially or fully)
          // But wait, do we ALWAYS move if canMove is true? No, we need a probability or trigger.
          // Simplification: logic to distribute cities evenly.
          // If we are at day 1, move.
          // If we stayed 2 days, move.
          // Let's use a simple deterministic trigger:
          // Move if (Day 1 & Origin) OR (DaysInCurrentCity >= 2)

          let shouldMove = false;
          if (dayIndex === 1 && currentCity.toLowerCase() === origin.toLowerCase()) shouldMove = true;
          if (daysInCurrentCity >= 2) shouldMove = true;
          if (mustReachDestination) shouldMove = true;

          if (shouldMove) {
            nextCity = bestCity.city;
            transport = bestCity.transport;
          }
        }
      }
    }

    // If we are moving
    if (transport) {
      remainingBudget -= transport.cost;
      totalTravelTime += transport.durationHrs;
      visitedCities.add(nextCity);
      daysInCurrentCity = 0; // Reset for new city (will be 1 at end of this day logic if we count travel day as day 1?)
      // Actually, if we travel today, we arrive today (usually). So subsequent days are in NextCity.

      // Determine activity count based on travel duration
      let activityCount = 5;
      if (transport.durationHrs > 4) activityCount = 2; // Half day
      if (transport.durationHrs > 8) activityCount = 0; // Full travel day

      const activities = activityCount > 0
        ? await selectActivitiesForCity(nextCity, interests, remainingBudget, visitedActivityIds, activityCount)
        : [];

      const dailyCost = (transport.cost || 0) + activities.reduce((sum: number, a: { cost?: number }) => sum + (a.cost || 0), 0);
      remainingBudget -= (dailyCost - transport.cost); // Deduct activity cost

      tripDays.push({
        day: dayIndex,
        city: nextCity,
        date: currentDate.toISOString().split("T")[0],
        transport: {
          from: currentCity,
          to: nextCity,
          option: transport
        },
        activities: activities.map((activity, idx) => ({
          id: activity.id,
          name: activity.name,
          category: activity.category,
          time: generateTimeSlot(idx),
          duration: activity.duration || 120
        })),
        dailyCost
      });

      currentCity = nextCity;
      daysInCurrentCity = 1; // Used up 1 day in this new flow (Travel Day counts as Day 1 in new city or transition)
    } else {
      // Stay in current city
      const activities = await selectActivitiesForCity(currentCity, interests, remainingBudget, visitedActivityIds, 5);
      const dailyCost = activities.reduce((sum: number, a: { cost?: number }) => sum + (a.cost || 0), 0);
      remainingBudget -= dailyCost;

      tripDays.push({
        day: dayIndex,
        city: currentCity,
        date: currentDate.toISOString().split("T")[0],
        activities: activities.map((activity, idx) => ({
          id: activity.id,
          name: activity.name,
          category: activity.category,
          time: generateTimeSlot(idx),
          duration: activity.duration || 120
        })),
        dailyCost
      });
      daysInCurrentCity++;
    }

    dayIndex++; // Move to next calendar day
  }

  return {
    tripDays,
    totalCost: maxBudget - remainingBudget,
    totalTravelTime,
    remainingBudget
  };
}

// Helper to prioritize short trips
function findCandidateCities(
  currentCity: string,
  visitedCities: Set<string>,
  transportData: any,
  transportPreference: string[],
  remainingBudget: number,
  destination?: string,
  mustReachDestination: boolean = false
) {
  const candidates: Array<{ city: string; transport: any }> = [];

  for (const [route, options] of Object.entries(transportData)) {
    const [from, to] = (route as string).split("→");

    if (from.toLowerCase() === currentCity.toLowerCase()) {
      // If we MUST reach destination, only allow that edge
      if (mustReachDestination && to.toLowerCase() !== destination?.toLowerCase()) {
        continue;
      }

      // If we have a destination, allow revisiting it (it might be the target)
      // Otherwise, avoid loops
      const isDestination = destination && to.toLowerCase() === destination.toLowerCase();
      if (!isDestination && visitedCities.has(to.toLowerCase())) {
        continue;
      }

      const validOptions = (options as any[]).filter((opt) => {
        const isPreferred = transportPreference.includes(opt.mode);
        const isAffordable = opt.cost <= remainingBudget * 0.3;

        // DURATION FILTER
        // If we MUST reach destination, we are lenient with duration/cost if it's the only way (but here we just filter standardly)
        // Actually, if mustReachDestination is true, maybe we should relax filters?
        // For now: Strictly enforce < 5h for "exploration"
        // If it is the destination, allow up to 12h (e.g. flight/train) provided it's reasonable?
        // User said: "suggest only nearby cities that takes max 3 hours... maybe 4-5 max"
        // Let's set a hard limit of 5.5h for general moves.
        let durationLimit = 5.5;
        if (mustReachDestination && isDestination) durationLimit = 12; // Allow longer to get HOME/DEST

        return isPreferred && isAffordable && opt.durationHrs <= durationLimit;
      });

      if (validOptions.length > 0) {
        // Sort options? cheapest or fastest?
        // We pick the first one usually, or let scoreCities decide.
        // Let's pass the best 'valid' option (simplification: shortest duration)
        const bestOption = validOptions.sort((a, b) => a.durationHrs - b.durationHrs)[0];
        candidates.push({ city: to.toLowerCase(), transport: bestOption });
      }
    }
  }
  return candidates;
}

async function scoreCities(
  candidateCities: any[],
  interests: string[],
  destination?: string,
  transportData?: any
) {
  let bestScore = -Infinity;
  let bestCity: { city: string; transport: any } | null = null;

  for (const candidate of candidateCities) {
    try {
      const poisData = await loadJsonFile(`pois_${candidate.city}.json`);
      let score = 0;
      for (const poi of poisData as Array<{ category: string; popularityScore?: number }>) {
        if (interests.includes(poi.category.toLowerCase())) {
          score += poi.popularityScore || 1;
        }
      }

      // === Heuristic Pathfinding Logic ===
      // Boost for proximity logic
      if (candidate.transport) {
        if (candidate.transport.durationHrs <= 3) score += 50; // Big bonus for <= 3h
        else if (candidate.transport.durationHrs <= 5) score += 20; // Smaller bonus for <= 5h
      }

      if (destination) {
        // 1. If this candidate IS the destination, MASSIVE BOOST
        if (candidate.city.toLowerCase() === destination.toLowerCase()) {
          score += 1000;
        } else if (transportData) {
          // 2. Lookahead: Does this candidate have a direct connection TO the destination?
          for (const routeKey of Object.keys(transportData)) {
            const [from, to] = routeKey.split("→");
            if (
              from.toLowerCase() === candidate.city.toLowerCase() &&
              to.toLowerCase() === destination.toLowerCase()
            ) {
              score += 500; // Significant boost for being 1 hop away
              break;
            }
          }
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestCity = candidate;
      }
    } catch {
      // ... existing catch logic maintained mostly, but let's simplify for brevity in this tool call if needed
      // or just ignore if POI load fails, but we should keeping the heuristic part.
      // Re-implementing catch block loosely to match previous behavior:
      let score = 0;
      if (candidate.transport && candidate.transport.durationHrs <= 3) score += 50;

      if (destination) {
        if (candidate.city.toLowerCase() === destination.toLowerCase()) {
          score += 1000;
        } else if (transportData) {
          for (const routeKey of Object.keys(transportData)) {
            const [from, to] = routeKey.split("→");
            if (
              from.toLowerCase() === candidate.city.toLowerCase() &&
              to.toLowerCase() === destination.toLowerCase()
            ) {
              score += 500;
              break;
            }
          }
        }
      }
      if (score > 0 && score > bestScore) {
        bestScore = score;
        bestCity = candidate;
      }
    }
  }

  return bestCity;
}

async function selectActivitiesForCity(
  city: string,
  interests: string[],
  budget: number,
  visitedActivityIds: Set<string>,
  limit: number = 5
) {
  try {
    const poisData = (await loadJsonFile(`pois_${city}.json`)) as Array<{
      category: string;
      popularityScore?: number;
      id: string;
      name: string;
      duration?: number;
    }>;
    // 1. Filter by Interest & Unique
    let relevant = poisData
      .filter((poi) =>
        interests.some((i) => (poi.category || "").toLowerCase().includes(i))
        && !visitedActivityIds.has(poi.id)
      )
      .sort((a, b) => (b.popularityScore || 0) - (a.popularityScore || 0));

    // 2. Fallback: If not enough interest-based activities, pick OTHERS that are popular (and unique)
    if (relevant.length < limit) {
      const others = poisData
        .filter((poi) =>
          !visitedActivityIds.has(poi.id) &&
          !relevant.includes(poi) // Avoid duplicates from the first list
        )
        .sort((a, b) => (b.popularityScore || 0) - (a.popularityScore || 0));

      const needed = limit - relevant.length;
      relevant = [...relevant, ...others.slice(0, needed)];
    }

    // 3. Slice to limit
    const finalSelection = relevant.slice(0, limit);

    console.log(`[ActivitySelection] City: ${city}, Requested: ${limit}, Found: ${finalSelection.length} (Interests: ${relevant.length >= limit ? 'Satisfied' : 'Fallback used'})`);
    console.log(`[ActivitySelection] IDs: ${finalSelection.map(p => p.id).join(', ')}`);

    // 4. Mark as visited
    finalSelection.forEach(poi => visitedActivityIds.add(poi.id));

    return finalSelection.map((poi) => ({
      ...poi,
      cost: Math.floor(Math.random() * 20) + 10
    }));
  } catch (err) {
    console.error(`[ActivitySelection] Error for ${city}:`, err);
    return [];
  }
}

function generateTimeSlot(index: number): string {
  const startHours = [9, 11, 14, 16, 19];
  const endHours = [11, 13, 16, 18, 21];
  const start = startHours[index] || 9;
  const end = endHours[index] || 11;
  return `${start}:00 ${start < 12 ? "AM" : "PM"} - ${end}:00 ${end < 12 ? "AM" : "PM"}`;
}
