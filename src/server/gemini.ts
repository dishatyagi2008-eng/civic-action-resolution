import { GoogleGenAI } from '@google/genai';

const MODEL_TEXT = 'gemini-3.5-flash-lite';

let cachedClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 20000,
        retryOptions: { attempts: 1 },
      },
    });
  }
  return cachedClient;
}

export interface ClassificationResult {
  suggestedCategory: string;
  suggestedDepartmentCode: string;
  departmentName: string;
  suggestedPriority: 'low' | 'medium' | 'high' | 'emergency';
  rationale: string;
  confidence: number;
}

export interface EmergencyCheckResult {
  isLikelyEmergency: boolean;
  severity: 'normal' | 'elevated' | 'high' | 'critical';
  riskFlags: string[];
  immediateAdvice: string;
  recommend112: boolean;
  confidence: number;
}

export interface RoutingResult {
  matchedDepartmentCode: string;
  matchedAreaName: string | null;
  jurisdictionNote: string;
  confidence: number;
}

export interface DuplicateCheckResult {
  potentialDuplicates: Array<{
    ticketId: string;
    title: string;
    status: string;
    reason: string;
    similarityScore: number;
  }>;
  summary: string;
  confidence: number;
}

export interface DraftMessageResult {
  subject: string;
  messageBody: string;
  tone: string;
}

export interface EscalationRecommendation {
  ticketId: string;
  title: string;
  hoursOpen: number;
  slaHours: number;
  urgency: 'warning' | 'overdue' | 'critical';
  recommendation: string;
}

export async function runClassificationAgent(params: {
  title: string;
  description: string;
  userCategory?: string;
  departmentsList: Array<{ code: string; nameEn: string; description: string }>;
}): Promise<ClassificationResult> {
  const ai = getGeminiClient();
  const deptCatalog = params.departmentsList
    .map((d) => `${d.code}: ${d.nameEn} (${d.description})`)
    .join('\n');

  const interaction = await ai.interactions.create({
    model: MODEL_TEXT,
    system_instruction:
      'You are the C.A.R. (Civic Action & Resolution) Complaint Classification Agent for Indian municipalities. Classify the grievance into the most accurate category and department code from the provided list. Keep decisions advisory for human officers.',
    input: `Departments:\n${deptCatalog}\n\nComplaint Title: ${params.title}\nDescription: ${params.description}\nUser Selected Category: ${params.userCategory || 'Not specified'}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          suggestedCategory: {
            type: 'string',
            enum: [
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
            ],
          },
          suggestedDepartmentCode: { type: 'string' },
          departmentName: { type: 'string' },
          suggestedPriority: {
            type: 'string',
            enum: ['low', 'medium', 'high', 'emergency'],
          },
          rationale: { type: 'string' },
          confidence: { type: 'number' },
        },
        required: [
          'suggestedCategory',
          'suggestedDepartmentCode',
          'departmentName',
          'suggestedPriority',
          'rationale',
          'confidence',
        ],
      },
    },
  });

  return JSON.parse(interaction.output_text || '{}') as ClassificationResult;
}

export async function runEmergencyDetectionAgent(params: {
  title: string;
  description: string;
  category: string;
  isFlaggedEmergency?: boolean;
}): Promise<EmergencyCheckResult> {
  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: MODEL_TEXT,
    system_instruction:
      'You are the C.A.R. Emergency Detection Agent for Indian municipal civic platforms. Assess whether a complaint describes a serious public safety hazard (live wire, gas leak, fire hazard, open manhole on highway, severe flooding, structural collapse, burst water main flooding road). Always set recommend112 to true for any life-threatening hazard and remind citizens that C.A.R. is not a replacement for India emergency number 112.',
    input: `Title: ${params.title}\nCategory: ${params.category}\nUser flagged emergency: ${params.isFlaggedEmergency ? 'Yes' : 'No'}\nDescription: ${params.description}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          isLikelyEmergency: { type: 'boolean' },
          severity: {
            type: 'string',
            enum: ['normal', 'elevated', 'high', 'critical'],
          },
          riskFlags: {
            type: 'array',
            items: { type: 'string' },
          },
          immediateAdvice: { type: 'string' },
          recommend112: { type: 'boolean' },
          confidence: { type: 'number' },
        },
        required: [
          'isLikelyEmergency',
          'severity',
          'riskFlags',
          'immediateAdvice',
          'recommend112',
          'confidence',
        ],
      },
    },
  });

  return JSON.parse(interaction.output_text || '{}') as EmergencyCheckResult;
}

export async function runLocationRoutingAgent(params: {
  city: string;
  areaColony: string;
  landmark: string;
  category: string;
  areas: Array<{ name: string; zone: string; wardNumber: string; city: string }>;
  departments: Array<{ code: string; nameEn: string }>;
}): Promise<RoutingResult> {
  const ai = getGeminiClient();
  const areaList = params.areas
    .map((a) => `${a.name} (${a.city}, ${a.zone}, Ward ${a.wardNumber})`)
    .join('\n');
  const deptList = params.departments.map((d) => `${d.code}: ${d.nameEn}`).join('\n');

  const interaction = await ai.interactions.create({
    model: MODEL_TEXT,
    system_instruction:
      'You are the C.A.R. Location Routing Agent. Match the citizen location and category to the most appropriate municipal ward/area and responsible department code from the supplied lists.',
    input: `City: ${params.city}\nArea/Colony: ${params.areaColony}\nLandmark: ${params.landmark}\nCategory: ${params.category}\n\nKnown Wards:\n${areaList}\n\nDepartments:\n${deptList}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          matchedDepartmentCode: { type: 'string' },
          matchedAreaName: { type: 'string' },
          jurisdictionNote: { type: 'string' },
          confidence: { type: 'number' },
        },
        required: [
          'matchedDepartmentCode',
          'matchedAreaName',
          'jurisdictionNote',
          'confidence',
        ],
      },
    },
  });

  return JSON.parse(interaction.output_text || '{}') as RoutingResult;
}

export async function runDuplicateDetectionAgent(params: {
  title: string;
  description: string;
  areaColony: string;
  category: string;
  existingComplaints: Array<{
    ticketId: string;
    title: string;
    description: string;
    areaColony: string;
    category: string;
    status: string;
  }>;
}): Promise<DuplicateCheckResult> {
  if (params.existingComplaints.length === 0) {
    return {
      potentialDuplicates: [],
      summary: 'No existing open complaints in this area to compare against.',
      confidence: 1,
    };
  }

  const ai = getGeminiClient();
  const candidates = params.existingComplaints
    .slice(0, 15)
    .map(
      (c) =>
        `[${c.ticketId}] (${c.status}) ${c.category} @ ${c.areaColony}: ${c.title} — ${c.description.slice(0, 120)}`,
    )
    .join('\n');

  const interaction = await ai.interactions.create({
    model: MODEL_TEXT,
    system_instruction:
      'You are the C.A.R. Duplicate Detection Agent. Identify whether the new complaint likely describes the exact same civic problem as any existing open complaint listed below. Only include genuinely similar items (similarityScore >= 0.65).',
    input: `New Complaint:\nCategory: ${params.category}\nArea: ${params.areaColony}\nTitle: ${params.title}\nDescription: ${params.description}\n\nExisting Open Complaints:\n${candidates}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          potentialDuplicates: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                ticketId: { type: 'string' },
                title: { type: 'string' },
                status: { type: 'string' },
                reason: { type: 'string' },
                similarityScore: { type: 'number' },
              },
              required: ['ticketId', 'title', 'status', 'reason', 'similarityScore'],
            },
          },
          summary: { type: 'string' },
          confidence: { type: 'number' },
        },
        required: ['potentialDuplicates', 'summary', 'confidence'],
      },
    },
  });

  return JSON.parse(interaction.output_text || '{}') as DuplicateCheckResult;
}

export async function runCommunicationDraftAgent(params: {
  ticketId: string;
  title: string;
  status: string;
  departmentName: string;
  messageType: 'acknowledgement' | 'progress' | 'delay' | 'resolved' | 'clarification';
  language: 'en' | 'hi' | 'hinglish';
  officerNotes?: string;
  expectedDate?: string;
}): Promise<DraftMessageResult> {
  const ai = getGeminiClient();
  const langLabel =
    params.language === 'hi'
      ? 'Hindi (Devanagari script)'
      : params.language === 'hinglish'
        ? 'Hinglish (Hindi written in Latin script mixed naturally with English civic terms)'
        : 'clear, polite formal Indian English';

  const interaction = await ai.interactions.create({
    model: MODEL_TEXT,
    system_instruction: `You are the C.A.R. Citizen Communication Agent. Draft a respectful, empathetic, transparent municipal officer update message in ${langLabel}. Never promise actions outside municipal authority.`,
    input: `Complaint ID: ${params.ticketId}\nTitle: ${params.title}\nCurrent Status: ${params.status}\nDepartment: ${params.departmentName}\nMessage Type: ${params.messageType}\nEstimated Resolution Date: ${params.expectedDate || 'To be confirmed'}\nOfficer Notes: ${params.officerNotes || 'Routine processing'}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          subject: { type: 'string' },
          messageBody: { type: 'string' },
          tone: { type: 'string' },
        },
        required: ['subject', 'messageBody', 'tone'],
      },
    },
  });

  return JSON.parse(interaction.output_text || '{}') as DraftMessageResult;
}

export async function runResolutionMonitoringAgent(params: {
  openComplaints: Array<{
    ticketId: string;
    title: string;
    status: string;
    category: string;
    isEmergency: boolean;
    hoursOpen: number;
    slaHours: number;
  }>;
}): Promise<{ summary: string; recommendations: EscalationRecommendation[] }> {
  if (params.openComplaints.length === 0) {
    return {
      summary: 'No open complaints currently require SLA escalation review.',
      recommendations: [],
    };
  }

  const ai = getGeminiClient();
  const rows = params.openComplaints
    .slice(0, 20)
    .map(
      (c) =>
        `${c.ticketId} | ${c.isEmergency ? 'EMERGENCY' : 'STD'} | ${c.status} | ${c.category} | Open ${c.hoursOpen}h / SLA ${c.slaHours}h | ${c.title}`,
    )
    .join('\n');

  const interaction = await ai.interactions.create({
    model: MODEL_TEXT,
    system_instruction:
      'You are the C.A.R. Resolution Monitoring Agent for the Municipal Commissioner. Analyze open complaints against their SLA hours and highlight any approaching deadline, overdue, or critical emergency items requiring human escalation.',
    input: `Open Complaints:\n${rows}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          recommendations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                ticketId: { type: 'string' },
                title: { type: 'string' },
                hoursOpen: { type: 'number' },
                slaHours: { type: 'number' },
                urgency: { type: 'string', enum: ['warning', 'overdue', 'critical'] },
                recommendation: { type: 'string' },
              },
              required: [
                'ticketId',
                'title',
                'hoursOpen',
                'slaHours',
                'urgency',
                'recommendation',
              ],
            },
          },
        },
        required: ['summary', 'recommendations'],
      },
    },
  });

  return JSON.parse(interaction.output_text || '{}');
}

export async function runAnalyticsAgent(params: {
  metricsSummary: string;
  language: 'en' | 'hi' | 'hinglish';
}): Promise<{ headline: string; findings: string[]; actionItems: string[] }> {
  const ai = getGeminiClient();
  const langLabel =
    params.language === 'hi'
      ? 'Hindi (Devanagari)'
      : params.language === 'hinglish'
        ? 'Hinglish'
        : 'English';

  const interaction = await ai.interactions.create({
    model: MODEL_TEXT,
    system_instruction: `You are the C.A.R. Analytics Agent. Produce concise, evidence-based civic governance insights strictly grounded in the real database statistics provided below. Do not invent numbers. Respond in ${langLabel}.`,
    input: params.metricsSummary,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          headline: { type: 'string' },
          findings: { type: 'array', items: { type: 'string' } },
          actionItems: { type: 'array', items: { type: 'string' } },
        },
        required: ['headline', 'findings', 'actionItems'],
      },
    },
  });

  return JSON.parse(interaction.output_text || '{}');
}

export async function runChatbotAssistant(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  language: 'en' | 'hi' | 'hinglish';
  userRole: 'guest' | 'citizen' | 'officer' | 'commissioner';
  knowledgeEntries: Array<{
    titleEn: string;
    contentEn: string;
    contentHi: string;
    contentHinglish: string;
  }>;
  userContextSummary?: string;
}): Promise<string> {
  const ai = getGeminiClient();

  const kbText = params.knowledgeEntries
    .map((k) => {
      const body =
        params.language === 'hi'
          ? k.contentHi
          : params.language === 'hinglish'
            ? k.contentHinglish
            : k.contentEn;
      return `## ${k.titleEn}\n${body}`;
    })
    .join('\n\n');

  const langRule =
    params.language === 'hi'
      ? 'Always respond in polite, clear Hindi (Devanagari script).'
      : params.language === 'hinglish'
        ? 'Always respond in natural Hinglish (Hindi written in Roman/Latin script mixed cleanly with English civic terms).'
        : 'Always respond in clear, helpful English.';

  const systemInstruction = `You are the C.A.R. AI ASSISTANT for C.A.R. (Civic Action & Resolution), India's AI-powered municipal civic grievance management platform.
Official tagline: "Every Complaint Matters. Every Response Counts. Every City Deserves Better."
Caller role: ${params.userRole}.
${langRule}

Rules:
- Strictly use the official C.A.R. knowledge base below. Do NOT invent unbuilt features or reveal any private complaint details of other citizens.
- Never refer to any name other than C.A.R. (Civic Action & Resolution).
- For any life-threatening emergency, immediately remind the user to dial India's emergency number 112. C.A.R. is not a replacement for emergency services.
- Keep answers crisp, structured, and actionable (2–5 short sentences or compact bullet points).

${params.userContextSummary ? `Authorized Caller Summary:\n${params.userContextSummary}\n` : ''}
Official C.A.R. Knowledge Base:
${kbText}`;

  const inputSteps: Array<
    | { type: 'user_input'; content: Array<{ type: 'text'; text: string }> }
    | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> }
  > = [];

  for (const h of params.history.slice(-8)) {
    inputSteps.push({
      type: h.role === 'user' ? 'user_input' : 'model_output',
      content: [{ type: 'text', text: h.content }],
    });
  }
  inputSteps.push({
    type: 'user_input',
    content: [{ type: 'text', text: params.message }],
  });

  const interaction = await ai.interactions.create({
    model: MODEL_TEXT,
    system_instruction: systemInstruction,
    input: inputSteps,
    generation_config: { thinking_level: 'minimal' },
    store: false,
  });

  return interaction.output_text || 'I could not generate a response right now. Please try again.';
}

export async function runCombinedIntakeTriage(params: {
  title: string;
  description: string;
  userCategory?: string;
  city: string;
  areaColony: string;
  landmark: string;
  isFlaggedEmergency?: boolean;
  departments: Array<{ code: string; nameEn: string; description: string }>;
  areas: Array<{ name: string; zone: string; wardNumber: string; city: string }>;
  existingComplaints: Array<{
    ticketId: string;
    title: string;
    description: string;
    areaColony: string;
    category: string;
    status: string;
  }>;
}): Promise<{
  classification: ClassificationResult;
  emergency: EmergencyCheckResult;
  routing: RoutingResult;
  duplicates: DuplicateCheckResult;
}> {
  const ai = getGeminiClient();
  const deptCatalog = params.departments
    .map((d) => `${d.code}: ${d.nameEn} (${d.description})`)
    .join('\n');
  const areaList = params.areas
    .map((a) => `${a.name} (${a.city}, ${a.zone}, Ward ${a.wardNumber})`)
    .join('\n');
  const candidates =
    params.existingComplaints.length === 0
      ? 'None'
      : params.existingComplaints
          .slice(0, 12)
          .map(
            (c) =>
              `[${c.ticketId}] (${c.status}) ${c.category} @ ${c.areaColony}: ${c.title} — ${c.description.slice(0, 100)}`,
          )
          .join('\n');

  const interaction = await ai.interactions.create({
    model: MODEL_TEXT,
    system_instruction:
      'You are the C.A.R. (Civic Action & Resolution) Multi-Agent Intake Triage Suite for Indian municipalities. In one structured response perform all 4 agents: (1) Classification, (2) Emergency Detection (always set recommend112=true for any life-threatening hazard and remind citizens C.A.R. is not a replacement for India emergency number 112), (3) Location Routing to the best matching ward/area and department code, and (4) Duplicate Detection against existing open complaints (only list items with similarityScore >= 0.65). Keep decisions advisory for human officers.',
    input: `Departments:\n${deptCatalog}\n\nKnown Wards:\n${areaList}\n\nNew Complaint:\nTitle: ${params.title}\nDescription: ${params.description}\nUser Category: ${params.userCategory || 'Not specified'}\nCity: ${params.city}\nArea/Colony: ${params.areaColony}\nLandmark: ${params.landmark}\nUser Flagged Emergency: ${params.isFlaggedEmergency ? 'Yes' : 'No'}\n\nExisting Open Complaints:\n${candidates}`,
    generation_config: { thinking_level: 'minimal' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          classification: {
            type: 'object',
            properties: {
              suggestedCategory: {
                type: 'string',
                enum: [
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
                ],
              },
              suggestedDepartmentCode: { type: 'string' },
              departmentName: { type: 'string' },
              suggestedPriority: {
                type: 'string',
                enum: ['low', 'medium', 'high', 'emergency'],
              },
              rationale: { type: 'string' },
              confidence: { type: 'number' },
            },
            required: [
              'suggestedCategory',
              'suggestedDepartmentCode',
              'departmentName',
              'suggestedPriority',
              'rationale',
              'confidence',
            ],
          },
          emergency: {
            type: 'object',
            properties: {
              isLikelyEmergency: { type: 'boolean' },
              severity: {
                type: 'string',
                enum: ['normal', 'elevated', 'high', 'critical'],
              },
              riskFlags: { type: 'array', items: { type: 'string' } },
              immediateAdvice: { type: 'string' },
              recommend112: { type: 'boolean' },
              confidence: { type: 'number' },
            },
            required: [
              'isLikelyEmergency',
              'severity',
              'riskFlags',
              'immediateAdvice',
              'recommend112',
              'confidence',
            ],
          },
          routing: {
            type: 'object',
            properties: {
              matchedDepartmentCode: { type: 'string' },
              matchedAreaName: { type: 'string' },
              jurisdictionNote: { type: 'string' },
              confidence: { type: 'number' },
            },
            required: [
              'matchedDepartmentCode',
              'matchedAreaName',
              'jurisdictionNote',
              'confidence',
            ],
          },
          duplicates: {
            type: 'object',
            properties: {
              potentialDuplicates: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    ticketId: { type: 'string' },
                    title: { type: 'string' },
                    status: { type: 'string' },
                    reason: { type: 'string' },
                    similarityScore: { type: 'number' },
                  },
                  required: ['ticketId', 'title', 'status', 'reason', 'similarityScore'],
                },
              },
              summary: { type: 'string' },
              confidence: { type: 'number' },
            },
            required: ['potentialDuplicates', 'summary', 'confidence'],
          },
        },
        required: ['classification', 'emergency', 'routing', 'duplicates'],
      },
    },
  });

  return JSON.parse(interaction.output_text || '{}');
}
