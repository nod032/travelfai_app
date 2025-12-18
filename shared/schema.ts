// shared/schema.ts

import { pgTable, text, serial, integer, json, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const session = pgTable("session", {
  sid: text("sid").primaryKey(),
  sess: json("sess").notNull(),
  expire: timestamp("expire", { precision: 6 }).notNull(),
});

export const cities = pgTable("cities", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  country: text("country").notNull(),
  description: text("description"),
  imageUrl: text("image_url"),
  latitude: text("latitude"),
  longitude: text("longitude"),
});

export const interests = pgTable("interests", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  category: text("category"),
});

export const cityInterests = pgTable("city_interests", {
  id: serial("id").primaryKey(),
  cityId: integer("city_id").references(() => cities.id),
  interestId: integer("interest_id").references(() => interests.id),
  relevanceScore: integer("relevance_score"),
});

export const userInterests = pgTable("user_interests", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id),
  interestId: integer("interest_id").references(() => interests.id),
});

export const trips = pgTable("trips", {
  id: serial("id").primaryKey(),
  userId: integer("user_id"),
  origin: text("origin").notNull(),
  duration: integer("duration").notNull(),
  budget: integer("budget").notNull(),
  transportPreferences: json("transport_preferences").$type<string[]>().notNull(),
  interests: json("interests").$type<string[]>().notNull(),
  departureDate: text("departure_date").notNull(),
  tripDays: json("trip_days").$type<TripDay[]>().notNull(),
  totalCost: integer("total_cost").notNull(),
  totalTravelTime: integer("total_travel_time").notNull(),
  remainingBudget: integer("remaining_budget").notNull(),
  name: text("name"),
  updatedAt: timestamp("updated_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const favorites = pgTable("favorites", {
  id: serial("id").primaryKey(),
  userId: integer("user_id"),
  itemType: text("item_type").notNull(),
  itemId: text("item_id").notNull(),
  itemData: json("item_data").notNull(),
});

export const cachedRecommendations = pgTable("cached_recommendations", {
  id: serial("id").primaryKey(),
  cacheKey: text("cache_key").notNull().unique(),
  data: json("data").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const priceCache = pgTable("price_cache", {
  id: serial("id").primaryKey(),
  city: text("city").notNull().unique(), // Key: City name (normalized)
  data: json("data").notNull(), // { accommodation: number, food: number, currency: string }
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const activityPrices = pgTable("activity_prices", {
  id: serial("id").primaryKey(),
  poiId: text("poi_id").notNull().unique(), // Key: POI ID from JSON
  price: integer("price").notNull(), // In EUR
  currency: text("currency").default("EUR"),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const transportSchedules = pgTable("transport_schedules", {
  id: serial("id").primaryKey(),
  originCityId: integer("origin_city_id").notNull(), // References city id ideally, but for now we might use name. Let's use ID or string. The `cities` table has ID. 
  // Wait, `cities` table exists.
  destCityId: integer("dest_city_id").notNull(),
  mode: text("mode").notNull(), // flight, train, bus
  carrier: text("carrier"), // "Lufthansa", "DB", etc.
  departureTime: text("departure_time").notNull(), // HH:mm
  durationMins: integer("duration_mins").notNull(),
  priceEur: integer("price_eur").notNull(),
  daysOfWeek: json("days_of_week").$type<number[]>().notNull(), // [1, 3, 5] = Mon, Wed, Fri
});

// ---- Domain types ----

export interface TransportOption {
  mode: string;
  durationHrs: number;
  cost: number;
  departureTime?: string;
  arrivalTime?: string;
}

export interface Poi {
  id: string;
  name: string;
  category: string;
  popularityScore: number;
  description?: string;
  duration?: number;
}

export interface TripDay {
  day: number;
  city: string;
  date: string;
  transport?: {
    from: string;
    to: string;
    option: TransportOption;
  };
  activities: Array<{
    id: string;
    name: string;
    category: string;
    time: string;
    duration?: number;
    price?: number;
    currency?: string;
  }>;
  dailyCost: number;
}



export interface TripResponse {
  tripDays: TripDay[];
  totalCost: number;
  totalTravelTime: number;
  remainingBudget: number;
}

export interface CityRecommendation {
  cityName: string;
  recommendations: string;
  highlights: string[];
}

// ---- Zod schemas for request/response ----

export const cityRecommendationSchema = z.object({
  cityName: z.string(),
  recommendations: z.string(),
  highlights: z.array(z.string()),
});

export const cityRecommendationRequestSchema = z.object({
  cityName: z.string(),
  userInterests: z.array(z.string()),
  budget: z.number(),
  duration: z.number(),
});

export const priceEstimateSchema = z.object({
  accommodation: z.number(),
  food: z.number(),
  currency: z.string(),
});
export type PriceEstimate = z.infer<typeof priceEstimateSchema>;

export const tripRequestSchema = z.object({
  origin: z.string().min(1, "Origin city is required"),
  destination: z.string().optional(),
  durationDays: z.number().min(1).max(30),
  maxBudget: z.number().min(100),
  transportPreference: z
    .array(z.string())
    .optional(), // Now optional
  interests: z.array(z.string()).optional(), // Now optional
  departureDate: z.string().min(1, "Departure date is required"),
  preference: z.enum(["fastest", "cheapest", "balanced"]).optional(), // Now optional
});

export type TripRequest = z.infer<typeof tripRequestSchema>;

// ---- Drizzle-Zod insert schemas ----

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export const insertCitySchema = createInsertSchema(cities).omit({ id: true });
export const insertInterestSchema = createInsertSchema(interests).omit({ id: true });
export const insertTripSchema = createInsertSchema(trips).omit({
  id: true,
  createdAt: true,
});
export const insertFavoriteSchema = createInsertSchema(favorites).omit({
  id: true,
});

// ---- Type helpers ----

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type City = typeof cities.$inferSelect;
export type InsertCity = z.infer<typeof insertCitySchema>;
export type Interest = typeof interests.$inferSelect;
export type InsertInterest = z.infer<typeof insertInterestSchema>;
export type Trip = typeof trips.$inferSelect;
export type InsertTrip = z.infer<typeof insertTripSchema>;
export type Favorite = typeof favorites.$inferSelect;
export type InsertFavorite = z.infer<typeof insertFavoriteSchema>;

// ---- SavedTrip (persisted itinerary) ----

export const savedTripSchema = z.object({
  id: z.union([z.string(), z.number()]),
  name: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  tripDays: z.array(
    z.object({
      day: z.number(),
      city: z.string(),
      date: z.string(),
      transport: z
        .object({
          from: z.string(),
          to: z.string(),
          option: z.object({
            mode: z.string(),
            durationHrs: z.number(),
            cost: z.number(),
            departureTime: z.string().optional(),
            arrivalTime: z.string().optional(),
          }),
        })
        .optional(),
      activities: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          category: z.string(),
          time: z.string(),
          duration: z.number().optional(),
          price: z.number().optional(),
          currency: z.string().optional(),
        })
      ),
      dailyCost: z.number(),
    })
  ),
  totalCost: z.number(),
  totalTravelTime: z.number(),
  remainingBudget: z.number(),
});

export type SavedTrip = z.infer<typeof savedTripSchema>;
