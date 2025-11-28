import express, { NextFunction } from 'express';
import { z } from 'zod';
import { config } from './config.js';
import { BadRequestError, UnauthorizedError, ForbiddenError, NotFoundError } from './error.js';

import postgres from "postgres";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { drizzle } from "drizzle-orm/postgres-js";

import { createUser, deleteAllUsers, createChirp, getChirps, getUser, NewUser } from "./db/queries/users.js";
import { hashPassword, checkPasswordHash, makeJWT, validateJWT, getBearerToken, makeRefreshToken } from './auth.js';

const migrationClient = postgres(config.db.url, { max: 1 });
console.log("Running migrations...");
try {
  await migrate(drizzle(migrationClient), config.db.migrationConfig);
  console.log("Migrations completed successfully!");
} catch (err) {
  console.error("Migrations failed:", err);
  process.exit(1);
}

const PORT = 8080;

const app = express();

app.use(express.json({ strict: false }));
app.use(logNonOKResponses);
app.use('/app', incrementFileServerHits);
app.use('/app', express.static('./src/app'));

// Start the server and log the URL using callback function
app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});

const ChirpSchema = z.object({
  body: z.string('Chirp body must be a string').max(140, 'Chirp is too long. Max length is 140'),
});

app.get('/api/chirps/:chirpId', async (req, res, next) => {
  try {
    const result = await getChirps(req.params.chirpId);
    res.status(200).json(result);
  }
  catch (err: unknown) {
    next(err instanceof Error ? err : new Error(String(err)));
  }
});

app.get('/api/chirps', async (_req: express.Request, res: express.Response, next: NextFunction): Promise<void> => {
  try {
    const result = await getChirps();
    res.status(200).json(result);
  }
  catch (err: unknown) {
    next(err instanceof Error ? err : new Error(String(err)));
  }
});

app.post('/api/chirps', async (req: express.Request, res: express.Response, next: NextFunction): Promise<void> => {
  if (!req.is('application/json')) {
    res.status(415).json({ error: 'Content-Type must be application/json' });
    return;
  }

  const chirp = ChirpSchema.safeParse(req.body);
  if (!chirp.success) {
    throw new BadRequestError(chirp.error.issues.map(issue => issue.message).join(', '));
  }

  const token = getBearerToken(req);
  const userId = validateJWT(token, config.auth.secret);

  const profaneWords = new Set(['kerfuffle', 'sharbert', 'fornax']);
  let cleanedChirp: string = chirp.data.body.split(' ').map(
    (word) => {
      return profaneWords.has(word.toLowerCase()) ? "****" : word;
    }
  ).join(" ");

  try {
    const result = await createChirp({
      body: cleanedChirp,
      userId: userId,
    });
    res.status(201).json(result);
  }
  catch (err: unknown) {
    next(err instanceof Error ? err : new Error(String(err)));
  }
});

const UserSchema = z.object({
  email: z.email('Invalid email address'),
  password: z.string(),
});

type UserResponse = Omit<NewUser, 'hashedPassword'>;

app.post('/api/login', async (req, res, next) => {
  if (!req.is('application/json')) {
    res.status(415).json({ error: 'Content-Type must be application/json' });
    return;
  }

  const user = UserSchema.safeParse(req.body);
  if (!user.success) {
    throw new BadRequestError(user.error.issues[0].message);
  }

  try {
    const result = await getUser(user.data.email);
    if (!result || !(await checkPasswordHash(user.data.password, result.hashedPassword))) {
      res.status(401).send('incorrect email or password');
      return;
    }
    const access_token = makeJWT(result.id, 3600, config.auth.secret);
    const refresh_token = makeRefreshToken();
    const response = { ...result, access_token, refresh_token };
    res.status(200).send(response);
  }
  catch (err) {
    next(err instanceof Error ? err : new Error(String(err)));
  }
})

app.post('/api/users', async (req: express.Request, res: express.Response, next: NextFunction): Promise<void> => {
  if (!req.is('application/json')) {
    res.status(415).json({ error: 'Content-Type must be application/json' });
    return;
  }

  const user = UserSchema.safeParse(req.body);
  if (!user.success) {
    throw new BadRequestError(user.error.issues[0].message);
  }

  try {
    const result = await createUser({
      email: user.data.email,
      hashedPassword: await hashPassword(user.data.password),
    });
    res.status(201).json(result as UserResponse);
  }
  catch (err) {
    next(err instanceof Error ? err : new Error(String(err)));
  }
});

// Middleware to log non-200 responses

// Health check endpoint
app.get('/api/healthz', (_req: express.Request, res: express.Response): void => {
  res.set('Content-Type', 'text/plain; charset=utf-8');
  res.send('OK');
});

// Metrics endpoint
app.get('/admin/metrics', (_req: express.Request, res: express.Response): void => {
  res.set('Content-Type', 'text/html; charset=utf-8');
  res.send(`
		<html>
			<body>
				<h1>Welcome, Chirpy Admin</h1>
				<p>Chirpy has been visited ${config.fileserverHits} times!</p>
			</body>
		</html>
	`);
});

// Reset metrics endpoint
app.post('/admin/reset', async (_req: express.Request, res: express.Response, next: NextFunction): Promise<void> => {
  config.fileserverHits = 0;
  if (process.env.PLATFORM !== 'dev') {
    res.status(403).end('Hits reset to 0');
    return;
  }
  try {
    const result = await deleteAllUsers();
    res.status(200).json(result);
  }
  catch (err) {
    next(err instanceof Error ? err : new Error(String(err)));
  }
});


function logNonOKResponses(req: express.Request, res: express.Response, next: NextFunction): void {
  res.on('finish', () => {
    if (res.statusCode !== 200) {
      console.log(`[NON-OK] ${req.method} ${req.originalUrl} - Status: ${res.statusCode}`);
    }
  });
  next();
}

// File server endpoint with hit counter
function incrementFileServerHits(_req: express.Request, _res: express.Response, next: NextFunction): void {
  config.fileserverHits += 1;
  next();
}

function errorHandler(err: Error, _req: express.Request, res: express.Response, _next: NextFunction) {
  console.error(err);
  if (err instanceof BadRequestError) {
    res.status(400).json({ error: err.message });
  }
  else if (err instanceof UnauthorizedError) {
    res.status(401).json({ error: err.message });
  }
  else if (err instanceof ForbiddenError) {
    res.status(402).json({ error: err.message });
  }
  else if (err instanceof NotFoundError) {
    res.status(404).json({ error: err.message });
  }
  else {
    res.status(500).json({ error: 'Something went wrong on our end' });
  }
}

app.use(errorHandler);
