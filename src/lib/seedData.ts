import {
  BuildingInfo,
  CmsConfig,
  CoverPackageRecord,
  DayOfWeek,
  EmergencyAlert,
  FaithFoodState,
  HajjiReview,
  InventoryRecord,
  MealType,
  StaffMember,
  WeeklyMenu,
} from '@/types/faithfood';

export const DAYS_OF_WEEK: DayOfWeek[] = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export const MEAL_TYPES: MealType[] = [
  'Breakfast',
  'Lunch',
  'Evening Refreshment',
  'Dinner',
];

export const QUICK_SHORTAGE_ITEMS = [
  { name: 'Rumali Roti', unit: 'pcs', defaultQty: 50 },
  { name: 'Masala Chai / Tea', unit: 'flasks', defaultQty: 5 },
  { name: 'Steamed Basmati Rice', unit: 'kg', defaultQty: 10 },
  { name: 'Dal Tadka', unit: 'kg', defaultQty: 8 },
  { name: 'Seasonal Sabzi', unit: 'kg', defaultQty: 8 },
];

export const INITIAL_CMS: CmsConfig = {
  brandName: 'Faith Food Industries',
  logoUrl: '',
  logoText: 'FF',
  logoShape: 'rounded',
  logoSize: 44,
  primaryColor: '#3B0A54',
  accentColor: '#F39C12',
  heroHeadline: 'The Taste of India on the Land of Saudi Arabia',
  heroSubheadline:
    'Freshly prepared, hygienic Indian meals delivered daily across 30 Azizia buildings in Makkah & Madinah.',
  heroTagline:
    'Especially for Hujjaj-e-Kiram of Hajj Committee of India • 2026',
  secondaryTagline:
    "Get served as an Emperor with us. Promise to deliver freshness especially for the guest of Allah Subhanahu wa ta'ala.",
  announcementTicker:
    '30 Azizia Buildings Active • 5-Day Mina/Muzdalifah/Arafat Auto-Pause • 4-Container Thermos Tiffin & Water Flask for Every Pilgrim',
  heroBadgeText: 'Especially for Hujjaj-e-Kiram of Hajj Committee of India • 2026',
  heroPromoImageUrl: '',
  minaPauseNotice:
    'Mina, Muzdalifah & Arafat 5-Day Exclusion Notice: Regular Azizia building meal dispatches pause automatically during the 5 days of Mina, Muzdalifah & Arafat and resume immediately upon return.',
  credentialRef: 'Maharashtra State Haj Committee Forwarded (Ref: MSHC/B-356)',
  tiffinFeatureText: '4-Container Thermos Tiffin & Insulated Water Flask included for every pilgrim',
  email: 'faithfoodindustries@gmail.com',
  website: 'www.faithfood.com',
  phones: ['+91 8793939393', '0582995252'],
  indiaPackagePrice: '₹42,000/-',
  saudiPackagePrice: '₹47,000/-',
  offices: [
    {
      id: 'india-office',
      label: 'India Head Office',
      country: 'India',
      address:
        'Anand Heights, Supa-Parner Road, Parner, Ahilyanagar, Maharashtra – 414302',
      phone: '+91 8793939393',
    },
    {
      id: 'saudi-office',
      label: 'Saudi Arabia Office',
      country: 'Saudi Arabia',
      address: 'Aziziya, Makkah, Kingdom of Saudi Arabia',
      phone: '+966 0582995252',
    },
  ],
  team: [
    {
      id: 'dir-1',
      name: 'Dr. Mudasseer Rafik Sayyed',
      role: 'Director • +91 8793939393',
      badge: 'Director',
    },
    {
      id: 'dir-2',
      name: 'Mr. Zahir Ali Pathan',
      role: 'Director • +91 9764444044',
      badge: 'Director',
    },
  ],
  partners: [
    {
      id: 'partner-1',
      name: 'Dera Aljazeera Company',
      city: 'Jabal Al Noor, Makkah • KSA: 0566066864',
      role: 'CR: 4031233644 • Authorized Saudi Catering Partner (Hajj 2026)',
      verified: true,
    },
    {
      id: 'partner-2',
      name: 'Ruyat Al Fouad Catering Services Co.',
      city: 'Al Shawqiyyah, Makkah • KSA: 0555509365',
      role: 'Vision Alfouad • CR: 4031248609 • Licensed Kitchen Partner (Hajj 2026)',
      verified: true,
    },
  ],
  bankDetails: {
    bankName: 'Bank of Maharashtra (Current Account)',
    accountName: 'Faith Food Industries',
    accountNumber: '60510251469',
    ifscOrIban: 'MAHB0001834',
  },
};

const mkDishes = (prefix: string, items: string[]) =>
  items.map((name, i) => ({
    id: `${prefix}-${i + 1}`,
    name,
    tag: i < 2 ? ('Signature' as const) : undefined,
  }));

export const INITIAL_MENU: WeeklyMenu = {
  Sunday: {
    Breakfast: mkDishes('sun-b', ['Paya', 'Suji Halwa', 'Bread', 'Butter', 'Jam', 'Honey', 'Rumali Roti', 'Tea']),
    Lunch: mkDishes('sun-l', ['Mutter Rice', 'Chicken Korma', 'Aloo Palak', 'Pickle', 'Rumali Roti', 'Tea', 'Green Salad']),
    'Evening Refreshment': mkDishes('sun-e', ['Daily Evening Refreshment', 'Masala Chai & Biscuits']),
    Dinner: mkDishes('sun-d', ['Panchratna Dal', 'Plain Rice', 'Egg Masala', 'Turat ki Sabzi', 'Fruit of the Day', 'Pickle', 'Rumali Roti', 'Tea', 'Green Salad']),
  },
  Monday: {
    Breakfast: mkDishes('mon-b', ['Mutton Kheema', 'Masala Rice', 'Bread', 'Butter', 'Jam', 'Honey', 'Rumali Roti', 'Tea']),
    Lunch: mkDishes('mon-l', ['Jeera Rice', 'Fish Curry', 'Sova Palak Methi', 'Pickle', 'Rumali Roti', 'Tea', 'Green Salad']),
    'Evening Refreshment': mkDishes('mon-e', ['Daily Evening Refreshment', 'Elaichi Tea & Snacks']),
    Dinner: mkDishes('mon-d', ['Moong ki Dal', 'Mutton Yakhni Pulao', 'Dahi Raita + Papad', 'Mix Vegetable', 'Fruit of the Day', 'Pickle', 'Rumali Roti', 'Tea', 'Green Salad']),
  },
  Tuesday: {
    Breakfast: mkDishes('tue-b', ['Anda Burji', 'Shabudana Khichdi', 'Bread', 'Butter', 'Jam', 'Honey', 'Rumali Roti', 'Tea']),
    Lunch: mkDishes('tue-l', ['Masoori Rice', 'Mutton Kadai', 'Aloo Shimla', 'Pickle', 'Rumali Roti', 'Tea', 'Green Salad']),
    'Evening Refreshment': mkDishes('tue-e', ['Daily Evening Refreshment', 'Ginger Tea & Pakoda']),
    Dinner: mkDishes('tue-d', ['Khatti Dal', 'Saffron Rice', 'Chicken Afghani', 'Veg Kolhapuri', 'Fruit of the Day', 'Pickle', 'Rumali Roti', 'Tea', 'Green Salad']),
  },
  Wednesday: {
    Breakfast: mkDishes('wed-b', ['Nihari', 'Upma', 'Bread', 'Butter', 'Jam', 'Honey', 'Rumali Roti', 'Tea']),
    Lunch: mkDishes('wed-l', ['Bagara Kolam Rice', 'Butter Chicken', 'Bhindi ki Sabzi', 'Pickle', 'Rumali Roti', 'Tea', 'Green Salad']),
    'Evening Refreshment': mkDishes('wed-e', ['Daily Evening Refreshment', 'Cardamom Tea & Sandwich']),
    Dinner: mkDishes('wed-d', ['Dal Fry', 'Fried Rice', 'Chicken Manchurian Gravy', 'Veg Kofta Curry', 'Fruit of the Day', 'Pickle', 'Rumali Roti', 'Tea', 'Green Salad']),
  },
  Thursday: {
    Breakfast: mkDishes('thu-b', ['Puri Bhaji', 'Poha', 'Bread', 'Butter', 'Jam', 'Honey', 'Rumali Roti', 'Tea']),
    Lunch: mkDishes('thu-l', ['Dahi Raita', 'Mutton Biryani', 'Aloo Baingan', 'Pickle', 'Rumali Roti', 'Tea', 'Green Salad']),
    'Evening Refreshment': mkDishes('thu-e', ['Daily Evening Refreshment', 'Masala Chai & Dates']),
    Dinner: mkDishes('thu-d', ['Dal Tadka', 'Khichdi', 'Chicken Angara', 'Dahi Kadhi', 'Fruit of the Day', 'Pickle', 'Rumali Roti', 'Tea', 'Green Salad']),
  },
  Friday: {
    Breakfast: mkDishes('fri-b', ['Green Keema', 'Chaval ki Kheer', 'Bread', 'Butter', 'Jam', 'Honey', 'Rumali Roti', 'Tea']),
    Lunch: mkDishes('fri-l', ['Steam Rice', 'Chicken Peshawari', 'Mix Vegetable', 'Pickle', 'Rumali Roti', 'Tea', 'Green Salad']),
    'Evening Refreshment': mkDishes('fri-e', ['Daily Evening Refreshment', 'Mint Tea & Fruit Chaat']),
    Dinner: mkDishes('fri-d', ['Masoor ki Dal', 'Khichda', 'Chicken Masala', 'Dahi Raita + Papad', 'Fruit of the Day', 'Pickle', 'Rumali Roti', 'Tea', 'Green Salad']),
  },
  Saturday: {
    Breakfast: mkDishes('sat-b', ['Chole Masala', 'Boil Anda', 'Bread', 'Butter', 'Jam', 'Honey', 'Rumali Roti', 'Tea']),
    Lunch: mkDishes('sat-l', ['Basmati Jeera Rice', 'Mutton Dal Gosht', 'Veg Kadai', 'Pickle', 'Rumali Roti', 'Tea', 'Green Salad']),
    'Evening Refreshment': mkDishes('sat-e', ['Daily Evening Refreshment', 'Hot Tea & Bonda']),
    Dinner: mkDishes('sat-d', ['Akhi Masoor Dal', 'Masoor Keema Pulav', 'Kofta Masala', 'Lauki Chana Dal', 'Fruit of the Day', 'Pickle', 'Rumali Roti', 'Tea', 'Green Salad']),
  },
};

const SUPERVISOR_NAMES = [
  'Imran Shaikh',
  'Salman Khan',
  'Tariq Ansari',
  'Faisal Qureshi',
  'Nadeem Sayyed',
  'Zubair Pathan',
  'Arif Deshmukh',
  'Shoeb Shaikh',
  'Rizwan Patel',
  'AsifTamboli',
];

export function formatDistanceLabel(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(2)} km`;
  return `${meters} m`;
}

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export const INITIAL_BUILDINGS: BuildingInfo[] = Array.from({ length: 30 }, (_, idx) => {
  const num = idx + 1;
  const row = Math.floor(idx / 6);
  const col = idx % 6;
  const activeHajjis = 140 + ((num * 17) % 90);
  // Real Azizia, Makkah base coordinates spaced ~110m apart
  const lat = 21.4025 + row * 0.0011;
  const lng = 39.8745 + col * 0.0011;
  return {
    buildingNo: num,
    name: `Azizia Building #${num}`,
    zone: num <= 10 ? 'Azizia North' : num <= 20 ? 'Azizia Central' : 'Azizia South',
    supervisorId: `SUP${String((idx % 10) + 1).padStart(2, '0')}`,
    supervisorName: SUPERVISOR_NAMES[idx % SUPERVISOR_NAMES.length],
    activeHajjis,
    coverIdsCount: Math.ceil(activeHajjis / 4),
    lat,
    lng,
    latOffset: 12 + col * 15 + ((num % 3) - 1) * 2,
    lngOffset: 16 + row * 18 + ((num % 2) * 3),
  };
});

export const INITIAL_STAFF: StaffMember[] = [
  {
    id: 'SUP01',
    name: 'Imran Shaikh',
    role: 'Building Supervisor',
    phone: '0582995201',
    pin: '1111',
    active: true,
    assignment: 'Building',
    status: 'At Building',
    assignedBuilding: 4,
    lat: 21.4025,
    lng: 39.8778,
    mapX: 54,
    mapY: 20,
    batteryPct: 88,
    lastSeen: 'Just now',
  },
  {
    id: 'SUP02',
    name: 'Bilal Qureshi',
    role: 'Building Supervisor',
    phone: '0582995202',
    pin: '2222',
    active: true,
    assignment: 'Building',
    status: 'Available',
    assignedBuilding: 12,
    lat: 21.4036,
    lng: 39.8800,
    mapX: 82,
    mapY: 36,
    batteryPct: 92,
    lastSeen: '1 min ago',
  },
  {
    id: 'SUP03',
    name: 'Tariq Ansari',
    role: 'Building Supervisor',
    phone: '0582995203',
    pin: '3333',
    active: true,
    assignment: 'Building',
    status: 'At Building',
    assignedBuilding: 14,
    lat: 21.4047,
    lng: 39.8756,
    mapX: 36,
    mapY: 54,
    batteryPct: 74,
    lastSeen: '2 mins ago',
  },
  {
    id: 'VAN01',
    name: 'Haji Yusuf (Central Kitchen)',
    role: 'Central Kitchen Head',
    phone: '0582995210',
    pin: '4444',
    active: true,
    assignment: 'Central Kitchen',
    status: 'Available',
    lat: 21.4045,
    lng: 39.8770,
    mapX: 48,
    mapY: 48,
    vehicle: 'Chiller Van #KSA-401',
    batteryPct: 96,
    lastSeen: 'Just now',
  },
  {
    id: 'RIDER01',
    name: 'Rider Farhan',
    role: 'Delivery Rider',
    phone: '0582995220',
    pin: '5555',
    active: true,
    assignment: 'Floating Rider',
    status: 'Available',
    lat: 21.4050,
    lng: 39.8785,
    mapX: 65,
    mapY: 58,
    vehicle: 'Express Bike #11',
    batteryPct: 68,
    lastSeen: '3 mins ago',
  },
  {
    id: 'SUB01',
    name: 'Nadeem Sayyed',
    role: 'Sub-Admin',
    phone: '0582995230',
    pin: '6666',
    active: true,
    assignment: 'Central Kitchen',
    status: 'Available',
    lat: 21.4038,
    lng: 39.8765,
    mapX: 42,
    mapY: 35,
    batteryPct: 85,
    lastSeen: 'Just now',
  },
];

export const INITIAL_ALERTS: EmergencyAlert[] = [
  {
    id: 'ALT-1001',
    buildingNo: 7,
    requesterStaffId: 'SUP07',
    requesterName: 'Building 7 Supervisor',
    requesterBuilding: 7,
    dayOfWeek: 'Sunday',
    mealType: 'Lunch',
    itemName: '60 pcs Rumali Roti',
    shortageQty: 60,
    totalQuantity: 60,
    unit: 'pcs',
    claimedQuantity: 40,
    remainingQty: 20,
    claims: [
      {
        claim_id: 'CLM-1001-1',
        staff_id: 'SUP05',
        staff_name: 'Nadeem Sayyed',
        staff_phone: '+966 55 100 2005',
        staff_building: 5,
        qty: 40,
        eta_minutes: 6,
        claimed_at: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
        status: 'IN_TRANSIT',
      },
    ],
    urgency: 'High',
    status: 'PARTIALLY_CLAIMED',
    triggeredBy: 'Building 7 Supervisor',
    triggeredAt: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
    claimedByBuilding: 5,
    claimedByStaff: 'Nadeem Sayyed',
    claimedByPhone: '+966 55 100 2005',
    claimedQty: 40,
    etaMinutes: 6,
    assignedStaffId: 'VAN02',
    assignedStaffName: 'Kitchen Van Beta (Yusuf)',
  },
];

export const INITIAL_COVER_PACKAGES: CoverPackageRecord[] = [
  {
    coverId: 'MH-44210',
    headName: 'Haji Abdul Rashid',
    buildingNo: 4,
    groupSize: 4,
    packageType: '₹42,000 India Booking',
    paymentStatus: 'Paid',
    tiffinStatus: 'Issued',
  },
  {
    coverId: 'MH-51209',
    headName: 'Haji Farooq Shaikh',
    buildingNo: 22,
    groupSize: 5,
    packageType: '₹42,000 India Booking',
    paymentStatus: 'Paid',
    tiffinStatus: 'Issued',
  },
  {
    coverId: 'UP-18902',
    headName: 'Haji Mohammad Irfan',
    buildingNo: 11,
    groupSize: 3,
    packageType: '₹47,000 Saudi Booking',
    paymentStatus: '50% Advance',
    tiffinStatus: 'Pending',
  },
  {
    coverId: 'GJ-77315',
    headName: 'Haji Yusuf Patel',
    buildingNo: 18,
    groupSize: 6,
    packageType: '₹42,000 India Booking',
    paymentStatus: 'Paid',
    tiffinStatus: 'Issued',
  },
  {
    coverId: 'MH-60912',
    headName: 'Haji Altaf Deshmukh',
    buildingNo: 7,
    groupSize: 2,
    packageType: '₹47,000 Saudi Booking',
    paymentStatus: '50% Advance',
    tiffinStatus: 'Pending',
  },
  {
    coverId: 'KA-33104',
    headName: 'Haji Bashir Ahmed',
    buildingNo: 1,
    groupSize: 4,
    packageType: '₹42,000 India Booking',
    paymentStatus: 'Paid',
    tiffinStatus: 'Issued',
  },
  {
    coverId: 'RJ-22890',
    headName: 'Haji Suleman Khan',
    buildingNo: 15,
    groupSize: 5,
    packageType: '₹47,000 Saudi Booking',
    paymentStatus: 'Paid',
    tiffinStatus: 'Issued',
  },
  {
    coverId: 'MH-71840',
    headName: 'Haji Rafiq Tamboli',
    buildingNo: 29,
    groupSize: 3,
    packageType: '₹42,000 India Booking',
    paymentStatus: '50% Advance',
    tiffinStatus: 'Pending',
  },
];

export const DEFAULT_PAX_RATIOS = {
  traySabziPax: 40,
  degBiryaniPax: 80,
  packetRotiCount: 50,
  packetRotiPax: 20,
};

export const INITIAL_INVENTORY: InventoryRecord[] = INITIAL_BUILDINGS.slice(0, 12).map((b) => ({
  buildingNo: b.buildingNo,
  mealType: 'Lunch',
  date: new Date().toISOString().slice(0, 10),
  activeHajjis: b.activeHajjis,
  dispatchedQty: b.activeHajjis,
  emergencyInQty: b.buildingNo === 7 ? 20 : 0,
  emergencyOutQty: b.buildingNo === 5 ? 20 : 0,
  leftoverWastageQty: (b.buildingNo % 4) * 3,
  unit: 'Pax',
}));

export const INITIAL_REVIEWS: HajjiReview[] = [
  {
    id: 'REV-001',
    coverId: 'MH-44210',
    buildingNo: 4,
    personName: 'Haji Abdul Rashid',
    personIndex: 1,
    totalPersonsInCover: 2,
    grade: 'A',
    description:
      'Alhamdulillah, the Mutton Biryani and warm Rumali Roti in the 4-compartment thermos tiffin tasted just like home in Pune. Very respectful staff.',
    language: 'en',
    supervisorCode: 'SUP01',
    mealType: 'Lunch',
    createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    pinned: true,
  },
  {
    id: 'REV-002',
    coverId: 'MH-44210',
    buildingNo: 4,
    personName: 'Hajjan Zubeda Begum',
    personIndex: 2,
    totalPersonsInCover: 2,
    grade: 'A',
    description:
      'Alhamdulillah, the Mutton Biryani and warm Rumali Roti in the 4-compartment thermos tiffin tasted just like home in Pune. Very respectful staff.',
    language: 'en',
    supervisorCode: 'SUP01',
    mealType: 'Lunch',
    createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    pinned: false,
  },
  {
    id: 'REV-003',
    coverId: 'UP-18902',
    buildingNo: 11,
    personName: 'Haji Mohammad Irfan',
    personIndex: 1,
    totalPersonsInCover: 1,
    grade: 'A',
    description:
      'الحمد لله الطعام طازج ونظيف جداً، والشاي والخبز يصلان ساخنين في كل وجبة. جزاكم الله خيراً.',
    language: 'ar',
    supervisorCode: 'SUP02',
    mealType: 'Breakfast',
    createdAt: new Date(Date.now() - 120 * 60 * 1000).toISOString(),
    pinned: true,
  },
  {
    id: 'REV-004',
    coverId: 'GJ-77315',
    buildingNo: 18,
    personName: 'Haji Yusuf Patel',
    personIndex: 1,
    totalPersonsInCover: 1,
    grade: 'B',
    description:
      'खाना बहुत अच्छा और ताज़ा है। दाल तड़का और चिकन अंगारा समय पर मिला। बुजुर्गों के लिए खिचड़ी का इंतज़ाम सराहनीय है।',
    language: 'hi',
    supervisorCode: 'SUP03',
    mealType: 'Dinner',
    createdAt: new Date(Date.now() - 180 * 60 * 1000).toISOString(),
    pinned: false,
  },
  {
    id: 'REV-005',
    coverId: 'MH-51209',
    buildingNo: 22,
    personName: 'Haji Farooq Shaikh',
    personIndex: 1,
    totalPersonsInCover: 1,
    grade: 'A',
    description:
      'ماشاءاللہ کھانا بالکل گھر جیسا اور گرم ملتا ہے۔ ترمس ٹفن اور پانی کی بوتل بہت کارآمد ہے۔',
    language: 'ur',
    supervisorCode: 'SUP04',
    mealType: 'Lunch',
    createdAt: new Date(Date.now() - 240 * 60 * 1000).toISOString(),
    pinned: true,
  },
];

export const INITIAL_STATE: FaithFoodState = {
  cms: INITIAL_CMS,
  menu: INITIAL_MENU,
  buildings: INITIAL_BUILDINGS,
  staff: INITIAL_STAFF,
  alerts: INITIAL_ALERTS,
  inventory: INITIAL_INVENTORY,
  reviews: INITIAL_REVIEWS,
  coverPackages: INITIAL_COVER_PACKAGES,
  minaPauseActive: false,
  paxRatios: DEFAULT_PAX_RATIOS,
  lastUpdated: new Date().toISOString(),
};

export function getCurrentMealType(): MealType {
  const { meal } = getSaudiTimeInfo();
  return meal;
}

export function getCurrentDayName(): DayOfWeek {
  const { day } = getSaudiTimeInfo();
  return day;
}

export function getSaudiTimeInfo(): { day: DayOfWeek; meal: MealType; timeLabel: string } {
  try {
    const now = new Date();
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Riyadh',
      weekday: 'long',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = formatter.formatToParts(now);
    const weekday = parts.find((p) => p.type === 'weekday')?.value as DayOfWeek | undefined;
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? now.getHours());
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? now.getMinutes());
    const totalMins = hour * 60 + minute;

    let meal: MealType = 'Dinner';
    if (totalMins >= 5 * 60 + 30 && totalMins <= 10 * 60 + 30) {
      meal = 'Breakfast';
    } else if (totalMins >= 11 * 60 + 30 && totalMins <= 16 * 60) {
      meal = 'Lunch';
    } else if (totalMins > 16 * 60 && totalMins <= 18 * 60 + 30) {
      meal = 'Evening Refreshment';
    } else {
      meal = 'Dinner';
    }

    const day: DayOfWeek = DAYS_OF_WEEK.includes(weekday as DayOfWeek)
      ? (weekday as DayOfWeek)
      : DAYS_OF_WEEK[now.getDay()];

    const timeLabel = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} AST`;
    return { day, meal, timeLabel };
  } catch {
    return { day: DAYS_OF_WEEK[new Date().getDay()], meal: 'Lunch', timeLabel: 'AST' };
  }
}
