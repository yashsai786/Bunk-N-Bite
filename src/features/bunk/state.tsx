/**
 * Central React Context (`BunkProvider` / `useBunk`) managing authentication,
 * role-scoped Firebase RTDB subscriptions, localStorage cart persistence,
 * campus/canteen selection, and order/payment orchestration.
 */
import { initiateRazorpayCheckout } from "@/features/payments/razorpayService";
import React, {
  createContext,
  useContext,
  useRef,
  useEffect,
  useMemo,
  useState,
} from "react";
import { onAuthStateChanged, signInAnonymously, type User as FirebaseUser } from "firebase/auth";
import { toast } from "sonner";
import { auth } from "@/lib/firebase";
import {
  fetchUserProfile,
  ensureUserProfile,
  logoutUser,
  completePasswordlessSignIn,
  isPasswordlessEmailLink,
  getFriendlyAuthErrorMessage,
} from "@/features/auth/services/authService";
import type { UserProfile, UniversityStudentMember } from "@/features/auth/types";
import {
  subscribeToUniversityMembers,
  resolvePendingInvitationsForEmail,
  migrateLegacyUserData,
} from "@/features/students/services/studentService";
import {
  approveUniversityRequestInDb,
  rejectUniversityRequestInDb,
  subscribeToUniversities,
  subscribeToUniversityRequests,
  isUniversityActive,
} from "@/features/universities/services/universityService";
import {
  approveCanteenRequestInDb,
  rejectCanteenRequestInDb,
  subscribeToCanteens,
  subscribeToCanteenRequests,
  toggleCanteenOperationalStatusInDb,
  getCanteenOrderingStatus,
} from "@/features/canteens/services/canteenService";
import {
  createFoodItemInDb,
  deleteFoodItemInDb,
  subscribeToFoods,
  toggleFoodAvailabilityInDb,
  updateFoodItemInDb,
} from "@/features/menu/services/menuService";
import {
  advanceOrderStatusInDb,
  cancelOrderInDb,
  createOrderInDb,
  subscribeToOrders,
  validateCartAndCalculateTotals,
  canUseCashPayment,
  markCashPaymentCollectedInDb,
  formatOrderDateTime,
  generatePublicOrderId,
  generateAtomicPickupToken,
} from "@/features/orders/services/orderService";
import { initializeDatabaseIfEmpty } from "@/lib/firebase/seed";
import { getDefaultTabForRole, getPathForTab, parsePathToTab } from "./routing";
import { subscribeToCanteenCategories } from "@/features/menu/services/categoryService";
import type {
  CanteenCategory,
  Canteen,
  CanteenRequest,
  FoodItem,
  Order,
  OrderStatus,
  PaymentMethod,
  Role,
  StudentUser,
  University,
  UniversityRequest,
} from "./types";

export interface PendingInvitationContext {
  inviteId?: string | undefined;
  token?: string | undefined;
  univId?: string | undefined;
  legacyEmailLink?: boolean | undefined;
}

interface BunkContextType {
  role: Role;
  setRole: (role: Role) => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  selectedUniversityId: string;
  setSelectedUniversityId: (id: string) => void;
  selectedCanteenId: string;
  setSelectedCanteenId: (id: string) => void;

  currentUser: UserProfile | null;
  setCurrentUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  refreshUserProfile: () => Promise<UserProfile | null>;
  pendingInvitation: PendingInvitationContext | null;
  clearPendingInvitation: () => void;
  enrolledUniversityIds: string[];
  studentUniversities: University[];
  isAuthLoading: boolean;
  isDbLoading: boolean;
  isAuthModalOpen: boolean;
  setIsAuthModalOpen: (open: boolean) => void;
  logout: () => Promise<void>;
  seedDatabase: () => Promise<void>;

  universities: University[];
  universityRequests: UniversityRequest[];
  approveUniversityRequest: (requestId: string) => Promise<{ campusCode: string } | null>;
  rejectUniversityRequest: (requestId: string) => Promise<void>;

  canteens: Canteen[];
  canteenRequests: CanteenRequest[];
  approveCanteenRequest: (requestId: string) => Promise<void>;
  rejectCanteenRequest: (requestId: string) => Promise<void>;
  toggleCanteenOperationalStatus: (canteenId: string, nextStatus: "Active" | "Suspended" | "On Hold" | "Rejected") => Promise<void>;

  foods: FoodItem[];
  canteenCategories: CanteenCategory[];
  addFoodItem: (item: Omit<FoodItem, "id">) => Promise<void>;
  updateFoodItem: (id: number, updates: Partial<FoodItem>) => Promise<void>;
  toggleFoodAvailability: (id: number) => Promise<void>;

  students: StudentUser[];
  universityMembers: UniversityStudentMember[];
  isProfileCompletionOpen: boolean;
  setIsProfileCompletionOpen: (open: boolean) => void;
  orders: Order[];
  latestOrder: Order | null;
  advanceOrderStatus: (orderId: string) => Promise<void>;
  cancelOrder: (orderId: string) => Promise<void>;

  cart: Record<number, number>;
  addToCart: (foodId: number) => void;
  updateCartQuantity: (foodId: number, quantity: number) => void;
  removeFromCart: (foodId: number) => void;
  clearCart: () => void;
  cartCount: number;
  cartSubtotal: number;
  cartTax: number;
  cartTotal: number;

  paymentState: "idle" | "processing" | "success" | "failed";
  setPaymentState: (state: "idle" | "processing" | "success" | "failed") => void;
  isCashEligible: boolean;
  processPaymentAndOrder: (paymentMethod: PaymentMethod) => Promise<boolean>;
  markCashPaymentCollected: (orderId: string) => Promise<void>;

  selectedFoodDetail: FoodItem | null;
  setSelectedFoodDetail: (food: FoodItem | null) => void;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  activeOrderIdToTrack: string | null;
  setActiveOrderIdToTrack: (id: string | null) => void;
}

interface StoredCart {
  items: Record<number, number>;
  canteenId?: string | undefined;
  universityId?: string | undefined;
}

/** Returns the per-user or visitor localStorage key for cart isolation. */
function getCartStorageKey(uid?: string): string {
  return uid ? `bunk_n_bite_cart_user_${uid}` : "bunk_n_bite_cart_visitor";
}

/** Safely reads and validates saved cart items from localStorage (returns null on error). */
function readCartFromStorage(key: string): StoredCart | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || typeof parsed.items !== "object" || parsed.items === null) {
      return null;
    }
    const cleanItems: Record<number, number> = {};
    for (const [k, v] of Object.entries(parsed.items)) {
      const id = Number(k);
      const qty = Number(v);
      if (Number.isFinite(id) && Number.isFinite(qty) && qty > 0) {
        cleanItems[id] = Math.floor(qty);
      }
    }
    return {
      items: cleanItems,
      canteenId: typeof parsed.canteenId === "string" ? parsed.canteenId : undefined,
      universityId: typeof parsed.universityId === "string" ? parsed.universityId : undefined,
    };
  } catch {
    return null;
  }
}

/** Persists cart items to localStorage or removes the key when the cart is empty. */
function writeCartToStorage(key: string, data: StoredCart): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    if (Object.keys(data.items).length === 0) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(data));
    }
  } catch {
    // Ignore storage quota or unavailability errors
  }
}

const BunkContext = createContext<BunkContextType | null>(null);

export function BunkProvider({ children }: { children: React.ReactNode }) {
  // Auth state
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // Invitation Context (persisted across auth redirects and refreshes)
  const [pendingInvitation, setPendingInvitation] = useState<PendingInvitationContext | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const params = new URLSearchParams(window.location.search);
      const inviteId = params.get("inviteId") || undefined;
      const token = params.get("token") || undefined;
      const univId = params.get("univId") || undefined;
      const isEmailLinkFlag = params.get("emailLink") === "true";

      if (inviteId && token) {
        const ctx: PendingInvitationContext = { inviteId, token, univId };
        window.sessionStorage.setItem("bunk_pending_invitation", JSON.stringify(ctx));
        return ctx;
      }
      if (isEmailLinkFlag && univId && !isPasswordlessEmailLink(window.location.href)) {
        // Legacy invitation link (?emailLink=true&univId=...)
        const ctx: PendingInvitationContext = { univId, legacyEmailLink: true };
        window.sessionStorage.setItem("bunk_pending_invitation", JSON.stringify(ctx));
        return ctx;
      }
      const saved = window.sessionStorage.getItem("bunk_pending_invitation");
      if (saved) {
        return JSON.parse(saved) as PendingInvitationContext;
      }
    } catch {
      // Ignore storage/URL parse errors
    }
    return null;
  });

  const clearPendingInvitation = () => {
    setPendingInvitation(null);
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.removeItem("bunk_pending_invitation");
        const url = new URL(window.location.href);
        url.searchParams.delete("inviteId");
        url.searchParams.delete("token");
        url.searchParams.delete("univId");
        url.searchParams.delete("emailLink");
        window.history.replaceState({}, document.title, url.pathname + url.search);
      } catch {
        // Ignore
      }
    }
  };

  const refreshUserProfile = async (): Promise<UserProfile | null> => {
    if (!auth.currentUser) return null;
    const updated = await fetchUserProfile(auth.currentUser.uid);
    if (updated) {
      setCurrentUser(updated);
    }
    return updated;
  };

  // App & Navigation State
  // Role is strictly derived from verified Firebase Auth profile. Unauthenticated visitors default to "visitor".
  const role: Role = currentUser?.role || "visitor";
  const [activeTab, setActiveTabState] = useState<string>(() => {
    if (typeof window === "undefined") return "Menu";
    return parsePathToTab(window.location.pathname, "visitor").tab;
  });
  const [selectedUniversityId, setSelectedUniversityIdState] = useState<string>("");
  const [selectedCanteenId, setSelectedCanteenIdState] = useState<string>("");

  const setActiveTab = (tab: string) => {
    setActiveTabState(tab);
    if (typeof window !== "undefined" && !pendingInvitation) {
      const targetPath = getPathForTab(role, tab, activeOrderIdToTrack);
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ tab }, "", targetPath);
      }
    }
  };

  // Enrolled campus IDs vector for student multi-institute membership
  const enrolledUniversityIds = useMemo(() => {
    if (!currentUser) return [];
    const ids = new Set<string>();
    if (currentUser.instituteMemberships) {
      for (const [id, m] of Object.entries(currentUser.instituteMemberships)) {
        if (m.status === "active") ids.add(id);
      }
    }
    if (currentUser.universityId && currentUser.status === "active") {
      ids.add(currentUser.universityId);
    }
    return Array.from(ids);
  }, [currentUser]);

  // Guarded tenant setters enforcing role scoping
  const setSelectedUniversityId = (id: string) => {
    if (currentUser?.role === "university" && currentUser.universityId && id !== currentUser.universityId) {
      toast.error("University Administrators are locked to their assigned campus.");
      return;
    }
    if (currentUser?.role === "canteen" && currentUser.universityId && id !== currentUser.universityId) {
      toast.error("Canteen Managers are locked to their assigned campus.");
      return;
    }
    if (currentUser?.role === "student" && enrolledUniversityIds.length > 0 && !enrolledUniversityIds.includes(id)) {
      toast.error("You are only permitted to access your enrolled campus.");
      return;
    }
    setSelectedUniversityIdState(id);
  };

  const setSelectedCanteenId = (id: string) => {
    if (currentUser?.role === "canteen" && currentUser.canteenId && id !== currentUser.canteenId) {
      toast.error("Canteen Managers are locked to their assigned canteen.");
      return;
    }
    setSelectedCanteenIdState(id);
  };

  // Database Entities (Realtime synced from Firebase)
  const [universities, setUniversities] = useState<University[]>([]);
  const [universityRequests, setUniversityRequests] = useState<UniversityRequest[]>([]);
  const [canteens, setCanteens] = useState<Canteen[]>([]);
  const [canteenRequests, setCanteenRequests] = useState<CanteenRequest[]>([]);
  const [foods, setFoods] = useState<FoodItem[]>([]);
  const [canteenCategories, setCanteenCategories] = useState<CanteenCategory[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [latestOrder, setLatestOrder] = useState<Order | null>(null);
  const [universityMembers, setUniversityMembers] = useState<UniversityStudentMember[]>([]);
  const [isDbLoading, setIsDbLoading] = useState(true);

  // Cart & UI State
  const [cart, setCart] = useState<Record<number, number>>({});
  const cartOwnerKey = getCartStorageKey(currentUser?.uid);
  const hydratedCartKeyRef = useRef<string | null>(null);
  const processedRzpPaymentsRef = useRef<Set<string>>(new Set());

  // Restore cart from localStorage when user identity changes
  useEffect(() => {
    hydratedCartKeyRef.current = null;
    const saved = readCartFromStorage(cartOwnerKey);
    if (saved && Object.keys(saved.items).length > 0) {
      setCart(saved.items);
    } else {
      setCart({});
    }
    hydratedCartKeyRef.current = cartOwnerKey;
  }, [cartOwnerKey]);

  // Persist cart to localStorage on changes (only after hydration for current user)
  useEffect(() => {
    if (hydratedCartKeyRef.current !== cartOwnerKey) return;
    writeCartToStorage(cartOwnerKey, {
      items: cart,
      canteenId: selectedCanteenId || undefined,
      universityId: selectedUniversityId || undefined,
    });
  }, [cart, cartOwnerKey, selectedCanteenId, selectedUniversityId]);
  const [paymentState, setPaymentState] = useState<"idle" | "processing" | "success" | "failed">("idle");
  const [selectedFoodDetail, setSelectedFoodDetail] = useState<FoodItem | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [activeOrderIdToTrack, setActiveOrderIdToTrackState] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem("bunk_active_order_id");
    } catch {
      return null;
    }
  });
  const setActiveOrderIdToTrack = (id: string | null) => {
    setActiveOrderIdToTrackState(id);
    if (typeof window !== "undefined") {
      try {
        if (id) window.localStorage.setItem("bunk_active_order_id", id);
        else window.localStorage.removeItem("bunk_active_order_id");
      } catch {
        // Ignore storage errors
      }
    }
  };
  const [isProfileCompletionOpen, setIsProfileCompletionOpen] = useState(false);

  // Passwordless Email Link Auth Detection on Application Boot
  useEffect(() => {
    if (typeof window !== "undefined" && isPasswordlessEmailLink(window.location.href)) {
      let email = window.localStorage.getItem("emailForSignIn");
      if (!email) {
        email = window.prompt("Please confirm your email address to complete passwordless sign-in:");
      }
      if (email && email.trim()) {
        const cleanEmail = email.trim().toLowerCase();
        completePasswordlessSignIn(cleanEmail, window.location.href)
          .then(async (profile) => {
            setCurrentUser(profile);
            if (profile.role === "student") setActiveTab("Home");
            else if (profile.role === "visitor") setActiveTab("Menu");
            else setActiveTab("Overview");

            toast.success(`Welcome, ${profile.displayName || "Student"}! Signed in via email link.`);
            await resolvePendingInvitationsForEmail(cleanEmail, profile.uid, profile.displayName);
            if (!profile.isProfileComplete) {
              setIsProfileCompletionOpen(true);
            }
            window.history.replaceState({}, document.title, window.location.pathname);
          })
          .catch((err) => {
            toast.error(getFriendlyAuthErrorMessage(err?.code || ""));
          });
      }
    }
  }, []);

  // Browser Back/Forward navigation listener
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handlePopState = () => {
      const parsed = parsePathToTab(window.location.pathname, role);
      setActiveTabState(parsed.tab);
      if (parsed.orderId) setActiveOrderIdToTrack(parsed.orderId);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [role]);

  // Auth Observer
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser: FirebaseUser | null) => {
      setIsAuthLoading(true);
      if (firebaseUser) {
        if (firebaseUser.isAnonymous) {
          setCurrentUser(null);
          setIsAuthLoading(false);
          return;
        }
        try {
          let profile = await fetchUserProfile(firebaseUser.uid);
          // If profile is missing or is student/visitor, check if an administrative role was granted
          if (!profile || profile.role === "student" || profile.role === "visitor") {
            profile = await ensureUserProfile(firebaseUser);
          }
          // Automatically resolve any pending campus invitations for this verified email
          if (profile && profile.role === "student" && profile.email) {
            const activated = await resolvePendingInvitationsForEmail(
              profile.email,
              profile.uid,
              profile.displayName
            );
            if (activated.length > 0) {
              const refreshed = await fetchUserProfile(firebaseUser.uid);
              if (refreshed) profile = refreshed;
            }
          }
          if (profile) {
            setCurrentUser(profile);
            if (typeof window !== "undefined") {
              const parsed = parsePathToTab(window.location.pathname, profile.role);
              setActiveTabState(parsed.tab);
              if (parsed.orderId) setActiveOrderIdToTrack(parsed.orderId);
              if (!pendingInvitation && window.location.pathname === "/") {
                const defaultPath = getPathForTab(profile.role, parsed.tab);
                window.history.replaceState({}, "", defaultPath);
              }
            } else {
              setActiveTabState(getDefaultTabForRole(profile.role));
            }

            if (profile.universityId) setSelectedUniversityIdState(profile.universityId);
            else if (profile.instituteMemberships) {
              const activeMembership = Object.values(profile.instituteMemberships).find((m) => m.status === "active");
              if (activeMembership?.universityId) setSelectedUniversityIdState(activeMembership.universityId);
            }
            if (profile.canteenId) setSelectedCanteenIdState(profile.canteenId);
          }
          // Non-blocking legacy data migration only if owner admin (only owners have permission to scan /users)
          if (profile?.role === "owner") {
            if (profile?.role === "owner") {
              migrateLegacyUserData(firebaseUser.uid).catch(() => { });
            }
          }
        } catch (err) {
          console.error("Auth state synchronization error:", err);
        }
      } else {
        setCurrentUser(null);
        if (typeof window !== "undefined") {
          const parsed = parsePathToTab(window.location.pathname, "visitor");
          setActiveTabState(parsed.tab);
          if (parsed.orderId) setActiveOrderIdToTrack(parsed.orderId);
        } else {
          setActiveTabState("Menu");
        }
      }
      setIsAuthLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Filtered universities strictly reflecting student's enrolled campus vector
  const studentUniversities = useMemo(() => {
    if (role !== "student") return universities;
    return universities.filter((u) => enrolledUniversityIds.includes(u.id));
  }, [role, universities, enrolledUniversityIds]);

  // Synchronize tenant selection when authenticated user profile changes
  useEffect(() => {
    if (currentUser) {
      if (currentUser.role === "university" && currentUser.universityId) {
        setSelectedUniversityIdState(currentUser.universityId);
      } else if (currentUser.role === "canteen") {
        if (currentUser.universityId) setSelectedUniversityIdState(currentUser.universityId);
        if (currentUser.canteenId) setSelectedCanteenIdState(currentUser.canteenId);
      } else if (currentUser.role === "student") {
        const studentUnivs = enrolledUniversityIds
          .map((id) => universities.find((u) => u.id === id))
          .filter((u): u is University => !!u);
        const activeStudentUnivs = studentUnivs.filter((u) => isUniversityActive(u));

        if (activeStudentUnivs.length > 0) {
          if (!activeStudentUnivs.some((u) => u.id === selectedUniversityId)) {
            setSelectedUniversityIdState(activeStudentUnivs[0]!.id);
          }
        } else if (enrolledUniversityIds.length > 0) {
          if (!enrolledUniversityIds.includes(selectedUniversityId)) {
            setSelectedUniversityIdState(enrolledUniversityIds[0] || "");
          }
        } else {
          setSelectedUniversityIdState("");
        }
      }
    } else {
      const activeUnivs = universities.filter((u) => isUniversityActive(u));
      if (selectedUniversityId && !activeUnivs.some((u) => u.id === selectedUniversityId)) {
        setSelectedUniversityIdState(activeUnivs[0]?.id || "");
      }
    }
  }, [currentUser, enrolledUniversityIds, selectedUniversityId, universities]);

  // Synchronize canteen selection whenever active university changes
  useEffect(() => {
    if (selectedUniversityId) {
      const visibleCanteens = canteens.filter(
        (c) => c.universityId === selectedUniversityId && getCanteenOrderingStatus(c).visibleToStudents
      );
      if (visibleCanteens.length > 0) {
        if (selectedCanteenId !== "ALL" && !visibleCanteens.some((c) => c.id === selectedCanteenId)) {
          const firstOpen = visibleCanteens.find((c) => getCanteenOrderingStatus(c).canOrder);
          const defaultId = firstOpen?.id || visibleCanteens[0]?.id || "";
          if (defaultId) setSelectedCanteenIdState(defaultId);
        }
      } else {
        setSelectedCanteenIdState("");
      }
    } else {
      setSelectedCanteenIdState("");
    }
  }, [selectedUniversityId, canteens, selectedCanteenId]);

  // Realtime University Members Listener for selectedUniversityId (only needed for university admin / owner)
  useEffect(() => {
    if (
      !selectedUniversityId ||
      !currentUser ||
      (currentUser.role !== "university" && currentUser.role !== "owner")
    ) {
      setUniversityMembers([]);
      return;
    }
    const unsub = subscribeToUniversityMembers(
      selectedUniversityId,
      (members) => {
        setUniversityMembers(members);
      },
      (err) => {
        console.warn("Could not subscribe to university members:", err);
      }
    );
    return () => unsub();
  }, [selectedUniversityId, currentUser]);

  // Database Listeners
  useEffect(() => {
    let loadedCount = 0;
    const checkLoaded = () => {
      loadedCount += 1;
      if (loadedCount >= 5) {
        setIsDbLoading(false);
      }
    };

    const unsubUniv = subscribeToUniversities((list) => {
      setUniversities(list);
      if (currentUser?.role === "university" && currentUser.universityId) {
        setSelectedUniversityIdState(currentUser.universityId);
      } else if (currentUser?.role === "canteen" && currentUser.universityId) {
        setSelectedUniversityIdState(currentUser.universityId);
      } else if (list.length > 0 && !list.find((u) => u.id === selectedUniversityId)) {
        if (list[0]?.id) setSelectedUniversityIdState(list[0].id);
      } else if (currentUser?.role === "student") {
        const enrolled = currentUser.universityId
          ? [currentUser.universityId]
          : Object.keys(currentUser.instituteMemberships || {}).filter(
            (id) => currentUser.instituteMemberships?.[id]?.status === "active"
          );
        if (enrolled.length > 0 && !enrolled.includes(selectedUniversityId)) {
          setSelectedUniversityIdState(enrolled[0] || "");
        }
      }
      checkLoaded();
    });

    const unsubUnivReq = subscribeToUniversityRequests((reqs) => {
      setUniversityRequests(reqs);
      checkLoaded();
    });

    const unsubCanteens = subscribeToCanteens((list) => {
      setCanteens(list);
      if (currentUser?.role === "canteen" && currentUser.canteenId) {
        setSelectedCanteenIdState(currentUser.canteenId);
      } else if (list.length > 0 && !list.find((c) => c.id === selectedCanteenId)) {
        if (list[0]?.id) setSelectedCanteenIdState(list[0].id);
      }
      checkLoaded();
    });

    const unsubCanteenReq = subscribeToCanteenRequests((reqs) => {
      setCanteenRequests(reqs);
      checkLoaded();
    });

    const unsubFoods = subscribeToFoods((items) => {
      setFoods(items);
      checkLoaded();
    });

    return () => {
      unsubUniv();
      unsubUnivReq();
      unsubCanteens();
      unsubCanteenReq();
      unsubFoods();
    };
  }, [currentUser]);

  useEffect(() => {
    if (isAuthLoading) return;
    setOrders([]);
    const unsubOrders = subscribeToOrders(
      (orderList) => {
        setOrders(orderList);
        setLatestOrder(orderList[0] || null);
      },
      undefined,
      {
        uid: auth.currentUser?.uid,
        role: currentUser?.role || "visitor",
        canteenId: currentUser?.canteenId,
        universityId: currentUser?.universityId,
      }
    );

    return () => {
      unsubOrders();
    };
  }, [isAuthLoading, currentUser?.uid, currentUser?.role, currentUser?.canteenId, currentUser?.universityId]);

  useEffect(() => {
    if (!selectedCanteenId || selectedCanteenId === "ALL") {
      setCanteenCategories([]);
      return;
    }
    const unsubCats = subscribeToCanteenCategories(selectedCanteenId, (cats) => {
      setCanteenCategories(cats);
    });
    return () => unsubCats();
  }, [selectedCanteenId]);

  // Role is locked to authenticated profile; setRole is kept for interface compatibility
  const setRole = (_newRole: Role) => {
    // Arbitrary role switching is disabled. Role is strictly derived from verified Firebase Auth profile.
  };

  // Logout Handler
  const logout = async () => {
    await logoutUser();
    setCurrentUser(null);
    clearCart();
    setActiveTab("Menu");
    toast.info("Logged out successfully");
  };

  // Seed database utility
  const seedDatabase = async () => {
    try {
      const seeded = await initializeDatabaseIfEmpty();
      if (seeded) {
        toast.success("Database populated with initial campus records!");
      } else {
        toast.info("Database is already initialized.");
      }
    } catch (e: any) {
      toast.error("Failed to seed database: " + e?.message);
    }
  };

  // University Request Operations
  const approveUniversityRequest = async (requestId: string): Promise<{ campusCode: string } | null> => {
    const req = universityRequests.find((r) => r.id === requestId);
    if (!req) return null;

    try {
      const campusCode = await approveUniversityRequestInDb(requestId, req);
      toast.success(`${req.university} approved! Campus Code: ${campusCode}`, {
        duration: 7000,
      });
      return { campusCode };
    } catch (err: any) {
      toast.error("Failed to approve request: " + err?.message);
      return null;
    }
  };

  const rejectUniversityRequest = async (requestId: string) => {
    const req = universityRequests.find((r) => r.id === requestId);
    if (!req) return;

    try {
      await rejectUniversityRequestInDb(requestId);
      toast.info(`University request from ${req.requestedBy} rejected`);
    } catch (err: any) {
      toast.error("Failed to reject request: " + err?.message);
    }
  };

  // Canteen Request Operations
  const approveCanteenRequest = async (requestId: string) => {
    const req = canteenRequests.find((r) => r.id === requestId);
    if (!req) return;

    try {
      await approveCanteenRequestInDb(requestId, req);
      toast.success(`Canteen "${req.canteenName}" approved for campus`);
    } catch (err: any) {
      toast.error("Failed to approve canteen: " + err?.message);
    }
  };

  const rejectCanteenRequest = async (requestId: string) => {
    const req = canteenRequests.find((r) => r.id === requestId);
    if (!req) return;

    try {
      await rejectCanteenRequestInDb(requestId);
      toast.info(`Canteen request "${req.canteenName}" rejected`);
    } catch (err: any) {
      toast.error("Failed to reject canteen: " + err?.message);
    }
  };

  const toggleCanteenOperationalStatus = async (
    canteenId: string,
    nextStatus: "Active" | "Suspended" | "On Hold" | "Rejected"
  ) => {
    try {
      await toggleCanteenOperationalStatusInDb(canteenId, nextStatus);
      if (nextStatus === "Active") {
        toast.success("Canteen activated and operational.");
      } else if (nextStatus === "On Hold") {
        toast.warning("Canteen put on hold. Hidden from students and new orders disabled.");
      } else if (nextStatus === "Rejected") {
        toast.warning("Canteen rejected. Hidden from students and new orders disabled.");
      } else {
        toast.warning("Canteen suspended. Ordering disabled for students & visitors.");
      }
    } catch (err: any) {
      toast.error("Failed to update operational status: " + err?.message);
    }
  };

  // Menu Operations
  const addFoodItem = async (item: Omit<FoodItem, "id">) => {
    try {
      await createFoodItemInDb(item);
      toast.success(`${item.name} added to menu`);
    } catch (err: any) {
      toast.error("Failed to add menu item: " + err?.message);
    }
  };

  const updateFoodItem = async (id: number, updates: Partial<FoodItem>) => {
    try {
      await updateFoodItemInDb(id, updates);
      toast.success("Menu item updated");
    } catch (err: any) {
      toast.error("Failed to update item: " + err?.message);
    }
  };

  const toggleFoodAvailability = async (id: number) => {
    const food = foods.find((f) => f.id === id);
    if (!food) return;
    const nextState = !food.available;
    try {
      await toggleFoodAvailabilityInDb(id, nextState);
      toast.info(`${food.name} is now ${nextState ? "Available" : "Unavailable"}`);
    } catch (err: any) {
      toast.error("Failed to toggle availability: " + err?.message);
    }
  };

  // Order Operations
  const advanceOrderStatus = async (orderId: string) => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return;

    const nextStatusMap: Record<OrderStatus, OrderStatus> = {
      Placed: "Preparing",
      Preparing: "Ready",
      Ready: "Completed",
      Completed: "Completed",
      Cancelled: "Cancelled",
    };

    const next = nextStatusMap[order.status];
    const estimatedTime =
      next === "Preparing"
        ? "5-8 mins"
        : next === "Ready"
          ? "Ready for Pickup"
          : "Completed";

    try {
      await advanceOrderStatusInDb(orderId, next, estimatedTime);
      toast.success(`Order ${orderId} status updated to ${next}`);
    } catch (err: any) {
      toast.error("Failed to update order status: " + err?.message);
    }
  };

  const cancelOrder = async (orderId: string) => {
    try {
      await cancelOrderInDb(orderId);
      toast.error(`Order ${orderId} cancelled`);
    } catch (err: any) {
      toast.error("Failed to cancel order: " + err?.message);
    }
  };

  // Cart Operations
  const addToCart = (foodId: number) => {
    const food = foods.find((f) => f.id === foodId);
    if (!food) return;

    // Check canteen operational status
    const targetCanteen = canteens.find((c) => c.id === food.canteenId);
    if (!targetCanteen || targetCanteen.operationalStatus === "Suspended" || targetCanteen.status === "Closed") {
      toast.error("This canteen is currently unavailable for ordering. Please select another canteen.");
      return;
    }

    if (!food.available) {
      toast.error(`${food.name} is currently sold out`);
      return;
    }
    // For visitors, confirm before replacing cart items from another canteen
    if (role === "visitor") {
      const existingFoodIds = Object.keys(cart).map(Number);
      const existingFood = existingFoodIds.length > 0 ? foods.find((f) => f.id === existingFoodIds[0]) : null;
      if (existingFood && existingFood.canteenId !== food.canteenId) {
        const existingCanteenName = canteens.find((c) => c.id === existingFood.canteenId)?.name || "another canteen";
        const newCanteenName = targetCanteen?.name || "this canteen";
        const confirmed = typeof window !== "undefined"
          ? window.confirm(`Your tray has items from ${existingCanteenName}. Clear tray and add ${food.name} from ${newCanteenName}?`)
          : true;
        if (!confirmed) return;
        setCart({ [foodId]: 1 });
        toast.success(`Tray updated with ${food.name}`);
        return;
      }
    }

    setCart((prev) => ({
      ...prev,
      [foodId]: (prev[foodId] || 0) + 1,
    }));
    toast.success(`Added ${food.name} to cart`);
  };

  const updateCartQuantity = (foodId: number, quantity: number) => {
    setCart((prev) => {
      const updated = { ...prev };
      if (quantity <= 0) {
        delete updated[foodId];
      } else {
        updated[foodId] = quantity;
      }
      return updated;
    });
  };

  const removeFromCart = (foodId: number) => {
    setCart((prev) => {
      const updated = { ...prev };
      delete updated[foodId];
      return updated;
    });
    toast.info("Item removed from cart");
  };

  const clearCart = () => {
    setCart({});
  };

  const cartCount = useMemo(() => {
    return Object.values(cart).reduce((sum, qty) => sum + qty, 0);
  }, [cart]);

  const cartSubtotal = useMemo(() => {
    return Object.entries(cart).reduce((sum, [id, qty]) => {
      const food = foods.find((f) => f.id === Number(id));
      return sum + (food ? food.price * qty : 0);
    }, 0);
  }, [cart, foods]);

  const cartTax = useMemo(() => {
    return Math.round(cartSubtotal * 0.05);
  }, [cartSubtotal]);

  const cartTotal = useMemo(() => {
    return cartSubtotal + cartTax;
  }, [cartSubtotal, cartTax]);

  const isCashEligible = useMemo(
    () => canUseCashPayment(currentUser, selectedUniversityId),
    [currentUser, selectedUniversityId]
  );

  // Order Placement & Payment Workflow
  const processPaymentAndOrder = async (
    paymentMethod: PaymentMethod
  ): Promise<boolean> => {
    if (cartCount === 0) {
      toast.error("Cart is empty");
      return false;
    }

    const activeCanteen = canteens.find((c) => c.id === selectedCanteenId) || canteens[0];
    const activeUniv = universities.find((u) => u.id === selectedUniversityId) || universities[0];
    const targetUnivId = activeUniv?.id || "";

    if (paymentMethod === "CASH" && !canUseCashPayment(currentUser, targetUnivId)) {
      setPaymentState("failed");
      toast.error("Cash at Counter is only available to verified campus-authorized students.");
      return false;
    }

    setPaymentState("processing");

    // Group cart items by canteenId so multi-canteen carts generate one order per canteen
    const cartByCanteen: Record<string, Record<number, number>> = {};
    for (const [foodIdStr, qty] of Object.entries(cart)) {
      if (qty <= 0) continue;
      const foodId = Number(foodIdStr);
      const food = foods.find((f) => f.id === foodId);
      const cId = food?.canteenId || activeCanteen?.id || "canteen-central";
      if (!cartByCanteen[cId]) cartByCanteen[cId] = {};
      cartByCanteen[cId][foodId] = qty;
    }

    const canteenIds = Object.keys(cartByCanteen);
    if (canteenIds.length === 0) {
      setPaymentState("failed");
      toast.error("Cart is empty");
      return false;
    }

    const baseTimestamp = Date.now();
    const createdOrders: Order[] = [];

    try {
      let rzpPaymentId: string | undefined;
      if (paymentMethod !== "CASH") {
        let totalInr = 0;
        for (const cId of canteenIds) {
          const subCart = cartByCanteen[cId]!;
          const targetCanteen = canteens.find((c) => c.id === cId) || activeCanteen;
          const validation = validateCartAndCalculateTotals(subCart, foods, targetCanteen);
          if (!validation.isValid) {
            setPaymentState("failed");
            toast.error(validation.error || "Order validation failed. Please check cart items.");
            return false;
          }
          totalInr += validation.total;
        }

        const rzpResult = await initiateRazorpayCheckout({
          amountInr: totalInr,
          prefill: {
            name: currentUser?.displayName || "",
            email: currentUser?.email || "",
          },
        });
        if (!rzpResult?.razorpay_payment_id) {
          setPaymentState("failed");
          toast.error("Missing Razorpay Payment ID.");
          return false;
        }
        if (processedRzpPaymentsRef.current.has(rzpResult.razorpay_payment_id)) {
          return false;
        }
        processedRzpPaymentsRef.current.add(rzpResult.razorpay_payment_id);
        rzpPaymentId = rzpResult.razorpay_payment_id;
      }

      for (let idx = 0; idx < canteenIds.length; idx++) {
        const cId = canteenIds[idx]!;
        const subCart = cartByCanteen[cId]!;
        const targetCanteen = canteens.find((c) => c.id === cId) || activeCanteen;
        const targetUniv = universities.find((u) => u.id === (targetCanteen?.universityId || targetUnivId)) || activeUniv;

        const validation = validateCartAndCalculateTotals(subCart, foods, targetCanteen);
        if (!validation.isValid) {
          setPaymentState("failed");
          toast.error(validation.error || "Order validation failed. Please check cart items.");
          return false;
        }

        const ts = baseTimestamp + idx;
        const resolvedCanteenId = targetCanteen?.id || cId;
        const tokenNumber = await generateAtomicPickupToken(resolvedCanteenId);
        const orderId = generatePublicOrderId();

        const newOrder: Order = {
          ...(rzpPaymentId
            ? {
                razorpayPaymentId: rzpPaymentId,
                isTestOrder: true,
                paymentVerificationStatus: "unverified_test" as const,
              }
            : {}),
          id: orderId,
          tokenNumber,
          customer: currentUser?.displayName || (role === "visitor" ? "Guest Visitor" : "Student"),
          customerRole: role === "visitor" ? "Visitor" : "Student",
          customerEmail: currentUser?.email,
          universityId: targetUniv?.id || targetUnivId || "campus-univ",
          universityName: targetUniv?.name || "Campus",
          canteenId: targetCanteen?.id || cId,
          canteenName: targetCanteen?.name || "Central Canteen",
          pickupCounter: targetCanteen?.counterLocation || "Counter 1",
          items: validation.orderItems,
          subtotal: validation.subtotal,
          platformTax: validation.platformTax,
          total: validation.total,
          status: "Placed",
          paymentMethod,
          paymentStatus: paymentMethod === "CASH" ? "Pending" : "Paid",
          createdAt: ts,
          placedAt: formatOrderDateTime(ts),
          estimatedReadyAt: "10-15 mins",
        };

        await createOrderInDb(newOrder, currentUser);
        createdOrders.push(newOrder);
      }

      const primaryOrder = createdOrders[0]!;
      setLatestOrder(primaryOrder);
      setActiveOrderIdToTrack(primaryOrder.id);
      clearCart();
      setPaymentState("success");
      if (createdOrders.length > 1) {
        toast.success(
          `Placed ${createdOrders.length} separate orders across ${createdOrders.length} canteens!`
        );
      } else {
        toast.success(
          paymentMethod === "CASH"
            ? `Order ${primaryOrder.id} placed! Pay ₹${primaryOrder.total} at the counter.`
            : `Payment verified! Order ${primaryOrder.id} confirmed.`
        );
      }
      return true;
    } catch (err: any) {
      setPaymentState("failed");
      toast.error(err?.message || "Failed to place order in database.");
      return false;
    }
  };

  const markCashPaymentCollected = async (orderId: string) => {
    if (!currentUser || (currentUser.role !== "canteen" && currentUser.role !== "owner" && currentUser.role !== "university")) {
      toast.error("Only authorized canteen staff can collect cash payments.");
      return;
    }
    try {
      await markCashPaymentCollectedInDb(orderId, currentUser.uid);
      toast.success(`Cash payment collected for order ${orderId}`);
    } catch (err: any) {
      toast.error("Failed to record cash collection: " + err?.message);
    }
  };

  // Realtime Enrolled Students for University View
  const students: StudentUser[] = useMemo(() => {
    if (universityMembers.length > 0) {
      return universityMembers.map((m) => ({
        id: m.id,
        studentId: m.studentId || "N/A",
        name: m.name,
        email: m.email,
        universityId: m.universityId,
        department: m.department || "General",
        ordersCount: m.ordersCount || 0,
        status: m.status === "suspended" ? "Suspended" : "Active",
        joinedDate: new Date(m.addedAt).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }),
      }));
    }
    return [];
  }, [universityMembers]);

  return (
    <BunkContext.Provider
      value={{
        role,
        setRole,
        activeTab,
        setActiveTab,
        selectedUniversityId,
        setSelectedUniversityId,
        selectedCanteenId,
        setSelectedCanteenId,
        currentUser,
        setCurrentUser,
        refreshUserProfile,
        pendingInvitation,
        clearPendingInvitation,
        enrolledUniversityIds,
        studentUniversities,
        isAuthLoading,
        isDbLoading,
        isAuthModalOpen,
        setIsAuthModalOpen,
        logout,
        seedDatabase,
        universities,
        universityRequests,
        approveUniversityRequest,
        rejectUniversityRequest,
        canteens,
        canteenRequests,
        approveCanteenRequest,
        rejectCanteenRequest,
        toggleCanteenOperationalStatus,
        foods,
      canteenCategories,
        addFoodItem,
        updateFoodItem,
        toggleFoodAvailability,
        students,
        universityMembers,
        isProfileCompletionOpen,
        setIsProfileCompletionOpen,
        orders,
        latestOrder,
        advanceOrderStatus,
        cancelOrder,
        cart,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        cartCount,
        cartSubtotal,
        cartTax,
        cartTotal,
        paymentState,
        setPaymentState,
        isCashEligible,
        processPaymentAndOrder,
        markCashPaymentCollected,
        selectedFoodDetail,
        setSelectedFoodDetail,
        isCartOpen,
        setIsCartOpen,
        activeOrderIdToTrack,
        setActiveOrderIdToTrack,
      }}
    >
      {children}
    </BunkContext.Provider>
  );
}

export function useBunk() {
  const context = useContext(BunkContext);
  if (!context) {
    throw new Error("useBunk must be used within a BunkProvider");
  }
  return context;
}
