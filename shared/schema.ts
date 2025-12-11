// shared/schema.ts

import { pgTable, text, serial, integer, json, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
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
  }>;
  dailyCost: number;
}

export interface TripRequest {
  origin: string;
  destination?: string;
  durationDays: number;
  maxBudget: number;
  transportPreference: string[];
  interests: string[];
  departureDate: string;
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

export const tripRequestSchema = z.object({
  origin: z.string().min(1, "Origin city is required"),
  destination: z.string().optional(),
  durationDays: z.number().min(1).max(30),
  maxBudget: z.number().min(100),
  transportPreference: z
    .array(z.string())
    .min(1, "Select at least one transport option"),
  interests: z.array(z.string()).min(1, "Select at least one interest"),
  departureDate: z.string().min(1, "Departure date is required"),
});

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
