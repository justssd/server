import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { makeJWT, validateJWT } from "./auth.js";

beforeEach(() => {
    vi.useFakeTimers();
})

afterEach(() => {
    vi.useRealTimers();
})

describe("JWT Validation", () => {
    const correct_secret = "mySecretKey";
    const wrong_secret = "wrongSecretKey"
    const token1 = makeJWT("123", 10, correct_secret);

    it('should return sub if validated', () => {
        expect(validateJWT(token1, correct_secret)).toBe("123");
    });

    it('should throw error if cannot validate', () => {
        expect(() => { validateJWT(token1, wrong_secret) }).toThrowError("invalid signature");
    });

    it('should throw error after token has expired', () => {
        const token2 = makeJWT("1234", 5, correct_secret);
        vi.advanceTimersByTime(6001);
        expect(() => { validateJWT(token2, correct_secret) }).toThrowError();
    });
})