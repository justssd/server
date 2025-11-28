import { db } from "../index.js";
import { NewChirp, NewUser, chirps, users } from "../schema.js";
import { eq } from "drizzle-orm";

export type { NewChirp, NewUser };

export async function createUser(user: NewUser) {
    const [result] = await db
        .insert(users)
        .values(user)
        .onConflictDoNothing()
        .returning();
    return result;
}

export async function createChirp(chirp: NewChirp) {
    const [result] = await db
        .insert(chirps)
        .values(chirp)
        .onConflictDoNothing()
        .returning();
    return result;
}

export async function getUser(email: string) {
    const [result] = await db
        .select()
        .from(users)
        .where(eq(users.email, email));
    return result;
}

export async function getChirps(chirpId?: string)  {
    if (chirpId === undefined || chirpId === null) {
        const result = await db
            .select()
            .from(chirps);
        return result;
    }
    const [result] = await db
        .select()
        .from(chirps)
        .where(eq(chirps.id, chirpId));
    return result;
}

export async function deleteAllUsers() {
    const [result] = await db.delete(users);
    return result;
}