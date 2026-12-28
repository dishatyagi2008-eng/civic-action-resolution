export type LanguageCode = 'en' | 'hi' | 'hinglish';
export type UserRole = 'citizen' | 'officer' | 'commissioner';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  mobile: string;
  address: string;
  city: string;
  areaColony: string;
  language: LanguageCode;
  departmentId: number | null;
  avatarUrl: string;
  onboardingDone: boolean;
  role: UserRole;
  authMethod: 'firebase' | 'session';
}

export interface Department {
  id: number;
  code: string;
  nameEn: string;
  nameHi: string;
  nameHinglish: string;
  description: string;
  slaHours: number;
  headOfficerName: string;
  contactEmail: string;
}

export interface MunicipalArea {
  id: number;
  city: string;
  name: string;
  zone: string;
  wardNumber: string;
  centerLat: number;
  centerLng: number;
}

export interface ComplaintImage {
  id: number;
  fileName: string;
  mimeType?: string;
  dataUrl: string;
  kind: 'evidence' | 'completion' | 'document' | string;
}

export interface ComplaintSummary {
  id: number;
  ticketId: string;
  citizenId: number;
  citizenName?: string | null;
  citizenEmail?: string;
  citizenMobile?: string;
  title: string;
  description: string;
  category: string;
  city: string;
  areaColony: string;
  landmark: string;
  latitude: number | null;
  longitude: number | null;
  priority: 'low' | 'medium' | 'high' | 'emergency' | string;
  isEmergency: boolean;
  status: string;
  departmentId: number | null;
  departmentName: string | null;
  departmentCode: string | null;
  assignedOfficerId: number | null;
  assignedOfficer?: { id: number; fullName: string; email: string } | null;
  assignedTeam: string;
  expectedResolutionAt: string | null;
  resolvedAt: string | null;
  escalatedAt: string | null;
  createdAt: string;
  updatedAt: string;
  images?: ComplaintImage[];
  latestMessage?: { body: string; senderRole: string; createdAt: string } | null;
}

export interface ComplaintMessage {
  id: number;
  senderId: number;
  senderName: string | null;
  senderRole: string;
  body: string;
  isInternalNote: boolean;
  attachmentDataUrl: string | null;
  attachmentName: string | null;
  createdAt: string;
}

export interface StatusHistoryItem {
  id: number;
  fromStatus: string | null;
  toStatus: string;
  note: string;
  changedByName: string | null;
  createdAt: string;
}

export interface AppNotification {
  id: number;
  complaintId: number | null;
  type: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export interface AnalyticsPayload {
  summary: {
    total: number;
    pending: number;
    resolved: number;
    emergency: number;
    overdue: number;
    avgResolutionHours: number;
  };
  categoryData: Array<{ name: string; value: number }>;
  areaData: Array<{ area: string; city: string; total: number; resolved: number; emergency: number }>;
  departmentData: Array<{ name: string; code: string; total: number; resolved: number; overdue: number }>;
  statusData: Array<{ name: string; value: number }>;
  monthlyData: Array<{ month: string; total: number; resolved: number; emergency: number }>;
  officerWorkload: Array<{
    id: number;
    fullName: string;
    email: string;
    role: string;
    departmentId: number | null;
    assignedCount: number;
    resolvedCount: number;
  }>;
}

export interface PublicOverview {
  stats: {
    totalComplaints: number;
    resolvedComplaints: number;
    activeComplaints: number;
    emergencyComplaints: number;
    departmentsCount: number;
    areasCount: number;
  };
  departments: Department[];
  areas: MunicipalArea[];
  categories: string[];
  statuses: string[];
  hasCommissioner: boolean;
  commissionerClaimProtected: boolean;
  recentPublic: Array<{
    id: number;
    ticketId: string;
    category: string;
    city: string;
    areaColony: string;
    status: string;
    priority: string;
    isEmergency: boolean;
    latitude: number | null;
    longitude: number | null;
    createdAt: string;
  }>;
}

export type AppRoute =
  | 'landing'
  | 'about'
  | 'how-it-works'
  | 'login'
  | 'signup'
  | 'forgot-password'
  | 'welcome'
  | 'tour'
  | 'dashboard'
  | 'report'
  | 'emergency'
  | 'my-complaints'
  | 'complaint-detail'
  | 'communication'
  | 'notifications'
  | 'chatbot'
  | 'officer-dashboard'
  | 'emergency-queue'
  | 'commissioner-dashboard'
  | 'analytics'
  | 'reports'
  | 'profile'
  | 'settings'
  | 'help';

export const STATUS_STEPS = [
  'Submitted',
  'Received',
  'Under Review',
  'Assigned',
  'In Progress',
  'Awaiting Citizen Information',
  'Resolved',
  'Closed',
  'Reopened',
] as const;

export const CATEGORIES = [
  'Water Leakage',
  'Road Damage and Potholes',
  'Garbage Management',
  'Drainage and Sewer Problems',
  'Streetlight Issues',
  'Public Infrastructure Electricity Issues',
  'Public Sanitation',
  'Fire-related Infrastructure Hazards',
  'Public Property Damage',
  'Other Civic Issues',
] as const;
