import express, { type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { and, count, desc, eq, gte, ilike, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import * as dotenv from 'dotenv';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';

import { db } from './src/db/index.ts';
import {
  aiClassifications,
  auditLogs,
  chatbotKnowledge,
  complaintAssignments,
  complaintImages,
  complaintMessages,
  complaints,
  complaintStatusHistory,
  departments,
  emergencyAlerts,
  municipalAreas,
  notifications,
  passwordResets,
  profiles,
  staffInvites,
  userRoles,
} from './src/db/schema.ts';
import {
  clearSessionCookie,
  createUserSession,
  loadAuthenticatedUser,
  logAuditEvent,
  parseCookies,
  requireAuth,
  requireRole,
  resolveUserFromRequest,
  revokeSessionToken,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  type AuthRequest,
} from './src/server/auth.ts';
import {
  generateInviteCode,
  generateOpaqueToken,
  generateTicketId,
  hashPassword,
  hashToken,
  verifyPassword,
} from './src/server/crypto.ts';
import { addSseClient, broadcastEvent, removeSseClient } from './src/server/events.ts';
import {
  runAnalyticsAgent,
  runChatbotAssistant,
  runCombinedIntakeTriage,
  runCommunicationDraftAgent,
  runResolutionMonitoringAgent,
} from './src/server/gemini.ts';
import {
  COMPLAINT_STATUSES,
  ensureBaseReferenceData,
  OFFICIAL_CATEGORIES,
} from './src/server/seed-data.ts';

dotenv.config();

const app = express();
app.set('trust proxy', 1);

app.use(express.json({ limit: '6mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Security response headers (iframe-safe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Try again shortly.' },
});

const aiLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 45,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'AI assistant rate limit reached. Please wait a moment.' },
});

app.use('/api/', apiLimiter);

// Safe attachment validator
const ALLOWED_ATTACHMENT_RE =
  /^data:(image\/(png|jpeg|jpg|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/;

function sanitizeAttachment(dataUrl: string | undefined | null): string | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  if (dataUrl.length > 2_600_000) return null; // ~1.9MB binary max
  if (!ALLOWED_ATTACHMENT_RE.test(dataUrl)) return null;
  return dataUrl;
}

// Helper: lazy reference data bootstrap on API requests
async function withSeededDb(): Promise<void> {
  await ensureBaseReferenceData();
}

// Helper: infer department ID from a staff member's name prefix/keywords (e.g. "Water Commissioner", "Fire Officer")
const DEPARTMENT_NAME_KEYWORDS: Array<{ code: string; keywords: string[] }> = [
  { code: 'WATER', keywords: ['water', 'jal', 'pani', 'pipeline', 'leak', 'जल', 'पानी'] },
  { code: 'FIRE', keywords: ['fire', 'agni', 'damkal', 'hydrant', 'अग्नि', 'आग', 'दमकल'] },
  { code: 'ELEC', keywords: ['electricity', 'electric', 'bijli', 'power', 'transformer', 'wire', 'विद्युत', 'बिजली'] },
  { code: 'LIGHT', keywords: ['streetlight', 'street light', 'lighting', 'lamp', 'light', 'स्ट्रीट लाइट', 'प्रकाश'] },
  { code: 'ROADS', keywords: ['road', 'pothole', 'pwd', 'sadak', 'highway', 'सड़क'] },
  { code: 'SWM', keywords: ['garbage', 'waste', 'kachra', 'swm', 'trash', 'कचरा'] },
  { code: 'DRAIN', keywords: ['drain', 'drainage', 'sewer', 'sewage', 'nali', 'नाली', 'सीवर'] },
  { code: 'SAN', keywords: ['sanitation', 'swachh', 'clean', 'health', 'toilet', 'स्वच्छता', 'स्वास्थ्य'] },
  { code: 'PROP', keywords: ['property', 'park', 'building', 'संपत्ति', 'उद्यान'] },
];

function inferDepartmentIdFromName(
  fullName: string,
  allDepts: Array<{ id: number; code: string }>,
): number | null {
  const normalized = fullName.trim().toLowerCase();
  if (!normalized) return null;
  for (const entry of DEPARTMENT_NAME_KEYWORDS) {
    const matched = entry.keywords.some((kw) => {
      if (/^[a-z\s]+$/.test(kw)) {
        const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`\\b${escaped}\\b`, 'i').test(normalized);
      }
      return normalized.includes(kw.toLowerCase());
    });
    if (matched) {
      const dept = allDepts.find((d) => d.code === entry.code);
      if (dept) return dept.id;
    }
  }
  return null;
}

function canStaffAccessComplaint(
  user: { id: number; role: string; departmentId: number | null },
  row: { citizenId: number; departmentId: number | null; assignedOfficerId: number | null },
): boolean {
  if (user.role === 'citizen') return row.citizenId === user.id;
  if (user.departmentId != null) {
    return row.departmentId === user.departmentId || row.assignedOfficerId === user.id;
  }
  return true;
}

const DUP_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'near', 'very', 'here',
  'there', 'have', 'has', 'are', 'was', 'were', 'not', 'but', 'please', 'help',
  'issue', 'problem', 'complaint', 'report', 'urgent', 'emergency', 'city', 'area',
  'road', 'main', 'street', 'hai', 'hain', 'nahi', 'par', 'mein', 'aur', 'kya',
  'kar', 'ko', 'ka', 'ki', 'ke', 'se', 'me', 'paas', 'bahut', 'ho', 'raha', 'rahi',
  'है', 'हैं', 'नहीं', 'पर', 'में', 'और', 'क्या', 'को', 'का', 'की', 'के', 'से', 'पास', 'हो', 'रहा', 'रही',
]);

function tokenizeCivicText(text: string): Set<string> {
  const cleaned = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .trim();
  const tokens = new Set<string>();
  for (const word of cleaned.split(/\s+/)) {
    if (word.length >= 2 && !DUP_STOPWORDS.has(word)) {
      tokens.add(word);
    }
  }
  return tokens;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface DuplicateMatchItem {
  id: number;
  ticketId: string;
  title: string;
  category: string;
  areaColony: string;
  city: string;
  status: string;
  similarityScore: number;
  reason: string;
  canOpen: boolean;
  createdAt: string;
}

function findLikelyDuplicates(params: {
  userId: number;
  userRole: string;
  title: string;
  description: string;
  category: string;
  departmentId: number | null;
  city: string;
  areaColony: string;
  latitude: number | null;
  longitude: number | null;
  candidates: Array<{
    id: number;
    citizenId: number;
    ticketId: string;
    title: string;
    description: string;
    category: string;
    departmentId: number | null;
    city: string;
    areaColony: string;
    status: string;
    latitude: number | null;
    longitude: number | null;
    createdAt: Date;
  }>;
}): DuplicateMatchItem[] {
  const normTitle = params.title.trim().toLowerCase();
  const normCity = params.city.trim().toLowerCase();
  const normArea = params.areaColony.trim().toLowerCase();
  const draftTokens = tokenizeCivicText(`${params.title} ${params.description}`);
  const titleTokens = tokenizeCivicText(params.title);

  const matches: DuplicateMatchItem[] = [];

  for (const c of params.candidates) {
    let score = 0;
    const reasons: string[] = [];

    const sameCategory = c.category === params.category;
    const sameDept =
      params.departmentId != null && c.departmentId != null && c.departmentId === params.departmentId;
    if (sameCategory) {
      score += 0.3;
      reasons.push('same category');
    } else if (sameDept) {
      score += 0.15;
      reasons.push('same department');
    }

    const candCity = c.city.trim().toLowerCase();
    const candArea = c.areaColony.trim().toLowerCase();
    const sameCity = Boolean(normCity) && candCity === normCity;
    const areaOverlap =
      Boolean(normArea) &&
      Boolean(candArea) &&
      (candArea === normArea || candArea.includes(normArea) || normArea.includes(candArea));

    if (sameCity && areaOverlap) {
      score += 0.25;
      reasons.push('same area & city');
    } else if (sameCity) {
      score += 0.08;
    }

    if (
      params.latitude != null &&
      params.longitude != null &&
      c.latitude != null &&
      c.longitude != null
    ) {
      const distKm = haversineKm(params.latitude, params.longitude, c.latitude, c.longitude);
      if (distKm <= 0.15) {
        score += 0.3;
        reasons.push(`within ${Math.round(distKm * 1000)}m`);
      } else if (distKm <= 0.5) {
        score += 0.18;
        reasons.push(`within ${Math.round(distKm * 1000)}m`);
      }
    }

    const candNormTitle = c.title.trim().toLowerCase();
    if (normTitle.length >= 5 && candNormTitle === normTitle) {
      score += 0.45;
      reasons.push('exact same title');
    } else {
      const candTitleTokens = tokenizeCivicText(c.title);
      const candTokens = tokenizeCivicText(`${c.title} ${c.description}`);
      let overlap = 0;
      for (const tok of draftTokens) {
        if (candTokens.has(tok)) overlap++;
      }
      const unionSize = new Set([...draftTokens, ...candTokens]).size;
      const jaccard = unionSize > 0 ? overlap / unionSize : 0;

      let titleOverlap = 0;
      for (const tok of titleTokens) {
        if (candTitleTokens.has(tok)) titleOverlap++;
      }
      const titleRatio =
        titleTokens.size > 0 && candTitleTokens.size > 0
          ? titleOverlap / Math.max(Math.min(titleTokens.size, candTitleTokens.size), 1)
          : 0;

      const textScore = Math.max(jaccard * 0.45, titleRatio * 0.35);
      if (textScore >= 0.14) {
        score += textScore;
        reasons.push('similar description');
      }
    }

    // Extra signal: same user repeating the exact same category & area within 24 hours
    const ageHours = (Date.now() - new Date(c.createdAt).getTime()) / 3600000;
    if (c.citizenId === params.userId && sameCategory && areaOverlap && ageHours <= 24) {
      score += 0.15;
      reasons.push('reported recently by you');
    }

    if (score >= 0.58) {
      matches.push({
        id: c.id,
        ticketId: c.ticketId,
        title: c.title,
        category: c.category,
        areaColony: c.areaColony,
        city: c.city,
        status: c.status,
        similarityScore: Math.min(0.99, Math.round(score * 100) / 100),
        reason: reasons.length > 0 ? reasons.join(', ') : 'similar open complaint',
        canOpen: c.citizenId === params.userId || params.userRole !== 'citizen',
        createdAt: new Date(c.createdAt).toISOString(),
      });
    }
  }

  return matches.sort((a, b) => b.similarityScore - a.similarityScore).slice(0, 5);
}

// Helper: notify staff users strictly respecting department scope (for both officers and department commissioners)
async function notifyRoleUsers(params: {
  roles: Array<'officer' | 'commissioner'>;
  departmentId?: number | null;
  complaintId: number;
  type: string;
  title: string;
  body: string;
}) {
  try {
    const staffRows = await db
      .select({
        id: profiles.id,
        role: userRoles.role,
        departmentId: profiles.departmentId,
      })
      .from(profiles)
      .innerJoin(userRoles, eq(userRoles.userId, profiles.id))
      .where(inArray(userRoles.role, params.roles));

    const targetIds = staffRows
      .filter((s) => {
        if (s.departmentId == null) return true; // City-wide staff receives all departments
        return params.departmentId != null && s.departmentId === params.departmentId;
      })
      .map((s) => s.id);

    for (const userId of new Set(targetIds)) {
      await db.insert(notifications).values({
        userId,
        complaintId: params.complaintId,
        type: params.type,
        title: params.title,
        body: params.body,
      });
    }
  } catch (err) {
    console.error('Failed to notify staff:', err);
  }
}

// ========================
// Health & Public Overview
// ========================

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', platform: 'C.A.R. – Civic Action & Resolution' });
});

app.get('/api/public/overview', async (_req: Request, res: Response) => {
  try {
    await withSeededDb();

    const [totalRow] = await db.select({ value: count() }).from(complaints);
    const [resolvedRow] = await db
      .select({ value: count() })
      .from(complaints)
      .where(inArray(complaints.status, ['Resolved', 'Closed']));
    const [inProgressRow] = await db
      .select({ value: count() })
      .from(complaints)
      .where(inArray(complaints.status, ['Assigned', 'In Progress', 'Under Review']));
    const [emergencyRow] = await db
      .select({ value: count() })
      .from(complaints)
      .where(eq(complaints.isEmergency, true));
    const [commissionerCount] = await db
      .select({ value: count() })
      .from(userRoles)
      .where(eq(userRoles.role, 'commissioner'));

    const deptRows = await db.select().from(departments).orderBy(departments.id);
    const areaRows = await db.select().from(municipalAreas).orderBy(municipalAreas.city);

    const recentPublic = await db
      .select({
        id: complaints.id,
        ticketId: complaints.ticketId,
        category: complaints.category,
        city: complaints.city,
        areaColony: complaints.areaColony,
        status: complaints.status,
        priority: complaints.priority,
        isEmergency: complaints.isEmergency,
        latitude: complaints.latitude,
        longitude: complaints.longitude,
        createdAt: complaints.createdAt,
      })
      .from(complaints)
      .orderBy(desc(complaints.createdAt))
      .limit(12);

    res.json({
      stats: {
        totalComplaints: Number(totalRow?.value ?? 0),
        resolvedComplaints: Number(resolvedRow?.value ?? 0),
        activeComplaints: Number(inProgressRow?.value ?? 0),
        emergencyComplaints: Number(emergencyRow?.value ?? 0),
        departmentsCount: deptRows.length,
        areasCount: areaRows.length,
      },
      departments: deptRows,
      areas: areaRows,
      categories: OFFICIAL_CATEGORIES,
      statuses: COMPLAINT_STATUSES,
      hasCommissioner: Number(commissionerCount?.value ?? 0) > 0,
      commissionerClaimProtected: Boolean(process.env['COMMISSIONER_CLAIM_CODE']),
      recentPublic,
    });
  } catch (err) {
    console.error('Public overview error:', err);
    res.status(500).json({ error: 'Unable to load platform overview right now.' });
  }
});

// ========================
// Authentication & RBAC
// ========================

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(160),
    mobile: z.string().trim().min(8).max(20),
    password: z.string().min(8).max(128),
    confirmPassword: z.string().min(8).max(128),
    address: z.string().trim().min(3).max(240),
    city: z.string().trim().min(2).max(80),
    areaColony: z.string().trim().min(2).max(120),
    language: z.enum(['en', 'hi', 'hinglish']).optional(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

app.post('/api/auth/register', authLimiter, async (req: Request, res: Response) => {
  try {
    await withSeededDb();
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid registration details.',
      });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const [existing] = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(eq(profiles.email, email))
      .limit(1);

    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const passwordHash = hashPassword(parsed.data.password);
    const uid = `usr_${generateOpaqueToken(12)}`;

    const [created] = await db
      .insert(profiles)
      .values({
        uid,
        email,
        passwordHash,
        fullName: parsed.data.fullName,
        mobile: parsed.data.mobile,
        address: parsed.data.address,
        city: parsed.data.city,
        areaColony: parsed.data.areaColony,
        language: parsed.data.language ?? 'en',
        onboardingDone: false,
      })
      .returning();

    if (!created) {
      res.status(500).json({ error: 'Could not create account.' });
      return;
    }

    // Security guarantee: Public registration ALWAYS creates citizen role
    await db.insert(userRoles).values({ userId: created.id, role: 'citizen' });

    const rawToken = await createUserSession(created.id);
    setSessionCookie(res, rawToken);

    await logAuditEvent({
      actorId: created.id,
      actorRole: 'citizen',
      action: 'citizen_registered',
      targetType: 'profile',
      targetId: created.id,
      details: { city: created.city },
    });

    const user = await loadAuthenticatedUser(created.id, 'session');
    res.status(201).json({ user, sessionToken: rawToken });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(128),
});

app.post('/api/auth/login', authLimiter, async (req: Request, res: Response) => {
  try {
    await withSeededDb();
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid email and password.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const [profile] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, email))
      .limit(1);

    if (!profile || !verifyPassword(parsed.data.password, profile.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const rawToken = await createUserSession(profile.id);
    setSessionCookie(res, rawToken);

    const user = await loadAuthenticatedUser(profile.id, 'session');
    await logAuditEvent({
      actorId: profile.id,
      actorRole: user?.role ?? 'citizen',
      action: 'user_logged_in',
      targetType: 'profile',
      targetId: profile.id,
    });

    res.json({ user, sessionToken: rawToken });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

app.post('/api/auth/google', authLimiter, async (req: Request, res: Response) => {
  try {
    await withSeededDb();
    const user = await resolveUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Google sign-in token could not be verified.' });
      return;
    }
    await logAuditEvent({
      actorId: user.id,
      actorRole: user.role,
      action: 'google_sign_in',
      targetType: 'profile',
      targetId: user.id,
    });
    res.json({ user });
  } catch (err) {
    console.error('Google auth sync error:', err);
    res.status(500).json({ error: 'Unable to complete Google Sign-In.' });
  }
});

app.post('/api/auth/forgot-password', authLimiter, async (req: Request, res: Response) => {
  try {
    const parsed = z.object({ email: z.string().trim().email() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const [profile] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, email))
      .limit(1);

    if (!profile || !profile.passwordHash) {
      // Avoid disclosing account existence
      res.json({
        message:
          'If an email/password account matches that address, a reset instruction has been generated.',
      });
      return;
    }

    const rawReset = generateOpaqueToken(20);
    await db.insert(passwordResets).values({
      userId: profile.id,
      tokenHash: hashToken(rawReset),
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    });

    await logAuditEvent({
      actorId: profile.id,
      actorRole: 'citizen',
      action: 'password_reset_requested',
      targetType: 'profile',
      targetId: profile.id,
    });

    res.json({
      message:
        'Password reset token generated (valid for 30 minutes). In preview mode without an outbound email server, use the token below to complete your reset.',
      previewResetToken: rawReset,
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: 'Unable to process password reset request.' });
  }
});

app.post('/api/auth/reset-password', authLimiter, async (req: Request, res: Response) => {
  try {
    const parsed = z
      .object({
        token: z.string().trim().min(10),
        newPassword: z.string().min(8).max(128),
        confirmPassword: z.string().min(8).max(128),
      })
      .refine((d) => d.newPassword === d.confirmPassword, {
        message: 'Passwords do not match.',
        path: ['confirmPassword'],
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input.' });
      return;
    }

    const tokenHash = hashToken(parsed.data.token);
    const [record] = await db
      .select()
      .from(passwordResets)
      .where(
        and(
          eq(passwordResets.tokenHash, tokenHash),
          isNull(passwordResets.usedAt),
          gte(passwordResets.expiresAt, new Date()),
        ),
      )
      .limit(1);

    if (!record) {
      res.status(400).json({ error: 'Reset token is invalid or has expired.' });
      return;
    }

    await db
      .update(profiles)
      .set({ passwordHash: hashPassword(parsed.data.newPassword), updatedAt: new Date() })
      .where(eq(profiles.id, record.userId));

    await db
      .update(passwordResets)
      .set({ usedAt: new Date() })
      .where(eq(passwordResets.id, record.id));

    await logAuditEvent({
      actorId: record.userId,
      actorRole: 'citizen',
      action: 'password_reset_completed',
      targetType: 'profile',
      targetId: record.userId,
    });

    res.json({ message: 'Password updated successfully. You may now sign in.' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Unable to reset password.' });
  }
});

// First-run Municipal Commissioner Claim (locks atomically once 1 commissioner exists)
app.post('/api/auth/claim-commissioner', authLimiter, async (req: Request, res: Response) => {
  try {
    await withSeededDb();
    const [commCount] = await db
      .select({ value: count() })
      .from(userRoles)
      .where(eq(userRoles.role, 'commissioner'));

    if (Number(commCount?.value ?? 0) > 0) {
      res.status(403).json({
        error:
          'The Municipal Commissioner account has already been claimed. Additional staff must be invited by the Commissioner.',
      });
      return;
    }

    const configuredCode = process.env['COMMISSIONER_CLAIM_CODE'];
    if (configuredCode && req.body?.claimCode !== configuredCode) {
      res.status(403).json({ error: 'Invalid Commissioner claim passcode.' });
      return;
    }

    const parsed = z
      .object({
        fullName: z.string().trim().min(2).max(120),
        email: z.string().trim().email().max(160),
        password: z.string().min(8).max(128),
        city: z.string().trim().min(2).max(80).optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid details.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const allDepts = await db.select({ id: departments.id, code: departments.code }).from(departments);
    const inferredDeptId = inferDepartmentIdFromName(parsed.data.fullName, allDepts);

    const [existing] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, email))
      .limit(1);

    let targetId: number;
    if (existing) {
      await db
        .update(profiles)
        .set({
          fullName: parsed.data.fullName,
          passwordHash: hashPassword(parsed.data.password),
          city: parsed.data.city ?? existing.city,
          departmentId: inferredDeptId ?? existing.departmentId,
          onboardingDone: true,
          updatedAt: new Date(),
        })
        .where(eq(profiles.id, existing.id));
      targetId = existing.id;
    } else {
      const [created] = await db
        .insert(profiles)
        .values({
          uid: `comm_${generateOpaqueToken(12)}`,
          email,
          passwordHash: hashPassword(parsed.data.password),
          fullName: parsed.data.fullName,
          city: parsed.data.city ?? 'New Delhi',
          departmentId: inferredDeptId,
          onboardingDone: true,
        })
        .returning();
      targetId = created!.id;
    }

    await db
      .insert(userRoles)
      .values({ userId: targetId, role: 'commissioner' })
      .onConflictDoUpdate({
        target: userRoles.userId,
        set: { role: 'commissioner' },
      });

    const rawToken = await createUserSession(targetId);
    setSessionCookie(res, rawToken);

    await logAuditEvent({
      actorId: targetId,
      actorRole: 'commissioner',
      action: 'commissioner_claimed_initial',
      targetType: 'profile',
      targetId,
      details: { departmentId: inferredDeptId },
    });

    const user = await loadAuthenticatedUser(targetId, 'session');
    res.status(201).json({ user, sessionToken: rawToken });
  } catch (err) {
    console.error('Claim commissioner error:', err);
    res.status(500).json({ error: 'Unable to claim Commissioner account.' });
  }
});

// Invite-only Staff (Officer) Registration
app.post('/api/auth/accept-invite', authLimiter, async (req: Request, res: Response) => {
  try {
    await withSeededDb();
    const parsed = z
      .object({
        inviteCode: z.string().trim().min(6).max(60),
        fullName: z.string().trim().min(2).max(120),
        email: z.string().trim().email().max(160),
        mobile: z.string().trim().min(8).max(20),
        password: z.string().min(8).max(128),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid details.' });
      return;
    }

    const codeHash = hashToken(parsed.data.inviteCode.trim().toUpperCase());
    const [invite] = await db
      .select()
      .from(staffInvites)
      .where(
        and(
          eq(staffInvites.codeHash, codeHash),
          isNull(staffInvites.usedAt),
          gte(staffInvites.expiresAt, new Date()),
        ),
      )
      .limit(1);

    if (!invite) {
      res.status(403).json({ error: 'Invitation code is invalid, expired, or already used.' });
      return;
    }

    if (invite.email.toLowerCase() !== parsed.data.email.toLowerCase()) {
      res.status(403).json({ error: 'Email address does not match this staff invitation.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const allDepts = await db.select({ id: departments.id, code: departments.code }).from(departments);
    const resolvedDeptId =
      invite.departmentId ?? inferDepartmentIdFromName(parsed.data.fullName, allDepts);

    const [existing] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, email))
      .limit(1);

    let targetId: number;
    if (existing) {
      await db
        .update(profiles)
        .set({
          fullName: parsed.data.fullName,
          mobile: parsed.data.mobile,
          passwordHash: hashPassword(parsed.data.password),
          departmentId: resolvedDeptId,
          onboardingDone: true,
          updatedAt: new Date(),
        })
        .where(eq(profiles.id, existing.id));
      targetId = existing.id;
    } else {
      const [created] = await db
        .insert(profiles)
        .values({
          uid: `stf_${generateOpaqueToken(12)}`,
          email,
          passwordHash: hashPassword(parsed.data.password),
          fullName: parsed.data.fullName,
          mobile: parsed.data.mobile,
          departmentId: resolvedDeptId,
          onboardingDone: true,
        })
        .returning();
      targetId = created!.id;
    }

    const roleValue = invite.role === 'commissioner' ? 'commissioner' : 'officer';
    await db
      .insert(userRoles)
      .values({ userId: targetId, role: roleValue, grantedBy: invite.createdBy })
      .onConflictDoUpdate({
        target: userRoles.userId,
        set: { role: roleValue, grantedBy: invite.createdBy },
      });

    await db
      .update(staffInvites)
      .set({ usedAt: new Date() })
      .where(eq(staffInvites.id, invite.id));

    const rawToken = await createUserSession(targetId);
    setSessionCookie(res, rawToken);

    await logAuditEvent({
      actorId: targetId,
      actorRole: roleValue,
      action: 'staff_invite_accepted',
      targetType: 'staff_invite',
      targetId: invite.id,
      details: { role: roleValue, departmentId: resolvedDeptId },
    });

    const user = await loadAuthenticatedUser(targetId, 'session');
    res.status(201).json({ user, sessionToken: rawToken });
  } catch (err) {
    console.error('Accept invite error:', err);
    res.status(500).json({ error: 'Unable to activate staff account.' });
  }
});

app.post('/api/auth/logout', async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      const tok = authHeader.slice('Bearer '.length).trim();
      if (/^[a-f0-9]{64}$/i.test(tok)) await revokeSessionToken(tok);
    }
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[SESSION_COOKIE_NAME]) {
      await revokeSessionToken(cookies[SESSION_COOKIE_NAME]);
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  } catch {
    clearSessionCookie(res);
    res.json({ ok: true });
  }
});

app.get('/api/auth/me', async (req: Request, res: Response) => {
  try {
    await withSeededDb();
    const user = await resolveUserFromRequest(req);
    if (!user) {
      res.json({ user: null, unreadNotifications: 0 });
      return;
    }

    const [unread] = await db
      .select({ value: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, user.id), eq(notifications.isRead, false)));

    let department = null;
    if (user.departmentId) {
      const [d] = await db
        .select()
        .from(departments)
        .where(eq(departments.id, user.departmentId))
        .limit(1);
      department = d ?? null;
    }

    res.json({
      user,
      department,
      unreadNotifications: Number(unread?.value ?? 0),
    });
  } catch (err) {
    console.error('Me endpoint error:', err);
    res.status(500).json({ error: 'Unable to fetch session state.' });
  }
});

app.patch('/api/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        fullName: z.string().trim().min(2).max(120).optional(),
        mobile: z.string().trim().max(20).optional(),
        address: z.string().trim().max(240).optional(),
        city: z.string().trim().max(80).optional(),
        areaColony: z.string().trim().max(120).optional(),
        language: z.enum(['en', 'hi', 'hinglish']).optional(),
        onboardingDone: z.boolean().optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile fields.' });
      return;
    }

    const userId = req.authUser!.id;
    await db
      .update(profiles)
      .set({
        ...(parsed.data.fullName !== undefined ? { fullName: parsed.data.fullName } : {}),
        ...(parsed.data.mobile !== undefined ? { mobile: parsed.data.mobile } : {}),
        ...(parsed.data.address !== undefined ? { address: parsed.data.address } : {}),
        ...(parsed.data.city !== undefined ? { city: parsed.data.city } : {}),
        ...(parsed.data.areaColony !== undefined ? { areaColony: parsed.data.areaColony } : {}),
        ...(parsed.data.language !== undefined ? { language: parsed.data.language } : {}),
        ...(parsed.data.onboardingDone !== undefined
          ? { onboardingDone: parsed.data.onboardingDone }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, userId));

    const updated = await loadAuthenticatedUser(userId, req.authUser!.authMethod);
    res.json({ user: updated });
  } catch (err) {
    console.error('Update profile error:', err);
    res.status(500).json({ error: 'Unable to update profile.' });
  }
});

// ========================
// Server-Sent Events (Live)
// ========================

app.get('/api/events', requireAuth, (req: AuthRequest, res: Response) => {
  const user = req.authUser!;
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const client = {
    id: generateOpaqueToken(8),
    userId: user.id,
    role: user.role,
    departmentId: user.departmentId,
    res,
  };
  addSseClient(client);

  res.write(`event: connected\ndata: {"ok":true}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(`: ping\n\n`);
    } catch {
      clearInterval(keepAlive);
      removeSseClient(client);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    removeSseClient(client);
  });
});

// ========================
// Complaints CRUD & Workflow
// ========================

const createComplaintSchema = z
  .object({
    title: z.string().trim().max(160).optional(),
    description: z.string().trim().max(3000).optional(),
    category: z.enum(OFFICIAL_CATEGORIES),
    city: z.string().trim().max(80).optional(),
    areaColony: z.string().trim().max(120).optional(),
    landmark: z.string().trim().max(200).optional(),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
    priority: z.enum(['low', 'medium', 'high', 'emergency']).optional(),
    isEmergency: z.boolean().optional(),
    suggestedDepartmentCode: z.string().trim().max(16).optional(),
    confirmDuplicate: z.boolean().optional(),
    attachments: z
      .array(
        z.object({
          fileName: z.string().trim().min(1).max(120),
          mimeType: z.string().trim().max(60),
          dataUrl: z.string(),
          kind: z.enum(['evidence', 'document']).optional(),
        }),
      )
      .max(4)
      .optional(),
  })
  .superRefine((d, ctx) => {
    const emergency = Boolean(d.isEmergency) || d.priority === 'emergency';
    if (!emergency) {
      if (!d.title || d.title.length < 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['title'],
          message: 'Title must be at least 5 characters.',
        });
      }
      if (!d.description || d.description.length < 10) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['description'],
          message: 'Description must be at least 10 characters.',
        });
      }
      if (!d.city || d.city.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['city'],
          message: 'City is required.',
        });
      }
      if (!d.areaColony || d.areaColony.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['areaColony'],
          message: 'Area / Colony is required.',
        });
      }
    }
  });

app.get('/api/complaints', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await withSeededDb();
    const user = req.authUser!;
    const conditions = [];

    // Role-based and strict department-scoped access control at query level
    if (user.role === 'citizen') {
      conditions.push(eq(complaints.citizenId, user.id));
    } else if ((user.role === 'officer' || user.role === 'commissioner') && user.departmentId != null) {
      // Department-scoped officers & commissioners strictly receive ONLY their department's or assigned reports (including emergencies)
      conditions.push(
        or(
          eq(complaints.departmentId, user.departmentId),
          eq(complaints.assignedOfficerId, user.id),
        )!,
      );
    }

    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
    const category = typeof req.query['category'] === 'string' ? req.query['category'].trim() : '';
    const status = typeof req.query['status'] === 'string' ? req.query['status'].trim() : '';
    const priority = typeof req.query['priority'] === 'string' ? req.query['priority'].trim() : '';
    const area = typeof req.query['area'] === 'string' ? req.query['area'].trim() : '';
    const departmentId = req.query['departmentId'] ? Number(req.query['departmentId']) : NaN;
    const emergencyOnly = req.query['emergencyOnly'] === 'true';
    const officerId = req.query['officerId'] ? Number(req.query['officerId']) : NaN;
    const dateFrom = typeof req.query['dateFrom'] === 'string' ? req.query['dateFrom'] : '';
    const dateTo = typeof req.query['dateTo'] === 'string' ? req.query['dateTo'] : '';

    if (q) {
      conditions.push(
        or(
          ilike(complaints.ticketId, `%${q}%`),
          ilike(complaints.title, `%${q}%`),
          ilike(complaints.areaColony, `%${q}%`),
          ilike(complaints.landmark, `%${q}%`),
        )!,
      );
    }
    if (category) conditions.push(eq(complaints.category, category));
    if (status) conditions.push(eq(complaints.status, status));
    if (priority) conditions.push(eq(complaints.priority, priority));
    if (area) conditions.push(ilike(complaints.areaColony, `%${area}%`));
    if (!Number.isNaN(departmentId) && departmentId > 0) {
      if (user.role !== 'citizen' && user.departmentId != null && departmentId !== user.departmentId) {
        res.json({ complaints: [] });
        return;
      }
      conditions.push(eq(complaints.departmentId, departmentId));
    }
    if (emergencyOnly) conditions.push(eq(complaints.isEmergency, true));
    if (!Number.isNaN(officerId) && officerId > 0 && user.role !== 'citizen') {
      conditions.push(eq(complaints.assignedOfficerId, officerId));
    }
    if (dateFrom) {
      const dt = new Date(dateFrom);
      if (!Number.isNaN(dt.getTime())) conditions.push(gte(complaints.createdAt, dt));
    }
    if (dateTo) {
      const dt = new Date(dateTo);
      if (!Number.isNaN(dt.getTime())) conditions.push(lte(complaints.createdAt, dt));
    }

    const rows = await db
      .select({
        id: complaints.id,
        ticketId: complaints.ticketId,
        citizenId: complaints.citizenId,
        citizenName: profiles.fullName,
        title: complaints.title,
        description: complaints.description,
        category: complaints.category,
        city: complaints.city,
        areaColony: complaints.areaColony,
        landmark: complaints.landmark,
        latitude: complaints.latitude,
        longitude: complaints.longitude,
        priority: complaints.priority,
        isEmergency: complaints.isEmergency,
        status: complaints.status,
        departmentId: complaints.departmentId,
        departmentName: departments.nameEn,
        departmentCode: departments.code,
        assignedOfficerId: complaints.assignedOfficerId,
        assignedTeam: complaints.assignedTeam,
        expectedResolutionAt: complaints.expectedResolutionAt,
        resolvedAt: complaints.resolvedAt,
        escalatedAt: complaints.escalatedAt,
        createdAt: complaints.createdAt,
        updatedAt: complaints.updatedAt,
      })
      .from(complaints)
      .leftJoin(departments, eq(departments.id, complaints.departmentId))
      .leftJoin(profiles, eq(profiles.id, complaints.citizenId))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(complaints.isEmergency), desc(complaints.createdAt))
      .limit(150);

    // Attach latest public message preview and image count efficiently
    const ids = rows.map((r) => r.id);
    const imagesByComplaint: Record<number, Array<{ id: number; dataUrl: string; fileName: string; kind: string }>> = {};
    const lastMsgByComplaint: Record<number, { body: string; senderRole: string; createdAt: Date }> = {};

    if (ids.length > 0) {
      const imgRows = await db
        .select({
          id: complaintImages.id,
          complaintId: complaintImages.complaintId,
          dataUrl: complaintImages.dataUrl,
          fileName: complaintImages.fileName,
          kind: complaintImages.kind,
        })
        .from(complaintImages)
        .where(inArray(complaintImages.complaintId, ids));

      for (const img of imgRows) {
        if (!imagesByComplaint[img.complaintId]) imagesByComplaint[img.complaintId] = [];
        imagesByComplaint[img.complaintId].push({
          id: img.id,
          dataUrl: img.dataUrl,
          fileName: img.fileName,
          kind: img.kind,
        });
      }

      const msgRows = await db
        .select({
          complaintId: complaintMessages.complaintId,
          body: complaintMessages.body,
          senderRole: complaintMessages.senderRole,
          createdAt: complaintMessages.createdAt,
        })
        .from(complaintMessages)
        .where(
          and(
            inArray(complaintMessages.complaintId, ids),
            eq(complaintMessages.isInternalNote, false),
          ),
        )
        .orderBy(desc(complaintMessages.createdAt));

      for (const m of msgRows) {
        if (!lastMsgByComplaint[m.complaintId]) {
          lastMsgByComplaint[m.complaintId] = {
            body: m.body,
            senderRole: m.senderRole,
            createdAt: m.createdAt,
          };
        }
      }
    }

    const enriched = rows.map((r) => ({
      ...r,
      images: imagesByComplaint[r.id] ?? [],
      latestMessage: lastMsgByComplaint[r.id] ?? null,
    }));

    res.json({ complaints: enriched });
  } catch (err) {
    console.error('List complaints error:', err);
    res.status(500).json({ error: 'Unable to load complaints.' });
  }
});

app.post('/api/complaints', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await withSeededDb();
    const user = req.authUser!;
    const parsed = createComplaintSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid complaint submission.',
      });
      return;
    }

    const rawData = parsed.data;
    const isEmergency = Boolean(rawData.isEmergency) || rawData.priority === 'emergency';
    const priority = isEmergency ? 'emergency' : (rawData.priority ?? 'medium');
    const data = {
      ...rawData,
      title:
        rawData.title && rawData.title.length > 0
          ? rawData.title
          : `${rawData.category} — Urgent Emergency Alert`,
      description:
        rawData.description && rawData.description.length > 0
          ? rawData.description
          : `One-tap emergency report submitted directly to the Municipal Commissioner for immediate action regarding: ${rawData.category}.`,
      city:
        rawData.city && rawData.city.length >= 2
          ? rawData.city
          : user.city || 'New Delhi',
      areaColony:
        rawData.areaColony && rawData.areaColony.length >= 2
          ? rawData.areaColony
          : user.areaColony || user.city || 'City Center',
    };

    const allDepts = await db.select().from(departments);
    const allAreas = await db.select().from(municipalAreas);

    const categoryToDeptCode: Record<string, string> = {
      'Water Leakage': 'WATER',
      'Road Damage and Potholes': 'ROADS',
      'Garbage Management': 'SWM',
      'Drainage and Sewer Problems': 'DRAIN',
      'Streetlight Issues': 'LIGHT',
      'Public Infrastructure Electricity Issues': 'ELEC',
      'Public Sanitation': 'SAN',
      'Fire-related Infrastructure Hazards': 'FIRE',
      'Public Property Damage': 'PROP',
      'Other Civic Issues': 'GEN',
    };

    const chosenDeptCode =
      data.suggestedDepartmentCode || categoryToDeptCode[data.category] || 'GEN';
    const matchedDept = allDepts.find((d) => d.code === chosenDeptCode) ?? allDepts[0];
    const matchedArea = allAreas.find(
      (a) =>
        a.name.toLowerCase() === data.areaColony.toLowerCase() ||
        a.city.toLowerCase() === data.city.toLowerCase(),
    );

    const effectiveLat = data.latitude ?? matchedArea?.centerLat ?? null;
    const effectiveLng = data.longitude ?? matchedArea?.centerLng ?? null;

    // Automatic duplicate detection against open complaints (works deterministically without consuming AI quota)
    const openCandidates = await db
      .select({
        id: complaints.id,
        citizenId: complaints.citizenId,
        ticketId: complaints.ticketId,
        title: complaints.title,
        description: complaints.description,
        category: complaints.category,
        departmentId: complaints.departmentId,
        city: complaints.city,
        areaColony: complaints.areaColony,
        status: complaints.status,
        latitude: complaints.latitude,
        longitude: complaints.longitude,
        createdAt: complaints.createdAt,
      })
      .from(complaints)
      .where(sql`${complaints.status} NOT IN ('Closed')`)
      .orderBy(desc(complaints.createdAt))
      .limit(100);

    const duplicateMatches = findLikelyDuplicates({
      userId: user.id,
      userRole: user.role,
      title: data.title,
      description: data.description,
      category: data.category,
      departmentId: matchedDept?.id ?? null,
      city: data.city,
      areaColony: data.areaColony,
      latitude: effectiveLat,
      longitude: effectiveLng,
      candidates: openCandidates,
    });

    if (duplicateMatches.length > 0 && !rawData.confirmDuplicate) {
      res.status(409).json({
        code: 'DUPLICATE_DETECTED',
        error: `Duplicate Detection Error: ${duplicateMatches.length} similar open complaint(s) already exist (${duplicateMatches.map((d) => d.ticketId).join(', ')}). Confirm to submit anyway or stop duplication.`,
        duplicates: duplicateMatches,
      });
      return;
    }

    const [totalCount] = await db.select({ value: count() }).from(complaints);
    const ticketId = generateTicketId(Number(totalCount?.value ?? 0) + 1);
    const slaHours = isEmergency ? 4 : (matchedDept?.slaHours ?? 72);
    const expectedResolutionAt = new Date(Date.now() + slaHours * 3600 * 1000);

    const [created] = await db
      .insert(complaints)
      .values({
        ticketId,
        citizenId: user.id,
        title: data.title,
        description: data.description,
        category: data.category,
        city: data.city,
        areaColony: data.areaColony,
        landmark: data.landmark ?? '',
        latitude: data.latitude ?? matchedArea?.centerLat ?? null,
        longitude: data.longitude ?? matchedArea?.centerLng ?? null,
        priority,
        isEmergency,
        status: 'Submitted',
        departmentId: matchedDept?.id ?? null,
        areaId: matchedArea?.id ?? null,
        expectedResolutionAt,
      })
      .returning();

    if (!created) {
      res.status(500).json({ error: 'Unable to save complaint.' });
      return;
    }

    // Attachments
    if (data.attachments && data.attachments.length > 0) {
      for (const att of data.attachments) {
        const cleanUrl = sanitizeAttachment(att.dataUrl);
        if (!cleanUrl) continue;
        await db.insert(complaintImages).values({
          complaintId: created.id,
          uploadedBy: user.id,
          fileName: att.fileName,
          mimeType: att.mimeType,
          dataUrl: cleanUrl,
          kind: att.kind ?? 'evidence',
        });
      }
    }

    await db.insert(complaintStatusHistory).values({
      complaintId: created.id,
      changedBy: user.id,
      fromStatus: null,
      toStatus: 'Submitted',
      note: isEmergency
        ? 'Emergency complaint logged and routed immediately to RED Emergency Queue.'
        : `Complaint submitted and routed to ${matchedDept?.nameEn ?? 'Municipal Helpdesk'}.`,
    });

    if (isEmergency) {
      await db.insert(emergencyAlerts).values({
        complaintId: created.id,
        severity: 'critical',
        notes: 'Immediate high-priority emergency alert raised by citizen.',
      });
    }

    if (duplicateMatches.length > 0 && rawData.confirmDuplicate) {
      await db.insert(aiClassifications).values({
        complaintId: created.id,
        agentType: 'duplicate_detection',
        resultJson: JSON.stringify({
          potentialDuplicates: duplicateMatches.map((d) => ({
            ticketId: d.ticketId,
            title: d.title,
            status: d.status,
            similarityScore: d.similarityScore,
            reason: d.reason,
          })),
          summary: `Citizen confirmed submission despite ${duplicateMatches.length} similar open complaint(s).`,
          userConfirmedDuplicate: true,
        }),
        confidence: duplicateMatches[0]?.similarityScore ?? 0.8,
      });
    }

    // Citizen confirmation notification
    await db.insert(notifications).values({
      userId: user.id,
      complaintId: created.id,
      type: isEmergency ? 'emergency_submitted' : 'complaint_submitted',
      title: isEmergency
        ? `Emergency Report Registered (${ticketId})`
        : `Complaint Submitted (${ticketId})`,
      body: isEmergency
        ? 'Your emergency report has been routed to the RED Emergency Queue. For life-threatening danger, please dial 112.'
        : `Assigned to ${matchedDept?.nameEn ?? 'General Civic Cell'}. Expected review within ${slaHours} hours.`,
    });

    // Immediate staff notification (strictly scoped to matched department for both officers and department commissioners)
    await notifyRoleUsers({
      roles: ['officer', 'commissioner'],
      departmentId: matchedDept?.id ?? null,
      complaintId: created.id,
      type: isEmergency ? 'emergency_alert' : 'new_complaint',
      title: isEmergency
        ? `EMERGENCY ALERT: ${ticketId}`
        : `New Complaint: ${ticketId}`,
      body: `${data.title} — ${data.areaColony}, ${data.city}`,
    });

    await logAuditEvent({
      actorId: user.id,
      actorRole: user.role,
      action: isEmergency ? 'emergency_complaint_created' : 'complaint_created',
      targetType: 'complaint',
      targetId: ticketId,
      details: { category: data.category, department: matchedDept?.code, isEmergency },
    });

    // Run real server-side AI intake triage asynchronously (1 combined call) so submission returns fast
    void (async () => {
      try {
        if (!process.env['GEMINI_API_KEY']) return;
        const triage = await runCombinedIntakeTriage({
          title: data.title,
          description: data.description,
          userCategory: data.category,
          city: data.city,
          areaColony: data.areaColony,
          landmark: data.landmark ?? '',
          isFlaggedEmergency: isEmergency,
          departments: allDepts.map((d) => ({
            code: d.code,
            nameEn: d.nameEn,
            description: d.description,
          })),
          areas: allAreas.map((a) => ({
            name: a.name,
            zone: a.zone,
            wardNumber: a.wardNumber,
            city: a.city,
          })),
          existingComplaints: openCandidates.slice(0, 15).map((c) => ({
            ticketId: c.ticketId,
            title: c.title,
            description: c.description,
            areaColony: c.areaColony,
            category: c.category,
            status: c.status,
          })),
        });
        await db.insert(aiClassifications).values([
          {
            complaintId: created.id,
            agentType: 'classification',
            resultJson: JSON.stringify(triage.classification),
            confidence: triage.classification?.confidence ?? 0.9,
          },
          {
            complaintId: created.id,
            agentType: 'emergency_detection',
            resultJson: JSON.stringify(triage.emergency),
            confidence: triage.emergency?.confidence ?? 0.9,
          },
          {
            complaintId: created.id,
            agentType: 'location_routing',
            resultJson: JSON.stringify(triage.routing),
            confidence: triage.routing?.confidence ?? 0.9,
          },
          {
            complaintId: created.id,
            agentType: 'duplicate_detection',
            resultJson: JSON.stringify(triage.duplicates),
            confidence: triage.duplicates?.confidence ?? 0.85,
          },
        ]);
      } catch (agentErr) {
        console.error('Background AI agent failed:', agentErr);
      }
    })();

    // Real-time SSE push
    broadcastEvent(
      isEmergency ? 'emergency:alert' : 'complaint:new',
      {
        id: created.id,
        ticketId,
        title: data.title,
        category: data.category,
        areaColony: data.areaColony,
        city: data.city,
        isEmergency,
        departmentId: matchedDept?.id ?? null,
      },
      (c) =>
        c.userId === user.id ||
        ((c.role === 'commissioner' || c.role === 'officer') &&
          (c.departmentId == null || (matchedDept?.id != null && c.departmentId === matchedDept.id))),
    );

    res.status(201).json({
      complaint: {
        ...created,
        departmentName: matchedDept?.nameEn ?? 'General Civic Grievance Cell',
        departmentCode: matchedDept?.code ?? 'GEN',
      },
      receipt: {
        ticketId,
        submittedAt: created.createdAt,
        suggestedDepartment: matchedDept?.nameEn ?? 'General Civic Grievance Cell',
        suggestedDepartmentHi: matchedDept?.nameHi ?? 'सामान्य नागरिक शिकायत प्रकोष्ठ',
        suggestedDepartmentHinglish: matchedDept?.nameHinglish ?? 'General Civic Grievance Cell',
        slaHours,
        expectedResolutionAt,
        isEmergency,
        commissionerNotified: isEmergency,
      },
    });
  } catch (err) {
    console.error('Create complaint error:', err);
    res.status(500).json({ error: 'Unable to submit complaint. Please try again.' });
  }
});

app.get('/api/complaints/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    if (Number.isNaN(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid complaint ID.' });
      return;
    }

    const user = req.authUser!;
    const [row] = await db
      .select({
        id: complaints.id,
        ticketId: complaints.ticketId,
        citizenId: complaints.citizenId,
        citizenName: profiles.fullName,
        citizenEmail: profiles.email,
        citizenMobile: profiles.mobile,
        title: complaints.title,
        description: complaints.description,
        category: complaints.category,
        city: complaints.city,
        areaColony: complaints.areaColony,
        landmark: complaints.landmark,
        latitude: complaints.latitude,
        longitude: complaints.longitude,
        priority: complaints.priority,
        isEmergency: complaints.isEmergency,
        status: complaints.status,
        departmentId: complaints.departmentId,
        departmentName: departments.nameEn,
        departmentCode: departments.code,
        assignedOfficerId: complaints.assignedOfficerId,
        assignedTeam: complaints.assignedTeam,
        expectedResolutionAt: complaints.expectedResolutionAt,
        resolvedAt: complaints.resolvedAt,
        escalatedAt: complaints.escalatedAt,
        createdAt: complaints.createdAt,
        updatedAt: complaints.updatedAt,
      })
      .from(complaints)
      .leftJoin(departments, eq(departments.id, complaints.departmentId))
      .leftJoin(profiles, eq(profiles.id, complaints.citizenId))
      .where(eq(complaints.id, id))
      .limit(1);

    if (!row) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    // Strict ownership & department-scoped RBAC check
    if (!canStaffAccessComplaint(user, row)) {
      res.status(403).json({ error: 'You are not authorized to view this complaint.' });
      return;
    }

    const images = await db
      .select()
      .from(complaintImages)
      .where(eq(complaintImages.complaintId, id))
      .orderBy(complaintImages.createdAt);

    const history = await db
      .select({
        id: complaintStatusHistory.id,
        fromStatus: complaintStatusHistory.fromStatus,
        toStatus: complaintStatusHistory.toStatus,
        note: complaintStatusHistory.note,
        createdAt: complaintStatusHistory.createdAt,
        changedByName: profiles.fullName,
      })
      .from(complaintStatusHistory)
      .leftJoin(profiles, eq(profiles.id, complaintStatusHistory.changedBy))
      .where(eq(complaintStatusHistory.complaintId, id))
      .orderBy(complaintStatusHistory.createdAt);

    // Hide internal officer notes from citizens
    const msgWhere =
      user.role === 'citizen'
        ? and(
            eq(complaintMessages.complaintId, id),
            eq(complaintMessages.isInternalNote, false),
          )
        : eq(complaintMessages.complaintId, id);

    const messages = await db
      .select({
        id: complaintMessages.id,
        senderId: complaintMessages.senderId,
        senderName: profiles.fullName,
        senderRole: complaintMessages.senderRole,
        body: complaintMessages.body,
        isInternalNote: complaintMessages.isInternalNote,
        attachmentDataUrl: complaintMessages.attachmentDataUrl,
        attachmentName: complaintMessages.attachmentName,
        createdAt: complaintMessages.createdAt,
      })
      .from(complaintMessages)
      .leftJoin(profiles, eq(profiles.id, complaintMessages.senderId))
      .where(msgWhere)
      .orderBy(complaintMessages.createdAt);

    const aiLogs = await db
      .select()
      .from(aiClassifications)
      .where(eq(aiClassifications.complaintId, id))
      .orderBy(desc(aiClassifications.createdAt));

    const [emgAlert] = await db
      .select()
      .from(emergencyAlerts)
      .where(eq(emergencyAlerts.complaintId, id))
      .limit(1);

    let assignedOfficer = null;
    if (row.assignedOfficerId) {
      const [off] = await db
        .select({ id: profiles.id, fullName: profiles.fullName, email: profiles.email })
        .from(profiles)
        .where(eq(profiles.id, row.assignedOfficerId))
        .limit(1);
      assignedOfficer = off ?? null;
    }

    // Mask citizen private contact fields if needed (only show to authorized staff or owner)
    const complaintPayload = {
      ...row,
      citizenEmail: user.role === 'citizen' ? undefined : row.citizenEmail,
      citizenMobile: user.role === 'citizen' ? undefined : row.citizenMobile,
      assignedOfficer,
    };

    res.json({
      complaint: complaintPayload,
      images,
      history,
      messages,
      aiLogs: user.role === 'citizen' ? [] : aiLogs,
      emergencyAlert: emgAlert ?? null,
    });
  } catch (err) {
    console.error('Get complaint detail error:', err);
    res.status(500).json({ error: 'Unable to load complaint details.' });
  }
});

const updateComplaintSchema = z.object({
  status: z.enum(COMPLAINT_STATUSES).optional(),
  priority: z.enum(['low', 'medium', 'high', 'emergency']).optional(),
  departmentId: z.number().int().positive().nullable().optional(),
  assignedOfficerId: z.number().int().positive().nullable().optional(),
  assignedTeam: z.string().trim().max(120).optional(),
  expectedResolutionAt: z.string().nullable().optional(),
  note: z.string().trim().max(1000).optional(),
  escalate: z.boolean().optional(),
  acknowledgeEmergency: z.boolean().optional(),
});

app.patch(
  '/api/complaints/:id',
  requireAuth,
  requireRole('officer', 'commissioner'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params['id']);
      if (Number.isNaN(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid complaint ID.' });
        return;
      }

      const parsed = updateComplaintSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update payload.' });
        return;
      }

      const [existing] = await db
        .select()
        .from(complaints)
        .where(eq(complaints.id, id))
        .limit(1);

      if (!existing) {
        res.status(404).json({ error: 'Complaint not found.' });
        return;
      }

      const user = req.authUser!;
      if (!canStaffAccessComplaint(user, existing)) {
        res.status(403).json({ error: 'You are not authorized to update complaints outside your department.' });
        return;
      }
      const data = parsed.data;
      const newStatus = data.status ?? existing.status;
      const expectedDate = data.expectedResolutionAt
        ? new Date(data.expectedResolutionAt)
        : existing.expectedResolutionAt;
      const resolvedAt =
        newStatus === 'Resolved' || newStatus === 'Closed'
          ? (existing.resolvedAt ?? new Date())
          : newStatus === 'Reopened'
            ? null
            : existing.resolvedAt;

      const [updated] = await db
        .update(complaints)
        .set({
          status: newStatus,
          priority: data.priority ?? existing.priority,
          isEmergency: data.priority === 'emergency' ? true : existing.isEmergency,
          departmentId:
            data.departmentId !== undefined ? data.departmentId : existing.departmentId,
          assignedOfficerId:
            data.assignedOfficerId !== undefined
              ? data.assignedOfficerId
              : existing.assignedOfficerId,
          assignedTeam:
            data.assignedTeam !== undefined ? data.assignedTeam : existing.assignedTeam,
          expectedResolutionAt: expectedDate,
          resolvedAt,
          escalatedAt: data.escalate ? new Date() : existing.escalatedAt,
          updatedAt: new Date(),
        })
        .where(eq(complaints.id, id))
        .returning();

      if (data.status && data.status !== existing.status) {
        await db.insert(complaintStatusHistory).values({
          complaintId: id,
          changedBy: user.id,
          fromStatus: existing.status,
          toStatus: data.status,
          note:
            data.note ||
            `Status updated to ${data.status} by ${user.role === 'commissioner' ? 'Commissioner' : 'Municipal Officer'} ${user.fullName}.`,
        });

        await db.insert(notifications).values({
          userId: existing.citizenId,
          complaintId: id,
          type: data.status === 'Resolved' ? 'complaint_resolved' : 'status_updated',
          title: `${existing.ticketId} · ${data.status}`,
          body:
            data.note ||
            `Your complaint status has changed from ${existing.status} to ${data.status}.`,
        });
      }

      if (
        data.assignedOfficerId !== undefined ||
        data.assignedTeam !== undefined ||
        data.departmentId !== undefined
      ) {
        await db.insert(complaintAssignments).values({
          complaintId: id,
          departmentId: data.departmentId ?? existing.departmentId,
          officerId: data.assignedOfficerId ?? existing.assignedOfficerId,
          assignedBy: user.id,
          teamName: data.assignedTeam ?? existing.assignedTeam,
          note: data.note ?? '',
        });

        if (data.assignedTeam && data.assignedTeam !== existing.assignedTeam) {
          await db.insert(notifications).values({
            userId: existing.citizenId,
            complaintId: id,
            type: 'officer_assigned',
            title: `Team Assigned · ${existing.ticketId}`,
            body: `Assigned to ${data.assignedTeam}.`,
          });
        }
      }

      if (data.expectedResolutionAt) {
        await db.insert(notifications).values({
          userId: existing.citizenId,
          complaintId: id,
          type: 'eta_changed',
          title: `Resolution Timeline Updated · ${existing.ticketId}`,
          body: `Estimated resolution date set to ${new Date(data.expectedResolutionAt).toLocaleDateString('en-IN')}.`,
        });
      }

      if (data.acknowledgeEmergency || existing.isEmergency) {
        await db
          .update(emergencyAlerts)
          .set({
            acknowledgedBy: user.id,
            acknowledgedAt: new Date(),
            dispatchedTeam: data.assignedTeam ?? existing.assignedTeam,
            notes: data.note ?? 'Acknowledged by municipal authority.',
          })
          .where(eq(emergencyAlerts.complaintId, id));
      }

      await logAuditEvent({
        actorId: user.id,
        actorRole: user.role,
        action: data.escalate ? 'complaint_escalated' : 'complaint_updated',
        targetType: 'complaint',
        targetId: existing.ticketId,
        details: data,
      });

      broadcastEvent(
        'complaint:updated',
        {
          id,
          ticketId: existing.ticketId,
          status: newStatus,
          assignedTeam: updated?.assignedTeam ?? existing.assignedTeam,
          departmentId: updated?.departmentId ?? existing.departmentId,
        },
        (c) =>
          c.userId === existing.citizenId ||
          ((c.role === 'commissioner' || c.role === 'officer') &&
            (c.departmentId == null ||
              c.departmentId === (updated?.departmentId ?? existing.departmentId) ||
              c.userId === (updated?.assignedOfficerId ?? existing.assignedOfficerId))),
      );

      res.json({ complaint: updated });
    } catch (err) {
      console.error('Update complaint error:', err);
      res.status(500).json({ error: 'Unable to update complaint.' });
    }
  },
);

app.post('/api/complaints/:id/messages', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    if (Number.isNaN(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid complaint ID.' });
      return;
    }

    const parsed = z
      .object({
        body: z.string().trim().min(1).max(2000),
        isInternalNote: z.boolean().optional(),
        attachmentDataUrl: z.string().optional(),
        attachmentName: z.string().trim().max(120).optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Please write a message before sending.' });
      return;
    }

    const user = req.authUser!;
    const [existing] = await db
      .select()
      .from(complaints)
      .where(eq(complaints.id, id))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    if (!canStaffAccessComplaint(user, existing)) {
      res.status(403).json({ error: 'Not authorized to message on this complaint.' });
      return;
    }

    const isInternalNote =
      user.role === 'citizen' ? false : Boolean(parsed.data.isInternalNote);
    const cleanAtt = sanitizeAttachment(parsed.data.attachmentDataUrl);

    const [created] = await db
      .insert(complaintMessages)
      .values({
        complaintId: id,
        senderId: user.id,
        senderRole: user.role,
        body: parsed.data.body,
        isInternalNote,
        attachmentDataUrl: cleanAtt,
        attachmentName: cleanAtt ? (parsed.data.attachmentName ?? 'evidence.jpg') : null,
      })
      .returning();

    await db
      .update(complaints)
      .set({ updatedAt: new Date() })
      .where(eq(complaints.id, id));

    if (!isInternalNote) {
      if (user.role === 'citizen') {
        await notifyRoleUsers({
          roles: ['officer', 'commissioner'],
          departmentId: existing.departmentId,
          complaintId: id,
          type: 'citizen_followup',
          title: `Citizen Follow-up · ${existing.ticketId}`,
          body: parsed.data.body.slice(0, 140),
        });
      } else {
        await db.insert(notifications).values({
          userId: existing.citizenId,
          complaintId: id,
          type: 'officer_message',
          title: `Officer Response · ${existing.ticketId}`,
          body: parsed.data.body.slice(0, 160),
        });
      }
    }

    broadcastEvent(
      'message:new',
      {
        complaintId: id,
        ticketId: existing.ticketId,
        senderRole: user.role,
        isInternalNote,
      },
      (c) =>
        (!isInternalNote && c.userId === existing.citizenId) ||
        ((c.role === 'commissioner' || c.role === 'officer') &&
          (c.departmentId == null ||
            c.departmentId === existing.departmentId ||
            c.userId === existing.assignedOfficerId)),
    );

    res.status(201).json({
      message: {
        ...created,
        senderName: user.fullName,
      },
    });
  } catch (err) {
    console.error('Post message error:', err);
    res.status(500).json({ error: 'Unable to send message.' });
  }
});

app.post('/api/complaints/:id/images', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    const parsed = z
      .object({
        fileName: z.string().trim().min(1).max(120),
        mimeType: z.string().trim().max(60),
        dataUrl: z.string(),
        kind: z.enum(['evidence', 'completion', 'document']).optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid file payload.' });
      return;
    }

    const user = req.authUser!;
    const [existing] = await db
      .select()
      .from(complaints)
      .where(eq(complaints.id, id))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }
    if (!canStaffAccessComplaint(user, existing)) {
      res.status(403).json({ error: 'Not authorized.' });
      return;
    }

    const cleanUrl = sanitizeAttachment(parsed.data.dataUrl);
    if (!cleanUrl) {
      res.status(400).json({ error: 'Unsupported file format or size exceeds 1.8 MB.' });
      return;
    }

    const kind =
      parsed.data.kind === 'completion' && user.role !== 'citizen'
        ? 'completion'
        : (parsed.data.kind ?? 'evidence');

    const [created] = await db
      .insert(complaintImages)
      .values({
        complaintId: id,
        uploadedBy: user.id,
        fileName: parsed.data.fileName,
        mimeType: parsed.data.mimeType,
        dataUrl: cleanUrl,
        kind,
      })
      .returning();

    res.status(201).json({ image: created });
  } catch (err) {
    console.error('Upload image error:', err);
    res.status(500).json({ error: 'Unable to upload attachment.' });
  }
});

// ========================
// Notifications
// ========================

app.get('/api/notifications', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.authUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
    res.json({ notifications: rows });
  } catch (err) {
    console.error('Notifications error:', err);
    res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params['id']);
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.authUser!.id)));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Unable to mark notification as read.' });
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.authUser!.id));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Unable to clear notifications.' });
  }
});

// ========================
// Commissioner Analytics, Reports & Staff Management
// ========================

app.get(
  '/api/analytics',
  requireAuth,
  requireRole('commissioner', 'officer'),
  async (req: AuthRequest, res: Response) => {
    try {
      await withSeededDb();
      const user = req.authUser!;
      const baseQuery = db
        .select({
          id: complaints.id,
          ticketId: complaints.ticketId,
          title: complaints.title,
          category: complaints.category,
          city: complaints.city,
          areaColony: complaints.areaColony,
          status: complaints.status,
          priority: complaints.priority,
          isEmergency: complaints.isEmergency,
          departmentId: complaints.departmentId,
          departmentName: departments.nameEn,
          departmentCode: departments.code,
          slaHours: departments.slaHours,
          assignedOfficerId: complaints.assignedOfficerId,
          expectedResolutionAt: complaints.expectedResolutionAt,
          resolvedAt: complaints.resolvedAt,
          latitude: complaints.latitude,
          longitude: complaints.longitude,
          createdAt: complaints.createdAt,
        })
        .from(complaints)
        .leftJoin(departments, eq(departments.id, complaints.departmentId));

      const allComplaints =
        user.departmentId != null
          ? await baseQuery.where(
              or(
                eq(complaints.departmentId, user.departmentId),
                eq(complaints.assignedOfficerId, user.id),
              )!,
            )
          : await baseQuery;

      const now = Date.now();
      const byCategory: Record<string, number> = {};
      const byArea: Record<string, { area: string; city: string; total: number; resolved: number; emergency: number }> = {};
      const byDept: Record<string, { name: string; code: string; total: number; resolved: number; overdue: number }> = {};
      const byMonth: Record<string, { month: string; total: number; resolved: number; emergency: number }> = {};
      const byStatus: Record<string, number> = {};

      let resolved = 0;
      let pending = 0;
      let emergency = 0;
      let overdue = 0;
      let resolutionHoursSum = 0;
      let resolutionCount = 0;

      for (const c of allComplaints) {
        byCategory[c.category] = (byCategory[c.category] ?? 0) + 1;
        byStatus[c.status] = (byStatus[c.status] ?? 0) + 1;

        const isClosedOrResolved = c.status === 'Resolved' || c.status === 'Closed';
        if (isClosedOrResolved) {
          resolved++;
          if (c.resolvedAt) {
            const hrs = Math.max(
              0.5,
              (new Date(c.resolvedAt).getTime() - new Date(c.createdAt).getTime()) / 3600000,
            );
            resolutionHoursSum += hrs;
            resolutionCount++;
          }
        } else {
          pending++;
          if (c.expectedResolutionAt && new Date(c.expectedResolutionAt).getTime() < now) {
            overdue++;
          }
        }
        if (c.isEmergency) emergency++;

        const areaKey = `${c.areaColony} (${c.city})`;
        if (!byArea[areaKey]) {
          byArea[areaKey] = {
            area: c.areaColony,
            city: c.city,
            total: 0,
            resolved: 0,
            emergency: 0,
          };
        }
        byArea[areaKey].total++;
        if (isClosedOrResolved) byArea[areaKey].resolved++;
        if (c.isEmergency) byArea[areaKey].emergency++;

        const dName = c.departmentName ?? 'Unassigned';
        if (!byDept[dName]) {
          byDept[dName] = {
            name: dName,
            code: c.departmentCode ?? 'GEN',
            total: 0,
            resolved: 0,
            overdue: 0,
          };
        }
        byDept[dName].total++;
        if (isClosedOrResolved) byDept[dName].resolved++;
        if (
          !isClosedOrResolved &&
          c.expectedResolutionAt &&
          new Date(c.expectedResolutionAt).getTime() < now
        ) {
          byDept[dName].overdue++;
        }

        const dt = new Date(c.createdAt);
        const monthKey = dt.toLocaleString('en-IN', { month: 'short', year: '2-digit' });
        if (!byMonth[monthKey]) {
          byMonth[monthKey] = { month: monthKey, total: 0, resolved: 0, emergency: 0 };
        }
        byMonth[monthKey].total++;
        if (isClosedOrResolved) byMonth[monthKey].resolved++;
        if (c.isEmergency) byMonth[monthKey].emergency++;
      }

      const officers = await db
        .select({
          id: profiles.id,
          fullName: profiles.fullName,
          email: profiles.email,
          role: userRoles.role,
          departmentId: profiles.departmentId,
        })
        .from(profiles)
        .innerJoin(userRoles, eq(userRoles.userId, profiles.id))
        .where(
          user.departmentId != null
            ? and(
                inArray(userRoles.role, ['officer', 'commissioner']),
                eq(profiles.departmentId, user.departmentId),
              )
            : inArray(userRoles.role, ['officer', 'commissioner']),
        );

      const officerWorkload = officers.map((o) => {
        const assigned = allComplaints.filter((c) => c.assignedOfficerId === o.id);
        return {
          ...o,
          assignedCount: assigned.length,
          resolvedCount: assigned.filter((c) => c.status === 'Resolved' || c.status === 'Closed')
            .length,
        };
      });

      res.json({
        summary: {
          total: allComplaints.length,
          pending,
          resolved,
          emergency,
          overdue,
          avgResolutionHours:
            resolutionCount > 0 ? Math.round((resolutionHoursSum / resolutionCount) * 10) / 10 : 0,
        },
        categoryData: Object.entries(byCategory).map(([name, value]) => ({ name, value })),
        areaData: Object.values(byArea).sort((a, b) => b.total - a.total),
        departmentData: Object.values(byDept).sort((a, b) => b.total - a.total),
        statusData: Object.entries(byStatus).map(([name, value]) => ({ name, value })),
        monthlyData: Object.values(byMonth),
        officerWorkload,
      });
    } catch (err) {
      console.error('Analytics error:', err);
      res.status(500).json({ error: 'Unable to compute analytics.' });
    }
  },
);

app.get(
  '/api/reports/export',
  requireAuth,
  requireRole('commissioner', 'officer'),
  async (req: AuthRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const exportQuery = db
        .select({
          ticketId: complaints.ticketId,
          title: complaints.title,
          category: complaints.category,
          department: departments.nameEn,
          city: complaints.city,
          area: complaints.areaColony,
          priority: complaints.priority,
          status: complaints.status,
          isEmergency: complaints.isEmergency,
          assignedTeam: complaints.assignedTeam,
          createdAt: complaints.createdAt,
          resolvedAt: complaints.resolvedAt,
        })
        .from(complaints)
        .leftJoin(departments, eq(departments.id, complaints.departmentId));

      const rows =
        user.departmentId != null
          ? await exportQuery
              .where(
                or(
                  eq(complaints.departmentId, user.departmentId),
                  eq(complaints.assignedOfficerId, user.id),
                )!,
              )
              .orderBy(desc(complaints.createdAt))
          : await exportQuery.orderBy(desc(complaints.createdAt));

      const escapeCsv = (val: unknown) => {
        const str = String(val ?? '');
        const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
        return `"${neutralized.replace(/"/g, '""')}"`;
      };

      const header = [
        'Ticket ID',
        'Title',
        'Category',
        'Department',
        'City',
        'Area',
        'Priority',
        'Status',
        'Emergency',
        'Assigned Team',
        'Submitted At',
        'Resolved At',
      ]
        .map(escapeCsv)
        .join(',');

      const lines = rows.map((r) =>
        [
          r.ticketId,
          r.title,
          r.category,
          r.department ?? 'General',
          r.city,
          r.area,
          r.priority,
          r.status,
          r.isEmergency ? 'Yes' : 'No',
          r.assignedTeam,
          r.createdAt ? new Date(r.createdAt).toISOString() : '',
          r.resolvedAt ? new Date(r.resolvedAt).toISOString() : '',
        ]
          .map(escapeCsv)
          .join(','),
      );

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="CAR-municipal-report-${new Date().toISOString().slice(0, 10)}.csv"`,
      );
      res.send([header, ...lines].join('\n'));
    } catch (err) {
      console.error('Export report error:', err);
      res.status(500).json({ error: 'Unable to export CSV report.' });
    }
  },
);

app.get(
  '/api/staff/officers',
  requireAuth,
  requireRole('commissioner', 'officer'),
  async (req: AuthRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const rows = await db
        .select({
          id: profiles.id,
          fullName: profiles.fullName,
          email: profiles.email,
          mobile: profiles.mobile,
          role: userRoles.role,
          departmentId: profiles.departmentId,
          departmentName: departments.nameEn,
        })
        .from(profiles)
        .innerJoin(userRoles, eq(userRoles.userId, profiles.id))
        .leftJoin(departments, eq(departments.id, profiles.departmentId))
        .where(
          user.departmentId != null
            ? and(
                inArray(userRoles.role, ['officer', 'commissioner']),
                eq(profiles.departmentId, user.departmentId),
              )
            : inArray(userRoles.role, ['officer', 'commissioner']),
        );

      res.json({ staff: rows });
    } catch (err) {
      console.error('List staff error:', err);
      res.status(500).json({ error: 'Unable to fetch staff directory.' });
    }
  },
);

app.post(
  '/api/staff/invites',
  requireAuth,
  requireRole('commissioner'),
  async (req: AuthRequest, res: Response) => {
    try {
      const parsed = z
        .object({
          email: z.string().trim().email(),
          role: z.enum(['officer', 'commissioner']).default('officer'),
          departmentId: z.number().int().positive().nullable().optional(),
        })
        .safeParse(req.body);

      if (!parsed.success) {
        res.status(400).json({ error: 'Please provide a valid staff email and role.' });
        return;
      }

      const code = generateInviteCode();
      const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000);
      // A department-scoped Commissioner can only invite staff inside their own department
      const effectiveDepartmentId =
        req.authUser!.departmentId != null
          ? req.authUser!.departmentId
          : (parsed.data.departmentId ?? null);

      const [invite] = await db
        .insert(staffInvites)
        .values({
          codeHash: hashToken(code),
          email: parsed.data.email.toLowerCase(),
          role: parsed.data.role,
          departmentId: effectiveDepartmentId,
          createdBy: req.authUser!.id,
          expiresAt,
        })
        .returning();

      await logAuditEvent({
        actorId: req.authUser!.id,
        actorRole: 'commissioner',
        action: 'staff_invite_created',
        targetType: 'staff_invite',
        targetId: invite?.id ?? 0,
        details: {
          email: parsed.data.email.toLowerCase(),
          role: parsed.data.role,
          departmentId: effectiveDepartmentId,
        },
      });

      res.status(201).json({
        inviteCode: code,
        email: parsed.data.email.toLowerCase(),
        role: parsed.data.role,
        departmentId: effectiveDepartmentId,
        expiresAt,
      });
    } catch (err) {
      console.error('Create invite error:', err);
      res.status(500).json({ error: 'Unable to generate staff invite code.' });
    }
  },
);

app.get(
  '/api/audit-logs',
  requireAuth,
  requireRole('commissioner'),
  async (req: AuthRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const baseAudit = db
        .select({
          id: auditLogs.id,
          actorName: profiles.fullName,
          actorRole: auditLogs.actorRole,
          action: auditLogs.action,
          targetType: auditLogs.targetType,
          targetId: auditLogs.targetId,
          detailsJson: auditLogs.detailsJson,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .leftJoin(profiles, eq(profiles.id, auditLogs.actorId));

      const rows =
        user.departmentId != null
          ? await baseAudit
              .where(eq(auditLogs.actorId, user.id))
              .orderBy(desc(auditLogs.createdAt))
              .limit(80)
          : await baseAudit.orderBy(desc(auditLogs.createdAt)).limit(80);

      res.json({ logs: rows });
    } catch (err) {
      console.error('Audit logs error:', err);
      res.status(500).json({ error: 'Unable to fetch audit logs.' });
    }
  },
);

// ========================
// Gemini AI Assistant & 7 Functional Agents
// ========================

function handleAiError(res: Response, err: unknown, fallbackMessage: string) {
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: number }).status)
      : undefined;
  const rawMessage = err instanceof Error ? err.message : String(err);

  if (rawMessage.includes('GEMINI_API_KEY')) {
    res.status(503).json({ error: 'AI assistant service key is not configured yet.' });
    return;
  }
  if (status === 429 || rawMessage.includes('429') || rawMessage.toLowerCase().includes('rate limit')) {
    res.status(429).json({
      error:
        'AI usage limit reached on the current API key. Please retry shortly or select a higher-tier key in Settings > Secrets.',
    });
    return;
  }
  if (status === 403 || status === 401 || rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
    res.status(502).json({
      error: 'The configured AI service key could not be verified. Please check it in Settings > Secrets.',
    });
    return;
  }
  res.status(503).json({ error: fallbackMessage });
}

app.post('/api/ai/chat', aiLimiter, async (req: Request, res: Response) => {
  try {
    await withSeededDb();
    const parsed = z
      .object({
        message: z.string().trim().min(1).max(1500),
        language: z.enum(['en', 'hi', 'hinglish']).default('en'),
        history: z
          .array(
            z.object({
              role: z.enum(['user', 'assistant']),
              content: z.string().max(1500),
            }),
          )
          .max(12)
          .optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Please type a question for the C.A.R. AI Assistant.' });
      return;
    }

    const user = await resolveUserFromRequest(req);
    const kb = await db.select().from(chatbotKnowledge);

    let userContextSummary = '';
    if (user) {
      if (user.role === 'citizen') {
        const [myCount] = await db
          .select({ value: count() })
          .from(complaints)
          .where(eq(complaints.citizenId, user.id));
        userContextSummary = `Citizen ${user.fullName} from ${user.city}. Total submitted complaints: ${Number(myCount?.value ?? 0)}.`;
      } else {
        const scopeCond =
          user.departmentId != null
            ? or(eq(complaints.departmentId, user.departmentId), eq(complaints.assignedOfficerId, user.id))!
            : undefined;
        const [totalRow] = scopeCond
          ? await db.select({ value: count() }).from(complaints).where(scopeCond)
          : await db.select({ value: count() }).from(complaints);
        const [emgRow] = await db
          .select({ value: count() })
          .from(complaints)
          .where(
            scopeCond
              ? and(scopeCond, eq(complaints.isEmergency, true), ne(complaints.status, 'Closed'))
              : and(eq(complaints.isEmergency, true), ne(complaints.status, 'Closed')),
          );
        userContextSummary = `${user.role === 'commissioner' ? 'Municipal Commissioner' : 'Municipal Officer'} ${user.fullName}. ${user.departmentId != null ? 'Department-scoped' : 'City-wide'} complaints: ${Number(totalRow?.value ?? 0)}, active emergency items: ${Number(emgRow?.value ?? 0)}.`;
      }
    }

    const reply = await runChatbotAssistant({
      message: parsed.data.message,
      history: parsed.data.history ?? [],
      language: parsed.data.language,
      userRole: user?.role ?? 'guest',
      knowledgeEntries: kb,
      userContextSummary,
    });

    res.json({ reply });
  } catch (err: unknown) {
    console.error('AI chat error:', err);
    handleAiError(res, err, 'C.A.R. AI Assistant is temporarily unavailable. Please try again.');
  }
});

// Runs Agents 1–4 (Classification, Emergency Detection, Location Routing, Duplicate Detection)
app.post('/api/ai/analyze-draft', aiLimiter, requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await withSeededDb();
    const parsed = z
      .object({
        title: z.string().trim().min(4).max(160),
        description: z.string().trim().min(6).max(2000),
        category: z.string().optional(),
        city: z.string().default('New Delhi'),
        areaColony: z.string().default(''),
        landmark: z.string().default(''),
        isEmergency: z.boolean().optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a title and brief description first.' });
      return;
    }

    const allDepts = await db.select().from(departments);
    const allAreas = await db.select().from(municipalAreas);
    const openCandidates = await db
      .select({
        ticketId: complaints.ticketId,
        title: complaints.title,
        description: complaints.description,
        areaColony: complaints.areaColony,
        category: complaints.category,
        status: complaints.status,
      })
      .from(complaints)
      .where(sql`${complaints.status} NOT IN ('Closed')`)
      .orderBy(desc(complaints.createdAt))
      .limit(15);

    const triage = await runCombinedIntakeTriage({
      title: parsed.data.title,
      description: parsed.data.description,
      userCategory: parsed.data.category,
      city: parsed.data.city,
      areaColony: parsed.data.areaColony,
      landmark: parsed.data.landmark,
      isFlaggedEmergency: parsed.data.isEmergency,
      departments: allDepts.map((d) => ({
        code: d.code,
        nameEn: d.nameEn,
        description: d.description,
      })),
      areas: allAreas.map((a) => ({
        name: a.name,
        zone: a.zone,
        wardNumber: a.wardNumber,
        city: a.city,
      })),
      existingComplaints: openCandidates,
    });

    res.json(triage);
  } catch (err) {
    console.error('AI analyze draft error:', err);
    handleAiError(res, err, 'AI analysis agents are currently unavailable.');
  }
});

// Agent 5: Citizen Communication Agent
app.post(
  '/api/ai/draft-message',
  aiLimiter,
  requireAuth,
  requireRole('officer', 'commissioner'),
  async (req: AuthRequest, res: Response) => {
    try {
      const parsed = z
        .object({
          complaintId: z.number().int().positive(),
          messageType: z.enum([
            'acknowledgement',
            'progress',
            'delay',
            'resolved',
            'clarification',
          ]),
          language: z.enum(['en', 'hi', 'hinglish']).default('en'),
          officerNotes: z.string().max(600).optional(),
        })
        .safeParse(req.body);

      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid draft parameters.' });
        return;
      }

      const [c] = await db
        .select({
          citizenId: complaints.citizenId,
          departmentId: complaints.departmentId,
          assignedOfficerId: complaints.assignedOfficerId,
          ticketId: complaints.ticketId,
          title: complaints.title,
          status: complaints.status,
          expectedResolutionAt: complaints.expectedResolutionAt,
          departmentName: departments.nameEn,
        })
        .from(complaints)
        .leftJoin(departments, eq(departments.id, complaints.departmentId))
        .where(eq(complaints.id, parsed.data.complaintId))
        .limit(1);

      if (!c) {
        res.status(404).json({ error: 'Complaint not found.' });
        return;
      }
      if (!canStaffAccessComplaint(req.authUser!, c)) {
        res.status(403).json({ error: 'Not authorized for complaints outside your department.' });
        return;
      }

      const draft = await runCommunicationDraftAgent({
        ticketId: c.ticketId,
        title: c.title,
        status: c.status,
        departmentName: c.departmentName ?? 'General Civic Cell',
        messageType: parsed.data.messageType,
        language: parsed.data.language,
        officerNotes: parsed.data.officerNotes,
        expectedDate: c.expectedResolutionAt
          ? new Date(c.expectedResolutionAt).toLocaleDateString('en-IN')
          : undefined,
      });

      await db.insert(aiClassifications).values({
        complaintId: parsed.data.complaintId,
        agentType: 'communication',
        resultJson: JSON.stringify(draft),
        confidence: 0.9,
      });

      res.json({ draft });
    } catch (err) {
      console.error('Draft message agent error:', err);
      handleAiError(res, err, 'Unable to draft message right now.');
    }
  },
);

// Agent 6: Resolution Monitoring Agent
app.post(
  '/api/ai/monitor-resolutions',
  aiLimiter,
  requireAuth,
  requireRole('commissioner', 'officer'),
  async (req: AuthRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const openRows = await db
        .select({
          ticketId: complaints.ticketId,
          title: complaints.title,
          status: complaints.status,
          category: complaints.category,
          isEmergency: complaints.isEmergency,
          createdAt: complaints.createdAt,
          slaHours: departments.slaHours,
        })
        .from(complaints)
        .leftJoin(departments, eq(departments.id, complaints.departmentId))
        .where(
          user.departmentId != null
            ? and(
                sql`${complaints.status} NOT IN ('Resolved', 'Closed')`,
                or(
                  eq(complaints.departmentId, user.departmentId),
                  eq(complaints.assignedOfficerId, user.id),
                )!,
              )
            : sql`${complaints.status} NOT IN ('Resolved', 'Closed')`,
        )
        .limit(30);

      const now = Date.now();
      const input = openRows.map((r) => ({
        ticketId: r.ticketId,
        title: r.title,
        status: r.status,
        category: r.category,
        isEmergency: r.isEmergency,
        hoursOpen: Math.round((now - new Date(r.createdAt).getTime()) / 360000) / 10,
        slaHours: r.isEmergency ? 4 : (r.slaHours ?? 72),
      }));

      const result = await runResolutionMonitoringAgent({ openComplaints: input });
      res.json(result);
    } catch (err) {
      console.error('Monitor resolutions error:', err);
      handleAiError(res, err, 'Resolution monitoring agent unavailable.');
    }
  },
);

// Agent 7: Analytics Agent
app.post(
  '/api/ai/analytics-insights',
  aiLimiter,
  requireAuth,
  requireRole('commissioner'),
  async (req: AuthRequest, res: Response) => {
    try {
      const language =
        req.body?.language === 'hi' || req.body?.language === 'hinglish'
          ? req.body.language
          : 'en';

      const user = req.authUser!;
      const rows = await db
        .select({
          category: complaints.category,
          status: complaints.status,
          city: complaints.city,
          areaColony: complaints.areaColony,
          isEmergency: complaints.isEmergency,
          expectedResolutionAt: complaints.expectedResolutionAt,
        })
        .from(complaints)
        .$dynamic()
        .where(
          user.departmentId != null
            ? or(
                eq(complaints.departmentId, user.departmentId),
                eq(complaints.assignedOfficerId, user.id),
              )!
            : undefined,
        );

      const now = Date.now();
      const total = rows.length;
      const resolved = rows.filter((r) => r.status === 'Resolved' || r.status === 'Closed').length;
      const emergencies = rows.filter((r) => r.isEmergency).length;
      const overdue = rows.filter(
        (r) =>
          r.status !== 'Resolved' &&
          r.status !== 'Closed' &&
          r.expectedResolutionAt &&
          new Date(r.expectedResolutionAt).getTime() < now,
      ).length;

      const byCat: Record<string, number> = {};
      const byCity: Record<string, number> = {};
      for (const r of rows) {
        byCat[r.category] = (byCat[r.category] ?? 0) + 1;
        byCity[r.city] = (byCity[r.city] ?? 0) + 1;
      }

      const metricsSummary = `Total complaints: ${total}, Resolved/Closed: ${resolved}, Pending: ${total - resolved}, Emergency flagged: ${emergencies}, Overdue past SLA: ${overdue}. Categories: ${JSON.stringify(byCat)}. Cities: ${JSON.stringify(byCity)}.`;

      const insights = await runAnalyticsAgent({ metricsSummary, language });
      res.json(insights);
    } catch (err) {
      console.error('Analytics agent error:', err);
      handleAiError(res, err, 'Analytics agent unavailable.');
    }
  },
);

// ========================
// Vite Dev / Static Prod Server
// ========================

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env['PORT'] ?? 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`C.A.R. server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
