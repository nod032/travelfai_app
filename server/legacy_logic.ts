
export interface TripPath {
    path: string[];
    transports: any[];
}

/**
 * Finds accessible cities from current location within remaining time/budget
 */
function findCandidateCities(
    currentCity: string,
    availableCities: any[],
    transportData: any,
    visited: Set<string>,
    settings: { maxBudget: number, remainingDays: number }
) {
    return availableCities.filter(city => {
        if (visited.has(city.name)) return false;
        // Check if transport exists
        const transport = transportData[currentCity.toLowerCase()]?.[city.name.toLowerCase()] || transportData[currentCity]?.[city.name];
        if (!transport) return false;

        // Check budget/time
        const cheapest = transport.sort((a: any, b: any) => a.cost - b.cost)[0];
        return cheapest.cost <= settings.maxBudget && cheapest.durationHrs < 12;
    });
}

function scoreCities(
    candidates: any[],
    interests: string[],
    trendingThemes: any
) {
    return candidates.map(city => {
        let score = 0;
        // Interest Match (Mock scoring based on description/tags if available, else random boost)
        // In original code this was likely more complex. For now, we prioritize popularity + random.
        score += (city.popularity || 50);

        // Trending Boost
        if (trendingThemes[city.name]) score += 20;

        return { city, score };
    }).sort((a, b) => b.score - a.score);
}

export async function generateLegacyTrip(
    request: any,
    transportData: any,
    citiesData: any,
    trendingThemes: any
): Promise<TripPath> { // Returns TripPath
    const { origin, durationDays, maxBudget, interests, departureDate } = request;
    const tripDays: any[] = [];
    const visited = new Set<string>();
    let currentCity = origin;
    let remainingBudget = maxBudget;
    let totalTravelTime = 0;

    visited.add(origin);

    // Day 1: Origin
    tripDays.push({
        day: 1,
        city: origin,
        transport: undefined
    });

    let currentDay = 2; // Start planning from Day 2 movement
    let daysInCurrentCity = 1;

    while (currentDay <= durationDays) {
        // Pacing Logic: 
        let forceStay = (daysInCurrentCity < 2 && durationDays > 3);
        let forceMove = (daysInCurrentCity >= 6); // Max 6 days, then force move

        let nextCity = null;
        let transportOpt = null;

        if (!forceStay) {
            // Find candidates from currentCity
            // If forceMove is true, we should check VISITED cities too if needed?
            // Or at least allow revisiting if we are stuck.

            let candidates = findCandidateCities(currentCity, citiesData, transportData, visited, { maxBudget: remainingBudget, remainingDays: durationDays - currentDay });

            // Fallback: If no NEW cities found, allow revisiting OLD cities (excluding immediately current one, though neighbor check handles that)
            // But usually we don't want to ping-pong A-B-A-B. 
            // Better fallback: If stuck, try revisiting ANY reachable city not current.
            if (candidates.length === 0 && forceMove) {
                candidates = findCandidateCities(currentCity, citiesData, transportData, new Set([currentCity]), { maxBudget: remainingBudget, remainingDays: durationDays - currentDay });
            }

            const scored = scoreCities(candidates, interests || [], trendingThemes);

            if (scored.length > 0) {
                nextCity = scored[0].city.name;
                const opts = transportData[currentCity.toLowerCase()]?.[nextCity.toLowerCase()] ||
                    transportData[currentCity]?.[nextCity] || [];
                transportOpt = opts.sort((a: any, b: any) => a.cost - b.cost)[0];
            }
        }

        if (nextCity && transportOpt) {
            remainingBudget -= transportOpt.cost;
            totalTravelTime += transportOpt.durationHrs;
            visited.add(nextCity);

            tripDays.push({
                city: nextCity,
                transport: {
                    from: currentCity,
                    to: nextCity,
                    option: transportOpt
                }
            });
            currentCity = nextCity;
            daysInCurrentCity = 1; // Reset counter
        } else {
            // Stay in current city
            tripDays.push({
                city: currentCity,
                transport: {
                    from: currentCity,
                    to: currentCity,
                    option: { mode: 'stay', cost: 0, durationHrs: 0 }
                }
            });
            daysInCurrentCity++;
        }
        currentDay++;
    }

    const path = tripDays.map(t => t.city);
    const transports = tripDays.slice(1).map(t => t.transport ? t.transport.option : { mode: 'stay', cost: 0, durationHrs: 0 });

    return { path, transports };
}
