export type MealType = 'Breakfast' | 'Lunch' | 'Evening Refreshment' | 'Dinner';

export type DayOfWeek =
  | 'Sunday'
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday';

export type ReviewGrade = 'A' | 'B' | 'C' | 'D';

export type ReviewLanguage = 'en' | 'hi' | 'ur' | 'ar';

export interface MenuDish {
  id: string;
  name: string;
  description?: string;
  tag?: 'Signature' | 'High Protein' | 'Light' | 'Beverage';
  demandType?: 'Regular' | 'High-Demand';
}

export type WeeklyMenu = Record<DayOfWeek, Record<MealType, MenuDish[]>>;

export interface OfficeLocation {
  id: string;
  label: string;
  country: 'India' | 'Saudi Arabia';
  address: string;
  phone: string;
}

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  badge?: string;
}

export interface SaudiPartner {
  id: string;
  name: string;
  city: string;
  role: string;
  verified: boolean;
}

export interface CmsConfig {
  brandName: string;
  logoUrl: string;
  logoText: string;
  logoShape: 'rounded' | 'circle' | 'square';
  logoSize: number;
  primaryColor: string;
  accentColor: string;
  heroHeadline: string;
  heroSubheadline: string;
  heroTagline: string;
  secondaryTagline: string;
  announcementTicker: string;
  heroBadgeText: string;
  heroPromoImageUrl: string;
  minaPauseNotice: string;
  credentialRef: string;
  tiffinFeatureText: string;
  email: string;
  website: string;
  phones: string[];
  googleMapsApiKey?: string;
  indiaPackagePrice: string;
  saudiPackagePrice: string;
  offices: OfficeLocation[];
  team: TeamMember[];
  partners: SaudiPartner[];
  bankDetails: {
    bankName: string;
    accountName: string;
    accountNumber: string;
    ifscOrIban: string;
  };
}

export interface BuildingInfo {
  buildingNo: number;
  name: string;
  zone: string;
  supervisorId: string;
  supervisorName: string;
  activeHajjis: number;
  coverIdsCount: number;
  lat: number;
  lng: number;
  latOffset: number; // normalized 0-100 map X coordinate
  lngOffset: number; // normalized 0-100 map Y coordinate
  awayMadinah?: boolean;
  awayStartDate?: string;
  awayEndDate?: string;
}

export type StaffRole =
  | 'Building Supervisor'
  | 'Central Kitchen Head'
  | 'Delivery Rider'
  | 'Sub-Admin';

export interface StaffMember {
  id: string;
  name: string;
  role: StaffRole;
  phone: string;
  pin: string;
  active: boolean;
  isOnlineDuty?: boolean;
  assignment: 'Building' | 'Central Kitchen' | 'Floating Rider';
  status: 'Available' | 'Delivering Shortage' | 'At Building';
  assignedBuilding?: number;
  lat: number;
  lng: number;
  mapX: number; // 0-100
  mapY: number; // 0-100
  vehicle?: string;
  batteryPct: number;
  accuracyMeters?: number;
  lastSeen: string;
  updatedAt?: string;
}

export type AlertStatus =
  | 'UNCLAIMED'
  | 'PARTIALLY_CLAIMED'
  | 'FULLY_CLAIMED'
  | 'DELIVERED'
  | 'Unclaimed'
  | 'Claimed'
  | 'Assigned'
  | 'In Transit'
  | 'Delivered';
export type AlertUrgency = 'Critical' | 'High';

export interface AlertClaim {
  claim_id: string;
  staff_id: string;
  staff_name: string;
  staff_phone: string;
  staff_role?: string;
  staff_building: number;
  staff_lat?: number;
  staff_lng?: number;
  qty: number;
  eta_minutes: number;
  claimed_at: string;
  status: 'IN_TRANSIT' | 'DELIVERED' | 'RELEASED';
}

export interface ShortageItemEntry {
  name: string;
  qty: number;
  unit: string;
}

export interface EmergencyAlert {
  id: string;
  buildingNo: number;
  requesterStaffId?: string;
  requesterName?: string;
  requesterPhone?: string;
  requesterBuilding?: number;
  requesterLat?: number;
  requesterLng?: number;
  dayOfWeek?: DayOfWeek;
  mealType: MealType;
  itemName: string;
  shortageQty: number;
  totalQuantity?: number;
  unit: string;
  platesCount?: number;
  items?: ShortageItemEntry[];
  remainingQty: number;
  claimedQuantity?: number;
  claims?: AlertClaim[];
  voiceNoteData?: string;
  urgency: AlertUrgency;
  status: AlertStatus;
  triggeredBy: string;
  triggeredAt: string;
  claimedByBuilding?: number;
  claimedByStaff?: string;
  claimedByPhone?: string;
  claimedByRole?: string;
  claimedQty?: number;
  etaMinutes?: number;
  claimedAt?: string;
  deliveredAt?: string;
  assignedStaffId?: string;
  assignedStaffName?: string;
  notes?: string;
}

export interface CoverPackageRecord {
  coverId: string;
  headName: string;
  buildingNo: number;
  groupSize: number;
  packageType: '₹42,000 India Booking' | '₹47,000 Saudi Booking';
  paymentStatus: '50% Advance' | 'Paid';
  tiffinStatus: 'Issued' | 'Pending';
  arrivalDate?: string;
  departureDate?: string;
  awayMadinah?: boolean;
}

export interface HajjModeConfig {
  active: boolean;
  startDate?: string;
  endDate?: string;
  resumePct: 0 | 50 | 100;
  stayBackByBuilding: Record<number, number>;
}

export type LeftoverReason =
  | 'Hajji Haram mein the'
  | 'Late Delivery'
  | 'Taste/Spice Issue'
  | 'Kitchen se zyada aaya';

export interface PaxRatios {
  traySabziPax: number;
  degBiryaniPax: number;
  packetRotiCount: number;
  packetRotiPax: number;
}

export interface InventoryRecord {
  buildingNo: number;
  mealType: MealType;
  date: string;
  activeHajjis: number;
  dispatchedQty: number;
  emergencyInQty: number;
  emergencyOutQty: number;
  leftoverWastageQty: number;
  unit: string;
  leftoverReason?: LeftoverReason;
  leftoverPhotoUrl?: string;
  dispatchedAt?: string;
  dispatchedBy?: string;
}

export interface HajjiReview {
  id: string;
  coverId: string;
  buildingNo: number;
  personName: string;
  personIndex: number;
  totalPersonsInCover: number;
  grade: ReviewGrade;
  description: string;
  language: ReviewLanguage;
  supervisorCode?: string;
  mealType: MealType;
  createdAt: string;
  pinned?: boolean;
  hidden?: boolean;
}

export interface OfflineQueueItem {
  id: string;
  type: 'alert' | 'inventory' | 'review' | 'cms';
  payload: unknown;
  createdAt: string;
  retries: number;
}

export interface FaithFoodState {
  cms: CmsConfig;
  menu: WeeklyMenu;
  buildings: BuildingInfo[];
  staff: StaffMember[];
  alerts: EmergencyAlert[];
  inventory: InventoryRecord[];
  reviews: HajjiReview[];
  coverPackages: CoverPackageRecord[];
  minaPauseActive: boolean;
  hajjMode?: HajjModeConfig;
  paxRatios?: PaxRatios;
  lastUpdated: string;
}
