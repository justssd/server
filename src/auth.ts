import * as argon2 from "argon2";
import express from "express";
import jwt from "jsonwebtoken";
import { UnauthorizedError } from "./error.js";
import { randomBytes } from "crypto";

export async function hashPassword(password: string): Promise<string> {
    const hash = await argon2.hash(password);
    return hash;
}

export async function checkPasswordHash(password: string, hash: string): Promise<boolean> {
    const match = await argon2.verify(hash, password);
    return match;
}

type Payload = Pick<jwt.JwtPayload, "iss" | "sub" | "iat" | "exp">;


export function makeJWT(userID: string, expiresIn: number, secret: string): string {
    const iat = Math.floor(Date.now() / 1000);
    const payload: Payload = {
        iss: "chirpy",
        sub: userID,
        iat: iat,
        exp: iat + expiresIn,
    };
    return jwt.sign(payload, secret);
}

export function validateJWT(token: string, secret: string) {
    const payload = jwt.verify(token, secret);
    if (typeof payload === 'string' || !payload.sub) {
        throw new Error('Invalid token payload');
    }
    return payload.sub;
}

export function getBearerToken(req: express.Request) {
    const token = req.get('authorization');
    if (!token) {
        throw new UnauthorizedError('Missing authorization header');
    }
    return token.split(' ')[1];
}

export function makeRefreshToken() {
    return randomBytes(256).toString('hex');
}

