import type { NextFunction, Request, Response } from 'express';
import { and, eq, gt } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { auditLogs, profiles, userRoles, userSessions } from '../db/schema.ts';
import { generateOpaqueToken, hashToken } from './crypto.ts';

export type UserRole = 'citizen' | 'officer' | 'commissioner';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  mobile: string;
  address: string;
  city: string;
  areaColony: string;
  language: 'en' | 'hi' | 'hinglish';
  departmentId: number | null;
  avatarUrl: string;
  onboardingDone: boolean;
  role: UserRole;
  authMethod: 'firebase' | 'session';
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

export const SESSION_COOKIE_NAME = 'car_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    result[key] = decodeURIComponent(val);
  }
  return result;
}

export function setSessionCookie(res: Response, rawToken: string): void {
  const secure = process.env['NODE_ENV'] === 'production' || true;
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}; HttpOnly; Path=/; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}; SameSite=None${secure ? '; Secure' : ''}; Partitioned`,
  );
}

export function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=None; Secure; Partitioned`,
  );
}

export async function createUserSession(userId: number): Promise<string> {
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(userSessions).values({ userId, tokenHash, expiresAt });
  return rawToken;
}

export async function revokeSessionToken(rawToken: string): Promise<void> {
  const tokenHash = hashToken(rawToken);
  await db.delete(userSessions).where(eq(userSessions.tokenHash, tokenHash));
}

export async function loadAuthenticatedUser(
  userId: number,
  authMethod: 'firebase' | 'session',
): Promise<AuthenticatedUser | null> {
  const [row] = await db
    .select({
      id: profiles.id,
      uid: profiles.uid,
      email: profiles.email,
      fullName: profiles.fullName,
      mobile: profiles.mobile,
      address: profiles.address,
      city: profiles.city,
      areaColony: profiles.areaColony,
      language: profiles.language,
      departmentId: profiles.departmentId,
      avatarUrl: profiles.avatarUrl,
      onboardingDone: profiles.onboardingDone,
      role: userRoles.role,
    })
    .from(profiles)
    .leftJoin(userRoles, eq(userRoles.userId, profiles.id))
    .where(eq(profiles.id, userId))
    .limit(1);

  if (!row) return null;

  const role: UserRole =
    row.role === 'commissioner' || row.role === 'officer' ? row.role : 'citizen';
  const language: 'en' | 'hi' | 'hinglish' =
    row.language === 'hi' || row.language === 'hinglish' ? row.language : 'en';

  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    fullName: row.fullName,
    mobile: row.mobile,
    address: row.address,
    city: row.city,
    areaColony: row.areaColony,
    language,
    departmentId: row.departmentId,
    avatarUrl: row.avatarUrl,
    onboardingDone: row.onboardingDone,
    role,
    authMethod,
  };
}

export async function resolveUserFromRequest(
  req: Request,
): Promise<AuthenticatedUser | null> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      // First check custom opaque session token (64 hex chars)
      if (/^[a-f0-9]{64}$/i.test(token)) {
        const tokenHash = hashToken(token);
        const [session] = await db
          .select()
          .from(userSessions)
          .where(
            and(
              eq(userSessions.tokenHash, tokenHash),
              gt(userSessions.expiresAt, new Date()),
            ),
          )
          .limit(1);
        if (session) {
          return loadAuthenticatedUser(session.userId, 'session');
        }
      } else {
        // Otherwise verify Firebase ID token cryptographically
        try {
          const decoded = await adminAuth.verifyIdToken(token);
          const email = (decoded.email ?? '').toLowerCase();
          if (!email) return null;

          const existing = await db
            .select()
            .from(profiles)
            .where(eq(profiles.uid, decoded.uid))
            .limit(1);

          if (existing[0]) {
            return loadAuthenticatedUser(existing[0].id, 'firebase');
          }

          // Check by email to link existing account safely
          const byEmail = await db
            .select()
            .from(profiles)
            .where(eq(profiles.email, email))
            .limit(1);

          if (byEmail[0]) {
            return loadAuthenticatedUser(byEmail[0].id, 'firebase');
          }

          // Auto-provision Citizen profile (never elevated role)
          const [created] = await db
            .insert(profiles)
            .values({
              uid: decoded.uid,
              email,
              fullName: decoded.name ?? email.split('@')[0] ?? 'Citizen',
              avatarUrl: decoded.picture ?? '',
              city: 'New Delhi',
              language: 'en',
            })
            .returning();

          if (created) {
            await db
              .insert(userRoles)
              .values({ userId: created.id, role: 'citizen' })
              .onConflictDoNothing();
            return loadAuthenticatedUser(created.id, 'firebase');
          }
        } catch {
          return null;
        }
      }
    }
  }

  // Fallback to HttpOnly session cookie
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken && /^[a-f0-9]{64}$/i.test(cookieToken)) {
    const tokenHash = hashToken(cookieToken);
    const [session] = await db
      .select()
      .from(userSessions)
      .where(
        and(
          eq(userSessions.tokenHash, tokenHash),
          gt(userSessions.expiresAt, new Date()),
        ),
      )
      .limit(1);
    if (session) {
      return loadAuthenticatedUser(session.userId, 'session');
    }
  }

  return null;
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = await resolveUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }

    // Basic CSRF check for cookie-authenticated mutations
    const isMutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
    const hasBearer = Boolean(req.headers.authorization?.startsWith('Bearer '));
    if (isMutating && !hasBearer) {
      const xrw = req.headers['x-requested-with'];
      const origin = req.headers.origin;
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      const originMatches =
        typeof origin === 'string' && typeof host === 'string' && origin.includes(host);
      if (xrw !== 'XMLHttpRequest' && !originMatches) {
        res.status(403).json({ error: 'Cross-origin mutation blocked.' });
        return;
      }
    }

    req.authUser = user;
    next();
  } catch (err) {
    console.error('Auth middleware error:', err);
    res.status(401).json({ error: 'Authentication check failed.' });
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({
        error: 'Access denied. You do not have authorization for this municipal action.',
      });
      return;
    }
    next();
  };
}

export async function logAuditEvent(params: {
  actorId?: number | null;
  actorRole?: string;
  action: string;
  targetType: string;
  targetId: string | number;
  details?: Record<string, unknown>;
}): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      actorId: params.actorId ?? null,
      actorRole: params.actorRole ?? 'system',
      action: params.action,
      targetType: params.targetType,
      targetId: String(params.targetId),
      detailsJson: JSON.stringify(params.details ?? {}),
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}
