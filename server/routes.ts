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
import { getCityRecommendations, getCityCostEstimate, estimateActivityCosts } from "./genai";
import { getChatResponse } from "./rag";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { findOptimalTrip } from "./pathfinding";
import { generateLegacyTrip } from "./legacy_logic";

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
        storage.getTransportNetwork(),
        storage.getCities(), // Use DB cities
        loadJsonFile("trendingThemes.json")
      ]);

      const tripResponse = await generateTripRecommendation(
        tripRequest,
        transportData,
        citiesData,
        trendingThemesData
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
      const transportOptions = await storage.getTransportNetwork();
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
  citiesData: any,
  trendingThemesData: any
): Promise<TripResponse> {
  const { origin, destination, durationDays, maxBudget, transportPreference, interests, departureDate, preference } = request;

  let remainingBudget = maxBudget;
  let totalTravelTime = 0;
  const tripDays: TripResponse["tripDays"] = [];
  const visitedActivityIds = new Set<string>();

  const cityNames = (citiesData as any[]).map(c => c.name);

  // 1. Pathfinding (Dijkstra vs Legacy)
  let optimalTrip: { path: string[], transports: any[] } | null = null;

  if (preference) {
    console.log(`[TripGen] Preference '${preference}' set. Using Dijkstra.`);
    optimalTrip = findOptimalTrip(
      origin,
      destination,
      cityNames,
      transportData,
      durationDays,
      preference
    );
  } else {
    console.log(`[TripGen] No preference set. Using Legacy Heuristic.`);
    optimalTrip = await generateLegacyTrip(
      request,
      transportData,
      citiesData,
      trendingThemesData
    );
  }

  if (!optimalTrip) {
    throw new Error(`Could not find a valid trip route from ${origin} to ${destination || 'anywhere'} matching criteria.`);
  }

  const { path: cityPath, transports } = optimalTrip;

  // 2. Build Itinerary
  const startDate = new Date(departureDate);
  let currentCity = origin;

  for (let i = 0; i < cityPath.length; i++) {
    const dayIndex = i + 1; // 1-based day
    const city = cityPath[i];

    // Logic: Transports array aligns with edges.
    // Edge 0 leads to City 0? No.
    // Path: [StartCity, NextCity, ..., LastCity] ? 
    // Wait, typical Dijkstra path returns nodes.
    // My findOptimalPath returns { path: string[], transports: TransportOption[] }
    // path[0] = StartCity.
    // path[1] = City at Day 2.
    // transports[0] = Transport to get from path[0] to path[1].

    // However, Node keys were (City, Day).
    // My Dijkstra path reconstruction pushes simple city names.
    // path[0] is StartCity (Day 1).
    // Loop for Days 1 to TotalDays.

    // If we are at Day 1 (i=0):
    // We are in path[0].

    // Wait, we need to show ACTIONS for keys.
    // Standard TripResponse structure: Day X, City Y, Transport (FROM previous to here?)

    // If I am at Day 1: City = path[0]. Transport = null (Start).
    // If I am at Day 2: City = path[1]. Transport = transports[0] (Edge from path[0] to path[1]). 

    const currentDate = new Date(startDate);
    currentDate.setDate(startDate.getDate() + (dayIndex - 1));

    let transportStep = undefined;
    if (i > 0) {
      const prevCity = cityPath[i - 1];
      const transportOpt = transports[i - 1];

      // If it's a "stay" edge, we usually don't show it as a travel event in the UI?
      // Or we can show "Stay in Paris".
      // Previous logic: "transport" field only if moving between DIFFERENT cities.

      if (transportOpt.mode !== 'stay') {
        const arrivalTime = addHoursToTime(transportOpt.departureTime || "08:00", transportOpt.durationHrs);

        transportStep = {
          from: prevCity,
          to: city,
          option: {
            ...transportOpt,
            arrivalTime: arrivalTime // Add Calculated Arrival Time
          }
        };
        remainingBudget -= transportOpt.cost;
        totalTravelTime += transportOpt.durationHrs;
      }
    }

    // Activities
    // Heuristic: If we traveled for > 4 hours, less activities.
    // If we have an arrivalTime, pass it constraint
    let activityCount = 5;
    let startTimeConstraint: string | undefined = undefined;

    if (transportStep) {
      if (transportStep.option.durationHrs > 4) activityCount = 2;
      if (transportStep.option.durationHrs > 8) activityCount = 0;
      startTimeConstraint = transportStep.option.arrivalTime;
    }

    const activities = activityCount > 0
      ? await selectActivitiesForCity(
        city,
        interests || [],
        remainingBudget,
        visitedActivityIds,
        activityCount,
        startTimeConstraint // Pass constraint
      )
      : [];

    // AI Cost Estimation Integration
    // Fetch cost estimate for the city (Cached or AI)
    let estimate = null;
    try {
      estimate = await getCityCostEstimate(city);
    } catch (e) {
      console.warn(`Could not get cost estimate for ${city}`, e);
    }

    // Default Fallbacks if AI fails completely (though genai.ts has fallbacks too)
    const accommodationCost = estimate?.accommodation || 80;
    const foodCost = estimate?.food || 40;

    // Living Cost = Accommodation + Food + LocalTransport (approx €10)
    // Note: If transport.mode is 'stay', we definitely pay accommodation.
    // If we just arrived (transport step exists), we still pay accommodation for that night.
    const dailyLivingCost = accommodationCost + foodCost + 10;

    // --- ACTIVITY SCHEDULING & FOOD ---
    // 1. Separate Nightlife
    const dayActivities = activities.filter(a => !a.category.toLowerCase().includes("nightlife"));
    const nightActivities = activities.filter(a => a.category.toLowerCase().includes("nightlife"));

    // 2. Inject Food if missing (heuristic)
    // If no food activity, let's add a placeholder "Dinner"
    const hasFood = activities.some(a => a.category.toLowerCase().includes("food") || a.category.toLowerCase().includes("restaurant"));
    if (!hasFood && dayActivities.length < 3) { // Only add if we have space
      // We don't have a real POI ID, so we mock one or use a generic one
      dayActivities.push({
        id: `dinner-${city}-${dayIndex}`,
        name: `Local Dinner in ${city}`,
        category: "Food & Dining",
        time: "19:00 PM - 21:00 PM",
        duration: 2,
        price: 30,
        currency: "EUR"
      });
    }

    // 3. Assign Times
    // Slots: 10:00, 13:00, 16:00 (Day) | 20:00 (Dinner/Night)
    const finalActivities: any[] = [];

    // Schedule Day items
    dayActivities.forEach((act, idx) => {
      let time = "10:00 AM";
      if (idx === 1) time = "01:00 PM";
      if (idx === 2) time = "04:00 PM";
      if (act.category.includes("Food")) time = "07:00 PM"; // Push food to dinner if generic

      finalActivities.push({
        ...act,
        time: `${time} - ${parseInt(time) + 2}:00` // simplified duration
      });
    });

    // Schedule Night items
    nightActivities.forEach((act, idx) => {
      finalActivities.push({
        ...act,
        time: "10:00 PM - 02:00 AM" // Berghain time
      });
    });

    // Flatten back for UI
    const uiActivities = finalActivities.map(a => ({
      id: a.id,
      name: a.name,
      category: a.category,
      time: a.time,
      duration: a.duration || 120,
      price: a.price,
      currency: a.currency
    }));

    const activitiesCost = finalActivities.reduce((sum: number, a: { price?: number }) => sum + (a.price || 0), 0);
    const transportCost = transportStep?.option.cost || 0;

    const dailyTotal = transportCost + activitiesCost + dailyLivingCost;

    // Deduct from remaining budget (transport was already deducted? No, check logic above)
    // Logic above: remainingBudget -= transportOpt.cost (Line 341)
    // Logic above: remainingBudget -= (dailyCost - transportCost) (Line 358 - effectively deducts activities)

    // Let's refactor the deduction to be cleaner.
    // The previous loop logic was a bit scattered.
    // We already deducted 'transportOpt.cost' inside the "if (i > 0)" block.
    // We need to deduct (Activities + Living).

    remainingBudget -= (activitiesCost + dailyLivingCost);

    tripDays.push({
      day: dayIndex,
      city: city,
      date: currentDate.toISOString().split("T")[0],
      transport: transportStep,
      activities: uiActivities,
      dailyCost: dailyTotal
    });
  }

  return {
    tripDays,
    totalCost: maxBudget - remainingBudget,
    totalTravelTime,
    remainingBudget
  };
}
// Helper functions findCandidateCities and scoreCities are no longer needed
// but kept commented out or removed if we want clean code.
// I will remove them to clean up the file.


function addHoursToTime(timeStr: string, hoursToAdd: number): string {
  if (!timeStr) return "12:00"; // Fallback
  const [h, m] = timeStr.split(":").map(Number);
  const totalMinutes = h * 60 + m + (hoursToAdd * 60);

  // Normalize to 24h
  let newH = Math.floor(totalMinutes / 60) % 24;
  const newM = Math.floor(totalMinutes % 60);

  return `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}`;
}

async function selectActivitiesForCity(
  city: string,
  interests: string[],
  budget: number,
  visitedActivityIds: Set<string>,
  limit: number = 5,
  startTimeConstraint?: string // HH:MM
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

    // 2. Fallback
    if (relevant.length < limit) {
      const others = poisData
        .filter((poi) =>
          !visitedActivityIds.has(poi.id) &&
          !relevant.includes(poi)
        )
        .sort((a, b) => (b.popularityScore || 0) - (a.popularityScore || 0));

      const needed = limit - relevant.length;
      relevant = [...relevant, ...others.slice(0, needed)];
    }

    // 3. Slice to limit
    const finalSelection = relevant.slice(0, limit);
    finalSelection.forEach(poi => visitedActivityIds.add(poi.id));

    // 4. Cost Estimation
    const poiIds = finalSelection.map(p => p.id);
    const cachedPrices = await storage.getActivityPrices(poiIds);
    const missingPois: any[] = [];
    finalSelection.forEach(p => {
      if (!cachedPrices.has(p.id)) missingPois.push(p);
    });

    if (missingPois.length > 0) {
      const estimates = await estimateActivityCosts(missingPois, city);
      const toSave: { poiId: string, price: number }[] = [];
      estimates.forEach((price, id) => {
        cachedPrices.set(id, price);
        toSave.push({ poiId: id, price });
      });
      await storage.saveActivityPrices(toSave);
    }

    // 5. Assign Time Slots respecting Constraint
    // Morning (10:00), Afternoon (14:00), Evening (19:00)
    // Constraint: If arrival is 15:00, Morning/Afternoon are invalid.

    const startHour = startTimeConstraint ? parseInt(startTimeConstraint.split(":")[0]) : 0;

    return finalSelection.map((poi, idx) => {
      // Simple slot distribution
      // 0,1 -> Morning? 2,3 -> Afternoon? 
      // If startHour > 14 (2pm), skipping Morning/early afternoon.

      let slot = "Morning";
      let time = "10:00";

      // Dynamic slot assignment based on constraint
      if (startHour >= 18) {
        slot = "Evening"; time = "20:00";
      } else if (startHour >= 14) {
        // Late arrival: only late afternoon / evening
        if (idx % 2 === 0) { slot = "Late Afternoon"; time = "16:00"; }
        else { slot = "Evening"; time = "19:00"; }
      } else if (startHour >= 11) {
        // Skip Morning
        if (idx % 2 === 0) { slot = "Afternoon"; time = "14:00"; }
        else { slot = "Evening"; time = "19:00"; }
      } else {
        // Full Day available
        if (idx === 0 || idx === 1) { slot = "Morning"; time = "10:00"; }
        else if (idx === 2 || idx === 3) { slot = "Afternoon"; time = "14:00"; }
        else { slot = "Evening"; time = "19:00"; }
      }

      return {
        id: poi.id,
        name: poi.name,
        category: poi.category,
        time: slot,
        duration: poi.duration || 2,
        price: cachedPrices.get(poi.id) || 15,
        currency: "EUR"
      };
    });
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
