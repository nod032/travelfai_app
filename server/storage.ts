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
  type InsertFavorite
} from "@shared/schema";
import { db } from "./db";
import { eq } from "drizzle-orm";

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

  // newly added:
  saveTrip(trip: Trip): Promise<Trip>;
  getTrips(): Promise<Trip[]>;
}

export class DatabaseStorage implements IStorage {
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
      // Note: reusing ID for insert suggests it was generated client-side or is being forced?
      // Typically for new items we omit ID. But the interface assumes it's a full Trip object.
      // We'll treat 'save' as 'upsert' logic essentially.
      // However, Drizzle serial columns shouldn't be manually inserted usually unless needed.
      // Given the MemStorage implementation: "If idx >= 0 ... else unshift".
      // We will try to insert, but omit ID if it's new/0/undefined to let DB handle it?
      // BUT, the input type is `Trip` which has `id` as number.
      // If the ID is a placeholder from client, we might have issues.
      // Let's assume for 'saveTrip' we are updating an existing one or inserting a new one properly.
      // Actually, looking at routes.ts: `app.post("/api/trips", ... storage.saveTrip(req.body))`
      // req.body might not have an ID if it's new.
      // The schema `savedTripSchema` has an ID that can be string or number.
      // The DB schema `trips` has `id: serial`.
      // Let's safe-guard: if ID is present and valid, update. If not found or invalid, insert.

      // Just insert it for now if not found, stripping ID if creating new to let Serial work?
      // Type `Trip` requires `id`.
      // Let's try standard upset if possible, or simple insert.
      // The safest implementation for `saveTrip` given it comes from `POST /api/trips`:

      const { id, userId, ...rest } = trip;
      // We'll trust the caller; if they're saving a trip, they might want a new one.
      // But wait, MemStorage `saveTrip` updates if ID matches.
      // We'll try update first.

      const [inserted] = await db.insert(trips).values({
        ...rest,
        userId: userId ?? null, // handle possible undefined
      }).returning();
      return inserted;
    }
  }

  async getTrips(): Promise<Trip[]> {
    return await db.select().from(trips).orderBy(trips.createdAt);
  }
}

export const storage = new DatabaseStorage();

