import { count, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  aiClassifications,
  chatbotKnowledge,
  complaintMessages,
  complaints,
  complaintStatusHistory,
  departments,
  emergencyAlerts,
  municipalAreas,
  profiles,
  userRoles,
} from '../db/schema.ts';

let seededOnce = false;

export const OFFICIAL_CATEGORIES = [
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

export const COMPLAINT_STATUSES = [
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

const SEED_DEPARTMENTS = [
  {
    code: 'WATER',
    nameEn: 'Water Supply & Pipeline Board',
    nameHi: 'जल आपूर्ति एवं पाइपलाइन बोर्ड',
    nameHinglish: 'Water Supply aur Pipeline Board',
    description: 'Potable water supply, burst mains, valve leaks, and low pressure.',
    slaHours: 24,
    headOfficerName: 'R. K. Deshmukh',
    contactEmail: 'water@car-municipal.gov.in',
  },
  {
    code: 'ROADS',
    nameEn: 'Public Works & Road Maintenance',
    nameHi: 'लोक निर्माण एवं सड़क रखरखाव विभाग',
    nameHinglish: 'Public Works aur Road Maintenance Vibhag',
    description: 'Potholes, asphalt resurfacing, footpaths, and road safety markings.',
    slaHours: 72,
    headOfficerName: 'Ananya Verma',
    contactEmail: 'roads@car-municipal.gov.in',
  },
  {
    code: 'SWM',
    nameEn: 'Solid Waste Management',
    nameHi: 'ठोस अपशिष्ट प्रबंधन विभाग',
    nameHinglish: 'Solid Waste aur Garbage Management',
    description: 'Door-to-door garbage collection, overflowing bins, and waste segregation.',
    slaHours: 24,
    headOfficerName: 'Suresh Nair',
    contactEmail: 'waste@car-municipal.gov.in',
  },
  {
    code: 'DRAIN',
    nameEn: 'Stormwater Drainage & Sewerage',
    nameHi: 'वर्षा जल निकासी एवं सीवरेज विभाग',
    nameHinglish: 'Drainage aur Sewer Department',
    description: 'Blocked drains, sewer overflow, waterlogging, and manhole repairs.',
    slaHours: 36,
    headOfficerName: 'Prakash Yadav',
    contactEmail: 'drainage@car-municipal.gov.in',
  },
  {
    code: 'LIGHT',
    nameEn: 'Municipal Street Lighting Division',
    nameHi: 'नगर स्ट्रीट लाइट प्रभाग',
    nameHinglish: 'Street Lighting Division',
    description: 'LED streetlight outages, dark corridors, and timer faults.',
    slaHours: 48,
    headOfficerName: 'Meera Iyer',
    contactEmail: 'lighting@car-municipal.gov.in',
  },
  {
    code: 'ELEC',
    nameEn: 'Civic Electrical Infrastructure',
    nameHi: 'नागरिक विद्युत अवसंरचना विभाग',
    nameHinglish: 'Civic Electrical Infrastructure',
    description: 'Public junction boxes, sagging cables, poles, and park electricity.',
    slaHours: 12,
    headOfficerName: 'Vikram Rathore',
    contactEmail: 'electrical@car-municipal.gov.in',
  },
  {
    code: 'SAN',
    nameEn: 'Public Health & Sanitation',
    nameHi: 'लोक स्वास्थ्य एवं स्वच्छता विभाग',
    nameHinglish: 'Public Health aur Sanitation',
    description: 'Public toilets, market sanitation, fogging, and hygiene drives.',
    slaHours: 48,
    headOfficerName: 'Dr. Kavita Joshi',
    contactEmail: 'sanitation@car-municipal.gov.in',
  },
  {
    code: 'FIRE',
    nameEn: 'Fire Safety & Hazard Inspection',
    nameHi: 'अग्नि सुरक्षा एवं जोखिम निरीक्षण',
    nameHinglish: 'Fire Safety aur Hazard Inspection',
    description: 'Damaged fire hydrants, blocked exits, and civic fire-infrastructure hazards.',
    slaHours: 6,
    headOfficerName: 'Rajeshwar Singh',
    contactEmail: 'firesafety@car-municipal.gov.in',
  },
  {
    code: 'PROP',
    nameEn: 'Civic Property & Parks Cell',
    nameHi: 'नागरिक संपत्ति एवं उद्यान प्रकोष्ठ',
    nameHinglish: 'Civic Property aur Parks Cell',
    description: 'Vandalized bus shelters, park benches, signage, and community halls.',
    slaHours: 96,
    headOfficerName: 'Neha Kulkarni',
    contactEmail: 'property@car-municipal.gov.in',
  },
  {
    code: 'GEN',
    nameEn: 'General Civic Grievance Cell',
    nameHi: 'सामान्य नागरिक शिकायत प्रकोष्ठ',
    nameHinglish: 'General Civic Grievance Cell',
    description: 'Cross-departmental civic requests and general municipal assistance.',
    slaHours: 72,
    headOfficerName: 'Arvind Menon',
    contactEmail: 'helpdesk@car-municipal.gov.in',
  },
];

const SEED_AREAS = [
  { city: 'New Delhi', name: 'Connaught Place', zone: 'Central Zone', wardNumber: 'ND-01', centerLat: 28.6315, centerLng: 77.2167 },
  { city: 'New Delhi', name: 'Lajpat Nagar', zone: 'South Zone', wardNumber: 'SD-14', centerLat: 28.5677, centerLng: 77.2433 },
  { city: 'New Delhi', name: 'Rohini Sector 7', zone: 'North Zone', wardNumber: 'NR-08', centerLat: 28.7041, centerLng: 77.1125 },
  { city: 'New Delhi', name: 'Dwarka Sector 12', zone: 'West Zone', wardNumber: 'WD-19', centerLat: 28.5921, centerLng: 77.046 },
  { city: 'New Delhi', name: 'Saket', zone: 'South Zone', wardNumber: 'SD-22', centerLat: 28.5245, centerLng: 77.2066 },
  { city: 'New Delhi', name: 'Karol Bagh', zone: 'Central Zone', wardNumber: 'ND-06', centerLat: 28.6514, centerLng: 77.1907 },
  { city: 'Bengaluru', name: 'Indiranagar', zone: 'East Zone', wardNumber: 'BLR-80', centerLat: 12.9784, centerLng: 77.6408 },
  { city: 'Bengaluru', name: 'Koramangala', zone: 'South Zone', wardNumber: 'BLR-151', centerLat: 12.9352, centerLng: 77.6245 },
  { city: 'Mumbai', name: 'Bandra West', zone: 'H/West Ward', wardNumber: 'MUM-98', centerLat: 19.0596, centerLng: 72.8295 },
  { city: 'Mumbai', name: 'Dadar East', zone: 'F/North Ward', wardNumber: 'MUM-172', centerLat: 19.0178, centerLng: 72.8478 },
  { city: 'Pune', name: 'Kothrud', zone: 'West Zone', wardNumber: 'PUN-29', centerLat: 18.5074, centerLng: 73.8077 },
  { city: 'Jaipur', name: 'Malviya Nagar', zone: 'Sanganer Zone', wardNumber: 'JPR-47', centerLat: 26.8549, centerLng: 75.8056 },
];

const SEED_KNOWLEDGE = [
  {
    slug: 'what-is-car',
    topic: 'overview',
    titleEn: 'What is C.A.R.?',
    contentEn:
      'C.A.R. stands for Civic Action & Resolution. Tagline: "Every Complaint Matters. Every Response Counts. Every City Deserves Better." It is an AI-powered municipal civic grievance management platform connecting Indian citizens, Municipal Officers, and Commissioners to report, route, communicate on, and resolve civic infrastructure issues transparently.',
    contentHi:
      'C.A.R. का पूरा नाम Civic Action & Resolution (नागरिक कार्रवाई एवं समाधान) है। इसका उद्देश्य नागरिकों, नगर अधिकारियों और आयुक्तों को जोड़कर शहरी समस्याओं को पारदर्शी रूप से दर्ज, ट्रैक और हल करना है।',
    contentHinglish:
      'C.A.R. ka matlab Civic Action & Resolution hai. Yeh ek AI-powered municipal grievance platform hai jo Indian citizens, Municipal Officers aur Commissioners ko jodta hai taaki civic problems jaldi aur transparently solve hon.',
    audienceRole: 'all',
  },
  {
    slug: 'how-to-submit',
    topic: 'submission',
    titleEn: 'How to Submit a Civic Complaint',
    contentEn:
      'Citizens sign in and choose "Report a Problem" on the dashboard. Fill in title, detailed description, category (10 civic categories), city, area/colony, landmark, GPS or interactive map pin, priority, and optional photos or documents. On submit, C.A.R. generates a unique Complaint ID (e.g. CAR-2026-0001-XXXX), runs AI classification, emergency detection, location routing, and duplicate check agents, notifies the authorized department officers, and provides a digital receipt.',
    contentHi:
      'नागरिक लॉगिन करके "समस्या दर्ज करें" चुनें। शीर्षक, विवरण, श्रेणी, शहर, क्षेत्र, लैंडमार्क, GPS/मैप लोकेशन, प्राथमिकता और फोटो जोड़कर सबमिट करें। इसके बाद आपको एक यूनिक शिकायत आईडी और डिजिटल रसीद मिलेगी।',
    contentHinglish:
      'Sign in karke dashboard par "Report a Problem" click karein. Title, description, category, city, area, GPS/map pin aur photos upload karke submit karein. System turant unique Complaint ID, receipt aur AI department routing provide karta hai.',
    audienceRole: 'citizen',
  },
  {
    slug: 'emergency-reporting',
    topic: 'emergency',
    titleEn: 'Emergency Reporting & 112 Safety Notice',
    contentEn:
      'The prominent RED "Emergency Reporting" option assigns emergency high-priority status immediately, captures GPS location and evidence photos, creates an emergency alert record, and places the case at the top of the RED Emergency Queue on both the Officer and Commissioner dashboards. IMPORTANT: For life-threatening emergencies (active fire, electrocution, medical crisis, crime), call India’s emergency number 112 immediately. C.A.R. is NOT a replacement for emergency services.',
    contentHi:
      'लाल "आपातकालीन रिपोर्टिंग" बटन शिकायत को तुरंत उच्च प्राथमिकता देकर रेड इमरजेंसी कतार में भेजता है। महत्वपूर्ण: किसी भी जीवन-घातक आपात स्थिति में तुरंत भारत के आपातकालीन नंबर 112 पर कॉल करें। C.A.R. आपातकालीन सेवाओं का विकल्प नहीं है।',
    contentHinglish:
      'RED "Emergency Reporting" button se complaint high-priority bankar seedha Officer aur Commissioner ke RED Emergency Queue mein chali jaati hai. IMPORTANT: Life-threatening emergency (fire, medical, safety danger) mein turant 112 dial karein. C.A.R. emergency services ka replacement nahi hai.',
    audienceRole: 'all',
  },
  {
    slug: 'complaint-statuses',
    topic: 'workflow',
    titleEn: 'Complaint Status Lifecycle (9 Stages)',
    contentEn:
      'Every grievance moves through clear stages tracked visually: 1. Submitted, 2. Received, 3. Under Review, 4. Assigned, 5. In Progress, 6. Awaiting Citizen Information, 7. Resolved, 8. Closed, and 9. Reopened. Every change is logged with timestamp, responsible actor, and notes in the complaint status history.',
    contentHi:
      'हर शिकायत 9 स्पष्ट चरणों से गुजरती है: दर्ज (Submitted), प्राप्त (Received), समीक्षाधीन (Under Review), आवंटित (Assigned), प्रगति पर (In Progress), नागरिक जानकारी की प्रतीक्षा (Awaiting Citizen Information), हल (Resolved), बंद (Closed), और पुनः खोली गई (Reopened)।',
    contentHinglish:
      'Har complaint 9 clear stages track karti hai: Submitted, Received, Under Review, Assigned, In Progress, Awaiting Citizen Information, Resolved, Closed, aur Reopened. Har update timestamp ke saath save hota hai.',
    audienceRole: 'all',
  },
  {
    slug: 'roles-and-access',
    topic: 'security',
    titleEn: 'Roles, Authentication & Staff Provisioning',
    contentEn:
      'C.A.R. has three strict roles: Citizen, Municipal Officer, and Commissioner. Citizens register via the Sign Up form or Google Sign-In and can only view/manage their own complaints. Public users can NEVER self-register as officers or commissioners. Municipal Officers require a single-use, Commissioner-issued invitation code. Every action is audited.',
    contentHi:
      'C.A.R. में तीन भूमिकाएँ हैं: नागरिक, नगर अधिकारी और आयुक्त। आम उपयोगकर्ता स्वयं को अधिकारी या आयुक्त के रूप में पंजीकृत नहीं कर सकते; स्टाफ खाते केवल अधिकृत आमंत्रण कोड द्वारा बनाए जाते हैं।',
    contentHinglish:
      'C.A.R. mein 3 roles hain: Citizen, Municipal Officer aur Commissioner. Public users officer ya commissioner ban kar register nahi kar sakte. Officers sirf Commissioner ke invite code se join karte hain.',
    audienceRole: 'all',
  },
  {
    slug: 'communication-feature',
    topic: 'communication',
    titleEn: 'Citizen–Officer Communication Channel',
    contentEn:
      'Each complaint includes a live database-backed messaging thread. Citizens can read officer updates, ask follow-up questions, and upload additional photos. Officers can send progress updates, explain delays, share estimated completion dates, and record private internal notes hidden from citizens.',
    contentHi:
      'प्रत्येक शिकायत में नागरिक और अधिकारी के बीच सीधा संवाद अनुभाग होता है। नागरिक फॉलो-अप प्रश्न और फोटो भेज सकते हैं, जबकि अधिकारी प्रगति अपडेट, अनुमानित समय और आंतरिक नोट्स जोड़ सकते हैं।',
    contentHinglish:
      'Har complaint mein real-time database-backed chat thread hota hai. Citizens officer updates dekh sakte hain aur follow-up photo/message bhej sakte hain. Officers public updates aur private internal notes dono add kar sakte hain.',
    audienceRole: 'all',
  },
  {
    slug: 'multilingual-support',
    topic: 'languages',
    titleEn: 'English, Hindi & Hinglish Support',
    contentEn:
      'Users can switch the complete platform interface—navigation, forms, buttons, dashboards, statuses, notifications, and AI Assistant responses—between English, Hindi (हिन्दी), and Hinglish from the header selector or Settings page. Preferences persist to your account profile.',
    contentHi:
      'उपयोगकर्ता हेडर या सेटिंग्स से पूरी वेबसाइट को अंग्रेज़ी, हिन्दी और हिंग्लिश के बीच बदल सकते हैं। आपकी भाषा पसंद प्रोफ़ाइल में सुरक्षित रहती है।',
    contentHinglish:
      'Aap header ya Settings page se poora platform English, Hindi aur Hinglish mein switch kar sakte hain. Language preference aapke account profile mein save rehti hai.',
    audienceRole: 'all',
  },
  {
    slug: 'officer-commissioner-workflows',
    topic: 'governance',
    titleEn: 'Officer & Commissioner Responsibilities',
    contentEn:
      'Municipal Officers accept assigned complaints, prioritize the RED Emergency Queue, assign field teams, update statuses, set estimated resolution dates, upload completion proof, and draft citizen messages with the AI Communication Agent. Commissioners monitor city-wide metrics, SLA overdue escalations, area/department charts, AI analytics insights, CSV/print reports, reassign cases, and issue Officer invite codes.',
    contentHi:
      'नगर अधिकारी शिकायतें स्वीकार करते हैं, आपातकालीन कतार संभालते हैं, टीम सौंपते हैं और समाधान प्रमाण अपलोड करते हैं। आयुक्त पूरे शहर के आंकड़ों, लंबित मामलों, रिपोर्ट और विभागीय प्रदर्शन की निगरानी करते हैं।',
    contentHinglish:
      'Officers complaints accept karke field teams assign karte hain, status update karte hain aur completion proof upload karte hain. Commissioners city-wide analytics, overdue escalations, reports aur staff invites manage karte hain.',
    audienceRole: 'officer',
  },
];

export async function ensureBaseReferenceData(): Promise<void> {
  if (seededOnce) return;

  try {
    const [deptCount] = await db.select({ value: count() }).from(departments);
    if ((deptCount?.value ?? 0) === 0) {
      await db.insert(departments).values(SEED_DEPARTMENTS).onConflictDoNothing();
    }

    const [areaCount] = await db.select({ value: count() }).from(municipalAreas);
    if ((areaCount?.value ?? 0) === 0) {
      await db.insert(municipalAreas).values(SEED_AREAS);
    }

    const [kbCount] = await db.select({ value: count() }).from(chatbotKnowledge);
    if ((kbCount?.value ?? 0) === 0) {
      await db.insert(chatbotKnowledge).values(SEED_KNOWLEDGE).onConflictDoNothing();
    }

    // Seed initial real municipal reference records only when complaints table is empty
    const [compCount] = await db.select({ value: count() }).from(complaints);
    if ((compCount?.value ?? 0) === 0) {
      const existingDepts = await db.select().from(departments);
      const existingAreas = await db.select().from(municipalAreas);
      const deptByCode = Object.fromEntries(existingDepts.map((d) => [d.code, d.id]));
      const areaByName = Object.fromEntries(existingAreas.map((a) => [a.name, a]));

      // Reference non-loginable resident profile for initial civic dataset (passwordHash is null)
      const [resident] = await db
        .insert(profiles)
        .values({
          uid: 'reference-civic-reporter-01',
          email: 'archive.citizen@car-municipal.local',
          passwordHash: null,
          fullName: 'Civic Field Archive',
          mobile: '',
          address: 'Municipal Reference Desk',
          city: 'New Delhi',
          areaColony: 'Connaught Place',
          language: 'en',
          onboardingDone: true,
        })
        .onConflictDoNothing()
        .returning();

      const reporter =
        resident ??
        (
          await db
            .select()
            .from(profiles)
            .where(eq(profiles.uid, 'reference-civic-reporter-01'))
        )[0];

      if (reporter) {
        await db
          .insert(userRoles)
          .values({ userId: reporter.id, role: 'citizen' })
          .onConflictDoNothing();

        const now = Date.now();
        const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000);
        const hoursAhead = (h: number) => new Date(now + h * 3600 * 1000);

        const initialTickets = [
          {
            ticketId: 'CAR-2026-0001-EMRG',
            title: 'Exposed high-voltage junction box & sparks near metro gate',
            description:
              'Public electrical feeder box door is broken open next to Gate 3 footpath with exposed cables sparking after morning rain.',
            category: 'Fire-related Infrastructure Hazards',
            city: 'New Delhi',
            areaColony: 'Connaught Place',
            landmark: 'Rajiv Chowk Gate 3 Pedestrian Plaza',
            deptCode: 'FIRE',
            priority: 'emergency',
            isEmergency: true,
            status: 'Assigned',
            assignedTeam: 'Rapid Electrical & Fire Safety Unit A',
            createdAt: hoursAgo(2),
            expectedResolutionAt: hoursAhead(3),
          },
          {
            ticketId: 'CAR-2026-0002-WATR',
            title: 'Major potable water pipeline leakage flooding service lane',
            description:
              'Continuous clean water gushing from a ruptured main valve joint for the last 8 hours, creating slippery asphalt and low supply.',
            category: 'Water Leakage',
            city: 'New Delhi',
            areaColony: 'Lajpat Nagar',
            landmark: 'Central Market Block C Lane',
            deptCode: 'WATER',
            priority: 'high',
            isEmergency: false,
            status: 'In Progress',
            assignedTeam: 'Zone South Pipeline Crew 2',
            createdAt: hoursAgo(14),
            expectedResolutionAt: hoursAhead(10),
          },
          {
            ticketId: 'CAR-2026-0003-ROAD',
            title: 'Deep pothole cluster causing two-wheeler skids on arterial road',
            description:
              'Three wide potholes across the left turning lane near the bus bay pose serious safety risk during evening rush hour.',
            category: 'Road Damage and Potholes',
            city: 'Bengaluru',
            areaColony: 'Indiranagar',
            landmark: '100 Feet Road near CMH Signal',
            deptCode: 'ROADS',
            priority: 'high',
            isEmergency: false,
            status: 'Under Review',
            assignedTeam: '',
            createdAt: hoursAgo(82),
            expectedResolutionAt: hoursAgo(10),
          },
          {
            ticketId: 'CAR-2026-0004-LGHT',
            title: 'Seven consecutive LED streetlights non-functional',
            description:
              'Entire residential stretch turns completely dark after 6:30 PM, impacting commuters and senior citizens walking home.',
            category: 'Streetlight Issues',
            city: 'New Delhi',
            areaColony: 'Rohini Sector 7',
            landmark: 'Pocket B Community Park Perimeter',
            deptCode: 'LIGHT',
            priority: 'medium',
            isEmergency: false,
            status: 'Resolved',
            assignedTeam: 'North Zone Lighting Maintenance',
            createdAt: hoursAgo(96),
            expectedResolutionAt: hoursAgo(48),
            resolvedAt: hoursAgo(50),
          },
          {
            ticketId: 'CAR-2026-0005-DRAN',
            title: 'Blocked stormwater drain causing sewage backflow',
            description:
              'Heavy silt accumulation near the culvert grate has backed up wastewater along the market entrance.',
            category: 'Drainage and Sewer Problems',
            city: 'Mumbai',
            areaColony: 'Dadar East',
            landmark: 'Swaminarayan Temple Approach Road',
            deptCode: 'DRAIN',
            priority: 'high',
            isEmergency: false,
            status: 'Assigned',
            assignedTeam: 'Desilting & Jetting Squad F-North',
            createdAt: hoursAgo(48),
            expectedResolutionAt: hoursAgo(12),
          },
          {
            ticketId: 'CAR-2026-0006-SWMG',
            title: 'Overflowing community waste bin awaiting pickup',
            description:
              'Segregated dry and wet collection point has not been cleared since yesterday morning.',
            category: 'Garbage Management',
            city: 'Pune',
            areaColony: 'Kothrud',
            landmark: 'Paud Road Bus Stop Rear',
            deptCode: 'SWM',
            priority: 'medium',
            isEmergency: false,
            status: 'Resolved',
            assignedTeam: 'West Ward EV Compactor Route 4',
            createdAt: hoursAgo(30),
            expectedResolutionAt: hoursAgo(6),
            resolvedAt: hoursAgo(8),
          },
          {
            ticketId: 'CAR-2026-0007-SANI',
            title: 'Public convenience water tap & lighting maintenance',
            description:
              'Two washbasin taps are broken and entrance exhaust fan needs servicing.',
            category: 'Public Sanitation',
            city: 'Jaipur',
            areaColony: 'Malviya Nagar',
            landmark: 'Gaurav Tower Crossing East',
            deptCode: 'SAN',
            priority: 'low',
            isEmergency: false,
            status: 'Received',
            assignedTeam: '',
            createdAt: hoursAgo(12),
            expectedResolutionAt: hoursAhead(36),
          },
          {
            ticketId: 'CAR-2026-0008-PROP',
            title: 'Damaged bus shelter glass panel and bent bench',
            description:
              'Side polycarbonate panel cracked during storm; requires safe replacement and cleaning of debris.',
            category: 'Public Property Damage',
            city: 'Bengaluru',
            areaColony: 'Koramangala',
            landmark: 'Sony World Junction Stop',
            deptCode: 'PROP',
            priority: 'medium',
            isEmergency: false,
            status: 'Closed',
            assignedTeam: 'Civic Infrastructure Repair Cell',
            createdAt: hoursAgo(140),
            expectedResolutionAt: hoursAgo(44),
            resolvedAt: hoursAgo(62),
          },
        ];

        for (const t of initialTickets) {
          const area = areaByName[t.areaColony];
          const [inserted] = await db
            .insert(complaints)
            .values({
              ticketId: t.ticketId,
              citizenId: reporter.id,
              title: t.title,
              description: t.description,
              category: t.category,
              city: t.city,
              areaColony: t.areaColony,
              landmark: t.landmark,
              latitude: area ? area.centerLat + (Math.random() - 0.5) * 0.008 : 28.6139,
              longitude: area ? area.centerLng + (Math.random() - 0.5) * 0.008 : 77.209,
              priority: t.priority,
              isEmergency: t.isEmergency,
              status: t.status,
              departmentId: deptByCode[t.deptCode] ?? null,
              areaId: area?.id ?? null,
              assignedTeam: t.assignedTeam,
              expectedResolutionAt: t.expectedResolutionAt,
              resolvedAt: t.resolvedAt ?? null,
              createdAt: t.createdAt,
              updatedAt: t.resolvedAt ?? t.createdAt,
            })
            .onConflictDoNothing()
            .returning();

          if (inserted) {
            await db.insert(complaintStatusHistory).values({
              complaintId: inserted.id,
              fromStatus: null,
              toStatus: 'Submitted',
              note: 'Grievance registered on C.A.R. platform.',
              createdAt: t.createdAt,
            });
            if (t.status !== 'Submitted') {
              await db.insert(complaintStatusHistory).values({
                complaintId: inserted.id,
                fromStatus: 'Submitted',
                toStatus: t.status,
                note: t.assignedTeam
                  ? `Routed to ${t.assignedTeam}.`
                  : 'Verified by municipal intake desk.',
                createdAt: new Date(t.createdAt.getTime() + 1800 * 1000),
              });
            }

            if (t.isEmergency) {
              await db
                .insert(emergencyAlerts)
                .values({
                  complaintId: inserted.id,
                  severity: 'critical',
                  dispatchedTeam: t.assignedTeam,
                  notes: 'High-priority civic fire-electrical hazard routed to RED Emergency Queue.',
                  createdAt: t.createdAt,
                })
                .onConflictDoNothing();
            }

            await db.insert(aiClassifications).values({
              complaintId: inserted.id,
              agentType: 'classification',
              resultJson: JSON.stringify({
                suggestedCategory: t.category,
                suggestedDepartmentCode: t.deptCode,
                suggestedPriority: t.priority,
              }),
              confidence: 0.92,
              reviewedByHuman: t.status !== 'Submitted',
            });

            if (t.status === 'In Progress' || t.status === 'Resolved') {
              await db.insert(complaintMessages).values({
                complaintId: inserted.id,
                senderId: reporter.id,
                senderRole: 'officer',
                body:
                  t.status === 'Resolved'
                    ? 'Our field crew has completed the repair and verified site safety. Please let us know if you observe any further issue.'
                    : 'Thank you for reporting this issue. Your complaint has been received and assigned to the concerned field team for active repair.',
                isInternalNote: false,
                createdAt: new Date(t.createdAt.getTime() + 3600 * 1000),
              });
            }
          }
        }
      }
    }

    seededOnce = true;
  } catch (err) {
    console.error('Seed reference data warning:', err);
  }
}
