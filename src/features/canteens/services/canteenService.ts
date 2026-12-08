import {
  ref,
  get,
  set,
  push,
  update,
  onValue,
  type Unsubscribe,
} from "firebase/database";
import { db } from "@/lib/firebase";
import type { Canteen, CanteenRequest, DayOfWeek, OperatingSchedule } from "@/features/bunk/types";
import { encodeEmailKey, cleanForFirebase } from "@/features/auth/services/authService";
import { findUserByEmail } from "@/features/students/services/studentService";

/**
 * Realtime listener for Canteens
 */
export function subscribeToCanteens(
  onData: (canteens: Canteen[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const canteensRef = ref(db, "canteens");
  return onValue(
    canteensRef,
    (snapshot) => {
      if (snapshot.exists()) {
        const val = snapshot.val();
        const list: Canteen[] = Object.keys(val).map((key) => ({
          ...val[key],
          id: val[key].id || key,
        }));
        onData(list);
      } else {
        onData([]);
      }
    },
    onError
  );
}

/**
 * Realtime listener for Canteen Requests
 */
export function subscribeToCanteenRequests(
  onData: (requests: CanteenRequest[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const reqRef = ref(db, "canteenRequests");
  return onValue(
    reqRef,
    (snapshot) => {
      if (snapshot.exists()) {
        const val = snapshot.val();
        const list: CanteenRequest[] = Object.keys(val).map((key) => ({
          ...val[key],
          id: val[key].id || key,
        }));
        onData(list);
      } else {
        onData([]);
      }
    },
    onError
  );
}

import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { ensureUserProfile } from "@/features/auth/services/authService";
import { resolveCampusCode } from "@/features/universities/services/universityService";

/**
 * Submit a Canteen Onboarding Request using a 6-character Campus Code
 */
export async function submitCanteenRequestWithCampusCode(data: {
  canteenName: string;
  ownerName: string;
  email: string;
  password?: string | undefined;
  phone?: string | undefined;
  campusCode: string;
  cuisine?: string | undefined;
}): Promise<string> {
  const normalizedCode = data.campusCode.trim().toUpperCase();
  const campus = await resolveCampusCode(normalizedCode);

  if (!campus) {
    throw new Error("Invalid or unverified Campus Code. Please confirm the 6-character code with your university administration.");
  }

  // If user is not authenticated and password was supplied, register or authenticate account
  let uid = auth.currentUser?.uid;
  if (!uid && data.password) {
    if (data.password.length < 6) {
      throw new Error("Password must be at least 6 characters.");
    }
    try {
      const cred = await createUserWithEmailAndPassword(auth, data.email.trim(), data.password);
      uid = cred.user.uid;
      await ensureUserProfile(cred.user, {
        displayName: data.ownerName.trim(),
        role: "canteen",
        universityId: campus.universityId,
        universityName: campus.universityName,
      });
    } catch (authErr: any) {
      if (authErr?.code === "auth/email-already-in-use") {
        try {
          const cred = await signInWithEmailAndPassword(auth, data.email.trim(), data.password);
          uid = cred.user.uid;
          await ensureUserProfile(cred.user, {
            displayName: data.ownerName.trim(),
            role: "canteen",
            universityId: campus.universityId,
            universityName: campus.universityName,
          });
        } catch {
          throw new Error("An account with this email already exists, and the password entered did not match.");
        }
      } else {
        throw new Error(authErr?.message || "Could not create canteen owner account.");
      }
    }
  }

  if (uid) {
    await update(ref(db, `users/${uid}`), {
      role: "canteen",
      universityId: campus.universityId,
      universityName: campus.universityName,
      updatedAt: Date.now(),
    });
  }

  const reqRef = ref(db, "canteenRequests");
  const newRef = push(reqRef);
  const id = newRef.key!;

  const newRequest: CanteenRequest = {
    id,
    canteenName: data.canteenName.trim(),
    campusCode: normalizedCode,
    universityId: campus.universityId,
    universityName: campus.universityName,
    ownerName: data.ownerName.trim(),
    email: data.email.trim(),
    phone: data.phone?.trim() || "+91 98765 00000",
    cuisine: data.cuisine?.trim() || "Multi-Cuisine",
    status: "Pending",
    date: new Date().toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }),
  };

  await set(newRef, newRequest);
  return id;
}

/**
 * Approve a Canteen Onboarding Request (University Admin operation)
 */
export async function approveCanteenRequestInDb(
  requestId: string,
  request: CanteenRequest
): Promise<void> {
  const cleanEmail = request.email.trim().toLowerCase();

  // Reuse canonical canteenId if already assigned or if a canteen for this owner+campus exists
  let canteenId = request.canteenId;
  let existingCanteen: Partial<Canteen> | null = null;

  if (canteenId) {
    const snap = await get(ref(db, `canteens/${canteenId}`));
    if (snap.exists()) {
      existingCanteen = snap.val();
    }
  }

  if (!existingCanteen) {
    const canteensSnap = await get(ref(db, "canteens"));
    if (canteensSnap.exists()) {
      const allCanteens = canteensSnap.val() as Record<string, Canteen>;
      const match = Object.entries(allCanteens).find(
        ([, c]) =>
          c.ownerEmail?.trim().toLowerCase() === cleanEmail &&
          c.universityId === request.universityId
      );
      if (match) {
        canteenId = match[0];
        existingCanteen = match[1];
      }
    }
  }

  if (!canteenId) {
    canteenId = `canteen-${Date.now()}`;
  }

  // 1. Update request status with assigned canteenId
  await update(ref(db, `canteenRequests/${requestId}`), {
    status: "Approved",
    canteenId,
  });

  // 2. Update existing canteen record or create a new one
  if (existingCanteen) {
    await update(
      ref(db, `canteens/${canteenId}`),
      cleanForFirebase({
        name: request.canteenName,
        owner: request.ownerName,
        ownerEmail: cleanEmail,
        phone: request.phone,
        status: "Open",
        operationalStatus: "Active",
      })
    );
  } else {
    const newCanteen: Canteen = {
      id: canteenId,
      name: request.canteenName,
      universityId: request.universityId,
      universityName: request.universityName,
      owner: request.ownerName,
      ownerEmail: cleanEmail,
      phone: request.phone,
      status: "Open",
      operationalStatus: "Active",
      items: 0,
      orders: 0,
      openingHours: "08:30 AM – 08:00 PM",
      counterLocation: "Food Court Counter",
    };

    await set(ref(db, `canteens/${canteenId}`), cleanForFirebase(newCanteen));
  }

  // 3. Grant pre-approved Canteen Owner role
  try {
    await set(ref(db, `preapprovedRoles/${encodeEmailKey(cleanEmail)}`), {
      email: cleanEmail,
      role: "canteen",
      canteenId,
      canteenName: request.canteenName,
      universityId: request.universityId,
      universityName: request.universityName,
      grantedAt: Date.now(),
    });
  } catch (err) {
    console.warn("Could not write to preapprovedRoles for canteen:", err);
  }

  // 4. Upgrade existing user in users table if they already registered
  try {
    const existingUser = await findUserByEmail(cleanEmail);
    if (existingUser) {
      await update(ref(db, `users/${existingUser.uid}`), cleanForFirebase({
        role: "canteen",
        canteenId,
        canteenName: request.canteenName,
        universityId: request.universityId,
        universityName: request.universityName,
        updatedAt: Date.now(),
      }));
    }
  } catch (err) {
    console.warn("Could not check/upgrade existing user in users table:", err);
  }
}

/**
 * Update Canteen Operational Status (Active / On Hold / Rejected / Suspended)
 * Controlled exclusively by University Admin for this campus.
 */
export async function toggleCanteenOperationalStatusInDb(
  canteenId: string,
  nextOperationalStatus: "Active" | "Suspended" | "On Hold" | "Rejected"
): Promise<void> {
  await update(ref(db, `canteens/${canteenId}`), {
    operationalStatus: nextOperationalStatus,
    status: nextOperationalStatus === "Active" ? "Open" : "Closed",
  });
}

/**
 * Reject a Canteen Onboarding Request
 */
export async function rejectCanteenRequestInDb(requestId: string): Promise<void> {
  await update(ref(db, `canteenRequests/${requestId}`), {
    status: "Rejected",
  });
}

/** Returns true if the canteen has not been put On Hold, Rejected, or Suspended by Campus Admin. */
export function isCanteenAdminApproved(canteen: Canteen): boolean {
  return (
    canteen.operationalStatus !== "On Hold" &&
    canteen.operationalStatus !== "Rejected" &&
    canteen.operationalStatus !== "Suspended"
  );
}

/** Evaluates whether the current time falls within the canteen's configured operating schedule and non-holiday days. */
export function isWithinOperatingHours(canteen: Canteen, now: Date = new Date()): boolean {
  // Current schedule configured by the Canteen Owner; undefined for legacy canteens
  const schedule = canteen.operatingSchedule;
  if (!schedule) return true;

  // Campus timezone (defaults to IST) used so opening/closing checks are independent of browser locale
  const tz = schedule.timezone || "Asia/Kolkata";
  // Formatters extract the short weekday ("Mon".."Sun") and 24-hour "HH:mm" in campus timezone
  const dayFormatter = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: tz });
  const timeFormatter = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: tz,
  });

  const day = dayFormatter.format(now) as DayOfWeek;
  const currentHHMM = timeFormatter.format(now);

  if (schedule.weeklyHolidays?.includes(day)) {
    return false;
  }

  const dayConfig = schedule.dayWise?.[day];
  if (dayConfig?.closed) {
    return false;
  }

  const openTime = dayConfig?.open || schedule.defaultOpen;
  const closeTime = dayConfig?.close || schedule.defaultClose;
  if (!openTime || !closeTime) return true;

  return currentHHMM >= openTime && currentHHMM <= closeTime;
}

/** Computes student visibility and ordering eligibility by combining Campus Admin approval, manual closure, and operating hours. */
export function getCanteenOrderingStatus(
  canteen: Canteen,
  now: Date = new Date()
): { visibleToStudents: boolean; canOrder: boolean; reason?: string } {
  // Campus Admin restriction takes highest priority: hide from students and block orders
  if (!isCanteenAdminApproved(canteen)) {
    return {
      visibleToStudents: false,
      canOrder: false,
      reason: "This canteen is currently unavailable.",
    };
  }

  // Owner manual temporary closure overrides scheduled operating hours until reopened
  if (canteen.isTemporarilyClosed || canteen.status === "Closed") {
    return {
      visibleToStudents: true,
      canOrder: false,
      reason: canteen.closureReason
        ? `Temporarily Closed: ${canteen.closureReason}`
        : "Temporarily Closed by canteen owner.",
    };
  }

  // Outside configured operating hours or on a weekly holiday: visible but ordering disabled
  if (!isWithinOperatingHours(canteen, now)) {
    return {
      visibleToStudents: true,
      canOrder: false,
      reason: `Outside operating hours (${canteen.openingHours}).`,
    };
  }

  return { visibleToStudents: true, canOrder: true };
}

/**
 * Update Canteen Owner temporary availability (Open / Temporarily Closed)
 */
export async function updateCanteenAvailabilityInDb(
  canteenId: string,
  isTemporarilyClosed: boolean,
  closureReason?: string
): Promise<void> {
  await update(ref(db, `canteens/${canteenId}`), {
    isTemporarilyClosed,
    closureReason: isTemporarilyClosed ? (closureReason?.trim() || "") : "",
    status: isTemporarilyClosed ? "Closed" : "Open",
  });
}

/**
 * Update Canteen Owner operating hours schedule
 */
export async function updateCanteenOperatingHoursInDb(
  canteenId: string,
  operatingSchedule: OperatingSchedule,
  openingHours: string
): Promise<void> {
  await update(
    ref(db, `canteens/${canteenId}`),
    cleanForFirebase({
      operatingSchedule,
      openingHours,
    })
  );
}
