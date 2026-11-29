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
  logoText: 'FFI',
  logoShape: 'rounded',
  logoSize: 44,
  primaryColor: '#3B0A54',
  accentColor: '#F59E0B',
  heroHeadline: 'Royal Indian Hospitality for the Guests of Allah',
  heroSubheadline:
    'Freshly prepared, hygienic Indian meals delivered daily across 30 Azizia buildings in Makkah & Madinah.',
  heroTagline:
    'The Taste of India on the Land of Saudi Arabia — Especially for Hujjaj-e-Kiram of Hajj Committee of India',
  secondaryTagline:
    'Get served as an Emperor with us. Promise to deliver freshness especially for the guest of Allah Subhanahu wa ta\'ala.',
  announcementTicker:
    'HAJJ 2026 LIVE OPERATIONS • 30 AZIZIA BUILDINGS ACTIVE • 4-COMPARTMENT THERMOS TIFFIN & WATER FLASK PROVIDED TO EVERY PILGRIM • 24/7 EMERGENCY FOOD DISPATCH READY',
  heroBadgeText: 'Hajj 2026 Live Operations • Makkah & Madinah',
  heroPromoImageUrl: '',
  minaPauseNotice:
    '5-Day Hajj Operational Pause Rule: Azizia building meal service pauses during the 5 days of Mina, Muzdalifah & Arafat as per Hajj Committee of India & Saudi MoHU protocols, resuming immediately upon return to Azizia.',
  credentialRef: 'Maharashtra State Haj Committee Forwarding Ref: MSHC/B-356',
  tiffinFeatureText: '4-Compartment Thermos Tiffin & Insulated Water Flask included for every pilgrim',
  email: 'faithfoodindustries@gmail.com',
  website: 'www.faithfood.com',
  phones: ['+91 8793939393', '+966 0582995252 (KSA)'],
  offices: [
    {
      id: 'india-office',
      label: 'India Head Office',
      country: 'India',
      address:
        'H. No. 2490/10, S. No. 1932, Anand Heights, In front of Bank of Maharashtra, Supa-Parner Road, Parner, Ahilyanagar (Ahmednagar), Maharashtra - 413202 / 414302',
      phone: '+91 8793939393',
    },
    {
      id: 'saudi-office',
      label: 'Saudi Arabia Operations HQ',
      country: 'Saudi Arabia',
      address: 'Aziziya District, Makkah Al-Mukarramah, Kingdom of Saudi Arabia',
      phone: '+966 0582995252',
    },
  ],
  team: [
    {
      id: 'dir-1',
      name: 'Dr. Mudasseer Rafik Sayyed',
      role: 'Director',
      badge: 'Leadership',
    },
    {
      id: 'dir-2',
      name: 'Mr. Zahir Ali Pathan',
      role: 'Director',
      badge: 'Leadership',
    },
    {
      id: 'team-3',
      name: 'Haji Aslam Shaikh',
      role: 'Senior Operations Coordinator (Makkah)',
      badge: 'Operations',
    },
    {
      id: 'team-4',
      name: 'Qari Ubaidullah Makhdumi',
      role: 'Pilgrim Welfare & Quality Advisor',
      badge: 'Advisory',
    },
  ],
  partners: [
    {
      id: 'partner-1',
      name: 'Dera Aljazeera Company',
      city: 'Makkah Al-Mukarramah, KSA',
      role: 'Authorized Saudi Catering & Logistics Partner (Hajj 2026)',
      verified: true,
    },
    {
      id: 'partner-2',
      name: 'Ruyat Al Fouad / Vision Alfouad Catering Services Co.',
      city: 'Makkah Al-Mukarramah, KSA',
      role: 'Licensed Central Kitchen & Compliance Partner (Hajj 2026)',
      verified: true,
    },
  ],
  bankDetails: {
    bankName: 'Bank of Maharashtra (Parner Branch)',
    accountName: 'Faith Food Industries',
    accountNumber: '6041-XXXX-XXXX-8932',
    ifscOrIban: 'MAHB0000312',
  },
};

export const INITIAL_MENU: WeeklyMenu = {
  Sunday: {
    Breakfast: [
      { id: 'sun-b1', name: 'Mutton Paya Shorba', description: 'Slow-simmered spiced broth', tag: 'Signature' },
      { id: 'sun-b2', name: 'Tandoori Naan & Sheermal', tag: 'High Protein' },
      { id: 'sun-b3', name: 'Cardamom Masala Chai & Dates', tag: 'Beverage' },
    ],
    Lunch: [
      { id: 'sun-l1', name: 'Royal Mutton Dum Biryani', description: 'Aged basmati with saffron & mint', tag: 'Signature' },
      { id: 'sun-l2', name: 'Burani Raita & Kachumber Salad', tag: 'Light' },
      { id: 'sun-l3', name: 'Shahi Tukda', tag: 'Signature' },
    ],
    'Evening Refreshment': [
      { id: 'sun-e1', name: 'Keema Samosa & Mint Chutney' },
      { id: 'sun-e2', name: 'Sulaimani Lemon Tea', tag: 'Beverage' },
    ],
    Dinner: [
      { id: 'sun-d1', name: 'Chicken Angara', description: 'Smoky charcoal-kissed gravy', tag: 'Signature' },
      { id: 'sun-d2', name: 'Rumali Roti & Jeera Rice' },
      { id: 'sun-d3', name: 'Dal Tadka', tag: 'High Protein' },
    ],
  },
  Monday: {
    Breakfast: [
      { id: 'mon-b1', name: 'Delhi Nihari', description: 'Overnight tender stew with ginger juliennes', tag: 'Signature' },
      { id: 'mon-b2', name: 'Khamiri Roti' },
      { id: 'mon-b3', name: 'Adrak Chai & Fresh Banana', tag: 'Beverage' },
    ],
    Lunch: [
      { id: 'mon-l1', name: 'Chicken Korma', tag: 'Signature' },
      { id: 'mon-l2', name: 'Dal Fry & Steamed Basmati Rice' },
      { id: 'mon-l3', name: 'Tawa Chapati & Pickle' },
    ],
    'Evening Refreshment': [
      { id: 'mon-e1', name: 'Batata Vada / Poha' },
      { id: 'mon-e2', name: 'Elaichi Tea', tag: 'Beverage' },
    ],
    Dinner: [
      { id: 'mon-d1', name: 'Mutton Rogan Josh', tag: 'Signature' },
      { id: 'mon-d2', name: 'Rumali Roti & Zeera Pulao' },
      { id: 'mon-d3', name: 'Moong Dal Khichdi (Senior-Friendly)', tag: 'Light' },
    ],
  },
  Tuesday: {
    Breakfast: [
      { id: 'tue-b1', name: 'Aloo Paratha with Curd & Pickle' },
      { id: 'tue-b2', name: 'Boiled Eggs (2 pcs)', tag: 'High Protein' },
      { id: 'tue-b3', name: 'Hot Masala Chai', tag: 'Beverage' },
    ],
    Lunch: [
      { id: 'tue-l1', name: 'Hyderabadi Chicken Tahari', tag: 'Signature' },
      { id: 'tue-l2', name: 'Mirchi ka Salan & Baghara Baingan' },
      { id: 'tue-l3', name: 'Boondi Raita', tag: 'Light' },
    ],
    'Evening Refreshment': [
      { id: 'tue-e1', name: 'Onion Pakoda & Tamarind Chutney' },
      { id: 'tue-e2', name: 'Ginger Tea', tag: 'Beverage' },
    ],
    Dinner: [
      { id: 'tue-d1', name: 'Bhuna Gosht', tag: 'Signature' },
      { id: 'tue-d2', name: 'Dal Tadka & Rumali Roti' },
      { id: 'tue-d3', name: 'Plain Basmati Rice' },
    ],
  },
  Wednesday: {
    Breakfast: [
      { id: 'wed-b1', name: 'Mutton Keema & Pav / Paratha', tag: 'High Protein' },
      { id: 'wed-b2', name: 'Sooji Halwa' },
      { id: 'wed-b3', name: 'Masala Chai', tag: 'Beverage' },
    ],
    Lunch: [
      { id: 'wed-l1', name: 'Lucknowi Mutton Pulao', tag: 'Signature' },
      { id: 'wed-l2', name: 'Chicken Changezi' },
      { id: 'wed-l3', name: 'Fresh Green Salad', tag: 'Light' },
    ],
    'Evening Refreshment': [
      { id: 'wed-e1', name: 'Veg Sandwich & Biscuits' },
      { id: 'wed-e2', name: 'Cardamom Tea', tag: 'Beverage' },
    ],
    Dinner: [
      { id: 'wed-d1', name: 'Butter Chicken (Mild)', tag: 'Signature' },
      { id: 'wed-d2', name: 'Mix Veg Sabzi & Dal Makhani' },
      { id: 'wed-d3', name: 'Rumali Roti & Steamed Rice' },
    ],
  },
  Thursday: {
    Breakfast: [
      { id: 'thu-b1', name: 'Chana Masala & Puri / Bhature' },
      { id: 'thu-b2', name: 'Omelette / Boiled Egg', tag: 'High Protein' },
      { id: 'thu-b3', name: 'Hot Tea & Dates', tag: 'Beverage' },
    ],
    Lunch: [
      { id: 'thu-l1', name: 'Chicken Tikka Biryani', tag: 'Signature' },
      { id: 'thu-l2', name: 'Dal Tadka & Mix Raita' },
      { id: 'thu-l3', name: 'Gulab Jamun' },
    ],
    'Evening Refreshment': [
      { id: 'thu-e1', name: 'Chana Jor Garam & Khakhra' },
      { id: 'thu-e2', name: 'Masala Chai', tag: 'Beverage' },
    ],
    Dinner: [
      { id: 'thu-d1', name: 'Mutton Karahi', tag: 'Signature' },
      { id: 'thu-d2', name: 'Tawa Roti & Jeera Rice' },
      { id: 'thu-d3', name: 'Yellow Dal', tag: 'Light' },
    ],
  },
  Friday: {
    Breakfast: [
      { id: 'fri-b1', name: 'Special Jummah Nihari & Paya', tag: 'Signature' },
      { id: 'fri-b2', name: 'Sheermal & Tandoori Roti' },
      { id: 'fri-b3', name: 'Saffron Kahwa & Chai', tag: 'Beverage' },
    ],
    Lunch: [
      { id: 'fri-l1', name: 'Jummah Special Mutton Zafrani Biryani', tag: 'Signature' },
      { id: 'fri-l2', name: 'Chicken Reshmi Masala' },
      { id: 'fri-l3', name: 'Sheer Khurma & Raita' },
    ],
    'Evening Refreshment': [
      { id: 'fri-e1', name: 'Dates, Dry Fruits & Fruit Chaat', tag: 'Light' },
      { id: 'fri-e2', name: 'Mint Tea', tag: 'Beverage' },
    ],
    Dinner: [
      { id: 'fri-d1', name: 'Chicken Angara & Dal Tadka', tag: 'Signature' },
      { id: 'fri-d2', name: 'Rumali Roti & Steamed Rice' },
      { id: 'fri-d3', name: 'Bhindi / Aloo Jeera Sabzi' },
    ],
  },
  Saturday: {
    Breakfast: [
      { id: 'sat-b1', name: 'Upma / Poha & Boiled Egg', tag: 'Light' },
      { id: 'sat-b2', name: 'Bread Butter & Jam' },
      { id: 'sat-b3', name: 'Masala Chai', tag: 'Beverage' },
    ],
    Lunch: [
      { id: 'sat-l1', name: 'Mutton Dalcha & Baghara Rice', tag: 'Signature' },
      { id: 'sat-l2', name: 'Chicken Fry' },
      { id: 'sat-l3', name: 'Kachumber Salad', tag: 'Light' },
    ],
    'Evening Refreshment': [
      { id: 'sat-e1', name: 'Aloo Bonda & Green Chutney' },
      { id: 'sat-e2', name: 'Hot Tea', tag: 'Beverage' },
    ],
    Dinner: [
      { id: 'sat-d1', name: 'Chicken Kadai', tag: 'Signature' },
      { id: 'sat-d2', name: 'Dal Tadka & Rumali Roti' },
      { id: 'sat-d3', name: 'Peas Pulao' },
    ],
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

export const INITIAL_BUILDINGS: BuildingInfo[] = Array.from({ length: 30 }, (_, idx) => {
  const num = idx + 1;
  const row = Math.floor(idx / 6);
  const col = idx % 6;
  const activeHajjis = 140 + ((num * 17) % 90);
  return {
    buildingNo: num,
    name: `Azizia Building #${num}`,
    zone: num <= 10 ? 'Azizia North' : num <= 20 ? 'Azizia Central' : 'Azizia South',
    supervisorId: `SUP${String((idx % 10) + 1).padStart(2, '0')}`,
    supervisorName: SUPERVISOR_NAMES[idx % SUPERVISOR_NAMES.length],
    activeHajjis,
    coverIdsCount: Math.ceil(activeHajjis / 4),
    latOffset: 12 + col * 15 + ((num % 3) - 1) * 2,
    lngOffset: 16 + row * 18 + ((num % 2) * 3),
  };
});

export const INITIAL_STAFF: StaffMember[] = [
  {
    id: 'SUP01',
    name: 'Imran Shaikh',
    role: 'Supervisor',
    phone: '+966 58 299 5201',
    status: 'At Building',
    assignedBuilding: 4,
    mapX: 54,
    mapY: 20,
    batteryPct: 88,
    lastSeen: 'Just now',
  },
  {
    id: 'SUP02',
    name: 'Salman Khan',
    role: 'Supervisor',
    phone: '+966 58 299 5202',
    status: 'Available',
    assignedBuilding: 12,
    mapX: 82,
    mapY: 36,
    batteryPct: 92,
    lastSeen: '1 min ago',
  },
  {
    id: 'SUP03',
    name: 'Tariq Ansari',
    role: 'Supervisor',
    phone: '+966 58 299 5203',
    status: 'At Building',
    assignedBuilding: 19,
    mapX: 16,
    mapY: 68,
    batteryPct: 74,
    lastSeen: '2 mins ago',
  },
  {
    id: 'VAN01',
    name: 'Kitchen Van Alpha (Haji Bilal)',
    role: 'Kitchen Van',
    phone: '+966 58 299 5210',
    status: 'Available',
    mapX: 48,
    mapY: 48,
    vehicle: 'Chiller Van #KSA-401',
    batteryPct: 96,
    lastSeen: 'Just now',
  },
  {
    id: 'VAN02',
    name: 'Kitchen Van Beta (Yusuf)',
    role: 'Kitchen Van',
    phone: '+966 58 299 5211',
    status: 'Delivering Shortage',
    assignedBuilding: 7,
    mapX: 25,
    mapY: 34,
    vehicle: 'Hot-Box Van #KSA-402',
    batteryPct: 81,
    lastSeen: 'Just now',
  },
  {
    id: 'RIDER01',
    name: 'Rider Farhan',
    role: 'Rider',
    phone: '+966 58 299 5220',
    status: 'Available',
    mapX: 65,
    mapY: 58,
    vehicle: 'Express Bike #11',
    batteryPct: 68,
    lastSeen: '3 mins ago',
  },
  {
    id: 'RIDER02',
    name: 'Rider Sameer',
    role: 'Rider',
    phone: '+966 58 299 5221',
    status: 'Available',
    mapX: 35,
    mapY: 75,
    vehicle: 'Express Bike #14',
    batteryPct: 79,
    lastSeen: '1 min ago',
  },
];

export const INITIAL_ALERTS: EmergencyAlert[] = [
  {
    id: 'ALT-1001',
    buildingNo: 7,
    mealType: 'Lunch',
    itemName: 'Rumali Roti',
    shortageQty: 60,
    unit: 'pcs',
    remainingQty: 20,
    urgency: 'High',
    status: 'Claimed',
    triggeredBy: 'Building 7 Supervisor',
    triggeredAt: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
    claimedByBuilding: 5,
    claimedByStaff: 'Nadeem Sayyed',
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

export const INITIAL_INVENTORY: InventoryRecord[] = INITIAL_BUILDINGS.slice(0, 12).map((b) => ({
  buildingNo: b.buildingNo,
  mealType: 'Lunch',
  date: new Date().toISOString().slice(0, 10),
  activeHajjis: b.activeHajjis,
  dispatchedQty: Math.round(b.activeHajjis * 0.35),
  emergencyInQty: b.buildingNo === 7 ? 40 : 0,
  emergencyOutQty: b.buildingNo === 5 ? 40 : 0,
  leftoverWastageQty: (b.buildingNo % 4) + 1,
  unit: 'kg',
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
  lastUpdated: new Date().toISOString(),
};

export function getCurrentMealType(): MealType {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) return 'Breakfast';
  if (hour >= 11 && hour < 16) return 'Lunch';
  if (hour >= 16 && hour < 19) return 'Evening Refreshment';
  return 'Dinner';
}

export function getCurrentDayName(): DayOfWeek {
  return DAYS_OF_WEEK[new Date().getDay()];
}
