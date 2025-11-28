import { db } from "../index.js"
import { refreshTokens, NewRefreshToken } from "../schema.js"

export async function addRefreshToken(refreshToken: NewRefreshToken) {
    const [result] = await db
        .insert(refreshTokens)
        .values(refreshToken)
        .onConflictDoNothing()
        .returning();
    return result;
}
