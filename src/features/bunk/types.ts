export type Role = "owner" | "university" | "canteen" | "student" | "visitor";

export type OrderStatus = "Placed" | "Preparing" | "Ready" | "Completed" | "Cancelled";

export type UniversityRequestStatus = "Pending" | "Review" | "Approved" | "Rejected";

export type CanteenStatus = "Open" | "Busy" | "Closed";

export type DayOfWeek = "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun";

export interface DayOperatingHours {
  open: string;
  close: string;
  closed?: boolean;
}

export interface OperatingSchedule {
  defaultOpen: string;
  defaultClose: string;
  weeklyHolidays?: DayOfWeek[];
  dayWise?: Partial<Record<DayOfWeek, DayOperatingHours>>;
  timezone?: string;
}

export interface University {
  id: string;
  name: string;
  location: string;
  campusCode?: string;
  status: "Active" | "Review" | "Inactive" | "On Hold" | "Rejected" | "Pending";
  canteens: number;
  students: string;
  contactPerson: string;
  contactEmail: string;
  joinedDate: string;
}

export interface UniversityRequest {
  id: string;
  university: string;
  requestedBy: string;
  email: string;
  phone: string;
  campusLocation: string;
  city?: string;
  state?: string;
  canteenCountEst: number;
  date: string;
  status: UniversityRequestStatus;
  notes?: string | undefined;
}

export interface Canteen {
  id: string;
  name: string;
  universityId: string;
  universityName: string;
  owner: string;
  ownerEmail: string;
  phone: string;
  status: CanteenStatus;
  operationalStatus?: "Active" | "Suspended" | "On Hold" | "Rejected";
  items: number;
  orders: number;
  openingHours: string;
  counterLocation: string;
  isTemporarilyClosed?: boolean;
  closureReason?: string;
  operatingSchedule?: OperatingSchedule;
}

export interface CanteenRequest {
  id: string;
  canteenName: string;
  campusCode?: string;
  universityId: string;
  universityName: string;
  ownerName: string;
  email: string;
  phone: string;
  cuisine: string;
  date: string;
  status: "Pending" | "Approved" | "Rejected";
  canteenId?: string;
}

export interface CampusCategory {
  id: string;
  universityId: string;
  name: string;
  createdAt?: number;
}

export interface FoodItem {
  id: number;
  canteenId: string;
  name: string;
  price: number;
  category: string;
  image: string;
  emoji?: string | undefined;
  available: boolean;
  prepTime: string;
  description: string;
  isVeg: boolean;
}

export interface CartItem {
  food: FoodItem;
  quantity: number;
}

export interface OrderItem {
  foodId: number;
  name: string;
  quantity: number;
  price: number;
}

export type PaymentMethod = "UPI" | "Cards" | "Net Banking" | "CASH";

export interface Order {
  id: string;
  tokenNumber: string;
  customer: string;
  customerUid?: string;
  razorpayPaymentId?: string;
  isTestOrder?: boolean;
  paymentVerificationStatus?: "unverified_test" | "verified";
  customerRole: "Student" | "Visitor";
  customerEmail?: string | undefined;
  universityId: string;
  universityName: string;
  canteenId: string;
  canteenName: string;
  pickupCounter: string;
  items: OrderItem[];
  subtotal: number;
  platformTax: number;
  total: number;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: "Paid" | "Pending";
  paymentCollectedAt?: number | undefined;
  paymentCollectedBy?: string | undefined;
  createdAt?: number | undefined;
  placedAt: string;
  estimatedReadyAt: string;
}

export interface StudentUser {
  id: string;
  studentId: string;
  name: string;
  email: string;
  universityId: string;
  department: string;
  ordersCount: number;
  status: "Active" | "Suspended";
  joinedDate: string;
}

export interface InstituteMembership {
  universityId: string;
  universityName?: string;
  status: "active" | "suspended" | "removed";
  studentId?: string;
  department?: string;
  addedAt: number;
  addedBy: string;
  updatedAt?: number;
  updatedBy?: string;
}

export interface StudentInvitation {
  id: string;
  email: string;
  name?: string;
  studentId?: string;
  department?: string;
  universityId: string;
  universityName: string;
  status: "pending" | "accepted" | "expired" | "cancelled";
  invitedAt: number;
  invitedBy: string;
  acceptedAt?: number;
}

export interface UniversityStudentMember {
  id: string;
  uid?: string;
  email: string;
  name: string;
  studentId?: string;
  department?: string;
  universityId: string;
  universityName?: string;
  status: "active" | "suspended" | "removed" | "pending";
  isInvitation?: boolean;
  invitationId?: string;
  ordersCount?: number;
  addedAt: number;
  addedBy: string;
  updatedAt?: number;
  updatedBy?: string;
}
