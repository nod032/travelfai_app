
import { TransportOption } from "@shared/schema";

interface Node {
  city: string; // City ID or Name (normalized to lowercase)
  day: number;
  streak: number; // Consecutive days in this city (1-based)
}

interface Edge {
  to: Node;
  transport: TransportOption;
  weight: number;
}

type TripPreference = "fastest" | "cheapest" | "balanced";



interface TripState {
  currentCity: string;
  day: number;
  streak: number;      // Consecutive days in current city
  visited: Set<string>; // To prevent cycles
  path: string[];      // Reconstructed path
  transports: TransportOption[]; // Transport history
  totalScore: number;  // Lower is better (Cost + Duration*Value)
}

const BEAM_WIDTH = 200; // Keep top N paths per day
const MAX_CONSECUTIVE_DAYS = 5;
const BASE_STAY_COST = 250;
const REVISIT_PENALTY = 10000; // Hard penalty for revisiting a city

function calculateScore(transport: TransportOption, preference: TripPreference): number {
  const { cost, durationHrs } = transport;
  const VALUE_OF_TIME = 15;
  switch (preference) {
    case "fastest": return durationHrs + (cost * 0.001);
    case "cheapest": return cost + (durationHrs * 0.01);
    case "balanced": default: return cost + (durationHrs * VALUE_OF_TIME);
  }
}

export function findOptimalTrip(
  startCity: string,
  destinationCity: string | undefined,
  allCities: string[],
  transportData: Record<string, TransportOption[]>,
  durationDays: number,
  preference: TripPreference
) {
  // Normalize
  const startLower = startCity.toLowerCase();
  const destLower = destinationCity?.toLowerCase();

  // Initial State
  let beam: TripState[] = [{
    currentCity: startLower,
    day: 1,
    streak: 1,
    visited: new Set([startLower]),
    path: [startLower],
    transports: [],
    totalScore: 0
  }];


  for (let d = 1; d < durationDays; d++) {
    const nextBeam: TripState[] = [];
    const visitedStates = new Map<string, number>(); // Pruning: Key -> MinScore

    for (const state of beam) {
      // 1. STAY Option
      if (state.streak < MAX_CONSECUTIVE_DAYS) {
        const cost = BASE_STAY_COST;
        const newState: TripState = {
          currentCity: state.currentCity,
          day: state.day + 1,
          streak: state.streak + 1,
          visited: new Set(state.visited),
          path: [...state.path, state.currentCity],
          transports: [...state.transports, { mode: 'stay', cost, durationHrs: 0 }],
          totalScore: state.totalScore + cost
        };
        nextBeam.push(newState);
      }

      // 2. MOVE Options
      // Find transports FROM currentCity
      const relevantRoutes = Object.entries(transportData).filter(([k]) => k.toLowerCase().startsWith(state.currentCity + "→"));

      for (const [routeKey, options] of relevantRoutes) {
        const [_, toCityRaw] = routeKey.split("→");
        const toCity = toCityRaw.toLowerCase();

        // CYCLE PREVENTION
        if (state.visited.has(toCity)) continue;

        for (const opt of options) {

          const moveScore = calculateScore(opt, preference);
          const newState: TripState = {
            currentCity: toCity,
            day: state.day + 1,
            streak: 1, // Reset streak
            visited: new Set(state.visited).add(toCity),
            path: [...state.path, toCity],
            transports: [...state.transports, opt],
            totalScore: state.totalScore + moveScore
          };
          nextBeam.push(newState);
        }
      }
    }


    nextBeam.sort((a, b) => a.totalScore - b.totalScore);

    const uniqueBeam: TripState[] = [];
    const seen = new Set<string>();

    for (const s of nextBeam) {
      const key = `${s.currentCity}|${s.streak}`;
      const count = visitedStates.get(key) || 0;
      if (count < 2) {
        uniqueBeam.push(s);
        visitedStates.set(key, count + 1);
      }
      if (uniqueBeam.length >= BEAM_WIDTH) break;
    }

    beam = uniqueBeam;
  }

  // Final Selection
  // Filter by Destination if required
  let validResults = beam;
  if (destinationCity) {
    validResults = beam.filter(s => s.currentCity === destLower);
    // If no paths reached dest, relax constraint
    if (validResults.length === 0) {
      console.warn("Beam Search: Could not reach destination. Relaxing.");
      validResults = beam;
    }
  }

  // Return best
  if (validResults.length === 0) return null;
  validResults.sort((a, b) => a.totalScore - b.totalScore);

  const best = validResults[0];
  return { path: best.path, transports: best.transports };
}
