import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  nameEn: text('name_en').notNull(),
  nameHi: text('name_hi').notNull(),
  nameHinglish: text('name_hinglish').notNull(),
  description: text('description').notNull().default(''),
  slaHours: integer('sla_hours').notNull().default(72),
  headOfficerName: text('head_officer_name').notNull().default(''),
  contactEmail: text('contact_email').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const municipalAreas = pgTable('municipal_areas', {
  id: serial('id').primaryKey(),
  city: text('city').notNull(),
  name: text('name').notNull(),
  zone: text('zone').notNull(),
  wardNumber: text('ward_number').notNull(),
  centerLat: doublePrecision('center_lat').notNull(),
  centerLng: doublePrecision('center_lng').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const profiles = pgTable(
  'profiles',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash'),
    fullName: text('full_name').notNull(),
    mobile: text('mobile').notNull().default(''),
    address: text('address').notNull().default(''),
    city: text('city').notNull().default('New Delhi'),
    areaColony: text('area_colony').notNull().default(''),
    language: text('language').notNull().default('en'),
    departmentId: integer('department_id').references(() => departments.id, {
      onDelete: 'set null',
    }),
    avatarUrl: text('avatar_url').notNull().default(''),
    isGuest: boolean('is_guest').notNull().default(false),
    onboardingDone: boolean('onboarding_done').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('profiles_email_idx').on(table.email)],
);

export const userRoles = pgTable('user_roles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  role: text('role').notNull().default('citizen'), // 'citizen' | 'officer' | 'commissioner'
  grantedBy: integer('granted_by').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userSessions = pgTable(
  'user_sessions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('user_sessions_user_idx').on(table.userId)],
);

export const passwordResets = pgTable('password_resets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const staffInvites = pgTable('staff_invites', {
  id: serial('id').primaryKey(),
  codeHash: text('code_hash').notNull().unique(),
  email: text('email').notNull(),
  role: text('role').notNull().default('officer'), // 'officer' | 'commissioner'
  departmentId: integer('department_id').references(() => departments.id, {
    onDelete: 'set null',
  }),
  createdBy: integer('created_by')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  usedAt: timestamp('used_at'),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const complaints = pgTable(
  'complaints',
  {
    id: serial('id').primaryKey(),
    ticketId: text('ticket_id').notNull().unique(),
    citizenId: integer('citizen_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    category: text('category').notNull(),
    city: text('city').notNull(),
    areaColony: text('area_colony').notNull(),
    landmark: text('landmark').notNull().default(''),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    priority: text('priority').notNull().default('medium'), // 'low' | 'medium' | 'high' | 'emergency'
    isEmergency: boolean('is_emergency').notNull().default(false),
    status: text('status').notNull().default('Submitted'),
    departmentId: integer('department_id').references(() => departments.id, {
      onDelete: 'set null',
    }),
    areaId: integer('area_id').references(() => municipalAreas.id, {
      onDelete: 'set null',
    }),
    assignedOfficerId: integer('assigned_officer_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    assignedTeam: text('assigned_team').notNull().default(''),
    expectedResolutionAt: timestamp('expected_resolution_at'),
    resolvedAt: timestamp('resolved_at'),
    escalatedAt: timestamp('escalated_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('complaints_citizen_idx').on(table.citizenId),
    index('complaints_department_idx').on(table.departmentId),
    index('complaints_status_idx').on(table.status),
    index('complaints_emergency_idx').on(table.isEmergency),
  ],
);

export const complaintImages = pgTable('complaint_images', {
  id: serial('id').primaryKey(),
  complaintId: integer('complaint_id')
    .references(() => complaints.id, { onDelete: 'cascade' })
    .notNull(),
  uploadedBy: integer('uploaded_by')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  dataUrl: text('data_url').notNull(),
  kind: text('kind').notNull().default('evidence'), // 'evidence' | 'completion' | 'document'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const complaintAssignments = pgTable('complaint_assignments', {
  id: serial('id').primaryKey(),
  complaintId: integer('complaint_id')
    .references(() => complaints.id, { onDelete: 'cascade' })
    .notNull(),
  departmentId: integer('department_id').references(() => departments.id, {
    onDelete: 'set null',
  }),
  officerId: integer('officer_id').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  assignedBy: integer('assigned_by').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  teamName: text('team_name').notNull().default(''),
  note: text('note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const complaintMessages = pgTable(
  'complaint_messages',
  {
    id: serial('id').primaryKey(),
    complaintId: integer('complaint_id')
      .references(() => complaints.id, { onDelete: 'cascade' })
      .notNull(),
    senderId: integer('sender_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    senderRole: text('sender_role').notNull(),
    body: text('body').notNull(),
    isInternalNote: boolean('is_internal_note').notNull().default(false),
    attachmentDataUrl: text('attachment_data_url'),
    attachmentName: text('attachment_name'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('complaint_messages_complaint_idx').on(table.complaintId)],
);

export const complaintStatusHistory = pgTable('complaint_status_history', {
  id: serial('id').primaryKey(),
  complaintId: integer('complaint_id')
    .references(() => complaints.id, { onDelete: 'cascade' })
    .notNull(),
  changedBy: integer('changed_by').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  fromStatus: text('from_status'),
  toStatus: text('to_status').notNull(),
  note: text('note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    complaintId: integer('complaint_id').references(() => complaints.id, {
      onDelete: 'cascade',
    }),
    type: text('type').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('notifications_user_idx').on(table.userId)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorId: integer('actor_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    actorRole: text('actor_role').notNull().default('system'),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    detailsJson: text('details_json').notNull().default('{}'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('audit_logs_created_idx').on(table.createdAt)],
);

export const aiClassifications = pgTable('ai_classifications', {
  id: serial('id').primaryKey(),
  complaintId: integer('complaint_id').references(() => complaints.id, {
    onDelete: 'cascade',
  }),
  agentType: text('agent_type').notNull(),
  resultJson: text('result_json').notNull(),
  confidence: doublePrecision('confidence').notNull().default(0.85),
  reviewedByHuman: boolean('reviewed_by_human').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const chatbotKnowledge = pgTable('chatbot_knowledge', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  topic: text('topic').notNull(),
  titleEn: text('title_en').notNull(),
  contentEn: text('content_en').notNull(),
  contentHi: text('content_hi').notNull(),
  contentHinglish: text('content_hinglish').notNull(),
  audienceRole: text('audience_role').notNull().default('all'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const emergencyAlerts = pgTable('emergency_alerts', {
  id: serial('id').primaryKey(),
  complaintId: integer('complaint_id')
    .references(() => complaints.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  severity: text('severity').notNull().default('critical'),
  acknowledgedBy: integer('acknowledged_by').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  acknowledgedAt: timestamp('acknowledged_at'),
  dispatchedTeam: text('dispatched_team').notNull().default(''),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const profilesRelations = relations(profiles, ({ one, many }) => ({
  roleRecord: one(userRoles, {
    fields: [profiles.id],
    references: [userRoles.userId],
  }),
  department: one(departments, {
    fields: [profiles.departmentId],
    references: [departments.id],
  }),
  complaints: many(complaints),
  notifications: many(notifications),
}));

export const complaintsRelations = relations(complaints, ({ one, many }) => ({
  citizen: one(profiles, {
    fields: [complaints.citizenId],
    references: [profiles.id],
  }),
  department: one(departments, {
    fields: [complaints.departmentId],
    references: [departments.id],
  }),
  area: one(municipalAreas, {
    fields: [complaints.areaId],
    references: [municipalAreas.id],
  }),
  images: many(complaintImages),
  messages: many(complaintMessages),
  history: many(complaintStatusHistory),
  aiLogs: many(aiClassifications),
}));
