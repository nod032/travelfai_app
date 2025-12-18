import {
  users,
  trips,
  favorites,
  cities,
  interests,
  cityInterests,
  type User,
  type InsertUser,
  type City,
  type Interest,
  type Trip,
  type InsertTrip,
  type Favorite,
  type InsertFavorite,
  cachedRecommendations,
  type CityRecommendation,
  priceCache,
  type PriceEstimate,
  activityPrices,
  transportSchedules
} from "@shared/schema";
import { db } from "./db";
import { eq, inArray, sql } from "drizzle-orm";

import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { pool } from "./db";

const PostgresSessionStore = connectPgSimple(session);

export interface IStorage {
  getUser(id: number): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  createTrip(trip: InsertTrip): Promise<Trip>;
  getTripsByUser(userId: number): Promise<Trip[]>;
  getTrip(id: number): Promise<Trip | undefined>;
  createFavorite(favorite: InsertFavorite): Promise<Favorite>;
  getFavoritesByUser(userId: number): Promise<Favorite[]>;
  deleteFavorite(id: number): Promise<void>;
  getCities(): Promise<City[]>;
  getInterests(): Promise<Interest[]>;
  getCityInterests(cityId: number): Promise<any[]>;

  saveTrip(trip: Trip): Promise<Trip>;
  getTrips(): Promise<Trip[]>;
  getCachedCityRecommendation(key: string): Promise<CityRecommendation | undefined>;
  cacheCityRecommendation(key: string, data: CityRecommendation): Promise<void>;

  getPriceCache(city: string): Promise<PriceEstimate | undefined>;
  setPriceCache(city: string, data: PriceEstimate): Promise<void>;

  getActivityPrices(poiIds: string[]): Promise<Map<string, number>>;
  saveActivityPrices(prices: { poiId: string, price: number }[]): Promise<void>;

  getTransportNetwork(): Promise<any>;

  sessionStore: session.Store;
}

export class DatabaseStorage implements IStorage {
  sessionStore: session.Store;

  constructor() {
    this.sessionStore = new PostgresSessionStore({
      pool,
      createTableIfMissing: true,
    });
  }
  async getUser(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async createTrip(insertTrip: InsertTrip): Promise<Trip> {
    const [trip] = await db.insert(trips).values(insertTrip).returning();
    return trip;
  }

  async getTripsByUser(userId: number): Promise<Trip[]> {
    return await db.select().from(trips).where(eq(trips.userId, userId));
  }

  async getTrip(id: number): Promise<Trip | undefined> {
    const [trip] = await db.select().from(trips).where(eq(trips.id, id));
    return trip;
  }

  async createFavorite(insertFavorite: InsertFavorite): Promise<Favorite> {
    const [favorite] = await db.insert(favorites).values(insertFavorite).returning();
    return favorite;
  }

  async getFavoritesByUser(userId: number): Promise<Favorite[]> {
    return await db.select().from(favorites).where(eq(favorites.userId, userId));
  }

  async deleteFavorite(id: number): Promise<void> {
    await db.delete(favorites).where(eq(favorites.id, id));
  }

  async getCities(): Promise<City[]> {
    return await db.select().from(cities);
  }

  async getInterests(): Promise<Interest[]> {
    return await db.select().from(interests);
  }

  async getCityInterests(cityId: number): Promise<any[]> {
    return await db.select().from(cityInterests).where(eq(cityInterests.cityId, cityId));
  }

  // Persist or update a full trip
  async saveTrip(trip: Trip): Promise<Trip> {
    // Check if trip exists
    const existing = await this.getTrip(trip.id);
    if (existing) {
      const [updated] = await db
        .update(trips)
        .set(trip)
        .where(eq(trips.id, trip.id))
        .returning();
      return updated;
    } else {

      const { id, userId, name, updatedAt, createdAt, ...rest } = trip as any;

      const validUpdatedAt = updatedAt ? new Date(updatedAt) : new Date();
      const validCreatedAt = createdAt ? new Date(createdAt) : new Date();

      // Explicitly pick fields to avoid passing garbage (like "id" string) to DB
      const tripData = {
        userId: userId ?? null,
        origin: rest.origin,
        duration: rest.duration,
        budget: rest.budget,
        transportPreferences: rest.transportPreferences,
        interests: rest.interests,
        departureDate: rest.departureDate,
        tripDays: rest.tripDays,
        totalCost: rest.totalCost,
        totalTravelTime: rest.totalTravelTime,
        remainingBudget: rest.remainingBudget,
        name: name,
        updatedAt: validUpdatedAt,
        createdAt: validCreatedAt
      };

      // If ID is a number and exists, try to update
      if (typeof id === 'number' && id > 0) {
        const existing = await this.getTrip(id);
        if (existing) {
          const [updated] = await db
            .update(trips)
            .set(tripData)
            .where(eq(trips.id, id))
            .returning();
          return updated;
        }
      }

      // Otherwise insert new
      const [inserted] = await db.insert(trips).values(tripData).returning();
      return inserted;
    }
  }

  async getTrips(): Promise<Trip[]> {
    return await db.select().from(trips).orderBy(trips.createdAt);
  }

  async getCachedCityRecommendation(key: string): Promise<CityRecommendation | undefined> {
    const [entry] = await db
      .select()
      .from(cachedRecommendations)
      .where(eq(cachedRecommendations.cacheKey, key));

    if (entry) {
      return entry.data as CityRecommendation;
    }
    return undefined;
  }

  async cacheCityRecommendation(key: string, data: CityRecommendation): Promise<void> {
    await db.insert(cachedRecommendations).values({
      cacheKey: key,
      data: data as any // json field
    });
  }

  async getPriceCache(city: string): Promise<PriceEstimate | undefined> {
    const [entry] = await db
      .select()
      .from(priceCache)
      .where(eq(priceCache.city, city.toLowerCase()));

    if (entry) {
      return entry.data as PriceEstimate;
    }
    return undefined;
  }

  async setPriceCache(city: string, data: PriceEstimate): Promise<void> {
    // Upsert logic: if city exists, update; else insert.
    // Drizzle doesn't have native upsert in all drivers easily, but we can try insert on conflict do update.
    // Or simple check-then-act since race conditions are rare here.

    // Postgres specific upsert:
    await db
      .insert(priceCache)
      .values({
        city: city.toLowerCase(),
        data: data as any,
        updatedAt: new Date()
      })
      .onConflictDoUpdate({
        target: priceCache.city,
        set: {
          data: data as any,
          updatedAt: new Date()
        }
      });
  }

  async getActivityPrices(poiIds: string[]): Promise<Map<string, number>> {
    if (poiIds.length === 0) return new Map();

    const results = await db
      .select()
      .from(activityPrices)
      .where(inArray(activityPrices.poiId, poiIds));

    const map = new Map<string, number>();
    results.forEach(row => {
      map.set(row.poiId, row.price);
    });
    return map;
  }

  async saveActivityPrices(prices: { poiId: string, price: number }[]): Promise<void> {
    if (prices.length === 0) return;

    await db.insert(activityPrices)
      .values(prices.map(p => ({
        poiId: p.poiId,
        price: p.price,
        updatedAt: new Date()
      })))
      .onConflictDoUpdate({
        target: activityPrices.poiId,
        set: {
          price: sql`excluded.price`,
          updatedAt: new Date()
        }
      });
  }

  async getTransportNetwork(): Promise<any> {
    // 1. Fetch cities for mapping IDs -> Names
    const allCities = await this.getCities();
    const cityMap = new Map<number, string>();
    allCities.forEach(c => cityMap.set(c.id, c.name));

    // 2. Fetch all schedules
    // In strict production, we wouldn't fetch ALL. But for < 50k rows this is fastest way to build graph.
    const schedules = await db.select().from(transportSchedules); // need import

    // 3. Format as "Paris→London": [Options]
    const network: Record<string, any[]> = {};

    for (const s of schedules) {
      const fromName = cityMap.get(s.originCityId);
      const toName = cityMap.get(s.destCityId);

      if (!fromName || !toName) continue;

      const key = `${fromName}→${toName}`; // Case sensitive in map, but logic handles normalization

      if (!network[key]) network[key] = [];

      network[key].push({
        mode: s.mode,
        carrier: s.carrier,
        durationHrs: s.durationMins / 60,
        cost: s.priceEur,
        departureTime: s.departureTime,
        daysOfWeek: s.daysOfWeek
      });
    }

    return network;
  }
}

export const storage = new DatabaseStorage();

