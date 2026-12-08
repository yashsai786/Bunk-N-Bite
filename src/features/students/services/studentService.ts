/**
 * Student Membership & Invitation Service.
 * Manages single/bulk student onboarding, campus-scoped memberships under
 * `universityMemberships/{universityId}`, and invitation/campus-code redemption.
 */
import {
  ref,
  get,
  set,
  update,
  remove,
  push,
  onValue,
  query,
  orderByChild,
  equalTo,
  type Unsubscribe,
} from "firebase/database";
/**
 * Student Membership & Invitation Service.
 * Manages single/bulk student onboarding, campus-scoped memberships under
 * `universityMemberships/{universityId}`, and invitation/campus-code redemption.
 */
import { db } from "@/lib/firebase";
import type {
  InstituteMembership,
  UserProfile,
  StudentInvitation,
  UniversityStudentMember,
} from "@/features/auth/types";
/**
 * Student Membership & Invitation Service.
 * Manages single/bulk student onboarding, campus-scoped memberships under
 * `universityMemberships/{universityId}`, and invitation/campus-code redemption.
 */
import {
  queueWelcomeExistingEmail,
  queueInviteNewEmail,
} from "@/features/mail/services/mailService";
/**
 * Student Membership & Invitation Service.
 * Manages single/bulk student onboarding, campus-scoped memberships under
 * `universityMemberships/{universityId}`, and invitation/campus-code redemption.
 */
import { resolveCampusCode } from "@/features/universities/services/universityService";
/**
 * Student Membership & Invitation Service.
 * Manages single/bulk student onboarding, campus-scoped memberships under
 * `universityMemberships/{universityId}`, and invitation/campus-code redemption.
 */
import { cleanForFirebase } from "@/features/auth/services/authService";

/**
 * Subscribe to Realtime university student memberships
 */
export function subscribeToUniversityMembers(
  universityId: string,
  onData: (members: UniversityStudentMember[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const membersRef = ref(db, `universityMemberships/${universityId}`);
  return onValue(
    membersRef,
    (snapshot) => {
      if (snapshot.exists()) {
        const val = snapshot.val();
        const list: UniversityStudentMember[] = Object.keys(val).map((key) => ({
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
 * Find a user in the `users` table by email
 */
export async function findUserByEmail(email: string): Promise<UserProfile | null> {
  const cleanEmail = email.trim().toLowerCase();
  try {
    const q = query(ref(db, "users"), orderByChild("email"), equalTo(cleanEmail));
    const snapshot = await get(q);
    if (snapshot.exists()) {
      const val = snapshot.val();
      const firstKey = Object.keys(val)[0];
      if (firstKey && val[firstKey]) {
        return val[firstKey] as UserProfile;
      }
    }
  } catch (err) {
    console.warn("Index query on users.email failed, falling back to direct scan:", err);
    try {
      const allUsersSnap = await get(ref(db, "users"));
      if (allUsersSnap.exists()) {
        const val = allUsersSnap.val();
        for (const uid of Object.keys(val)) {
          if (val[uid]?.email?.toLowerCase() === cleanEmail) {
            return val[uid] as UserProfile;
          }
        }
      }
    } catch (fallbackErr) {
      console.error("Could not scan users:", fallbackErr);
    }
  }
  return null;
}

function generateInvitationToken(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replace(/-/g, "");
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Add a single student by email
 */
export async function addSingleStudent(
  universityId: string,
  universityName: string,
  data: {
    email: string;
    name?: string | undefined;
    studentId?: string | undefined;
    department?: string | undefined;
  },
  adminUid: string
): Promise<{ success: boolean; isExistingAccount: boolean; memberId: string }> {
  const cleanEmail = data.email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) {
    throw new Error("A valid email address is required.");
  }

  const now = Date.now();
  const existingUser = await findUserByEmail(cleanEmail);

  if (existingUser) {
    const uid = existingUser.uid;
    const existingMembership = existingUser.instituteMemberships?.[universityId];

    if (existingMembership && existingMembership.status === "active") {
      throw new Error(`Student ${cleanEmail} is already actively enrolled in this university.`);
    }

    // 1. Add/Update institute membership on user profile
    const membership: InstituteMembership = {
      universityId,
      universityName,
      status: "active",
      studentId: data.studentId?.trim() || existingMembership?.studentId,
      department: data.department?.trim() || existingMembership?.department || "General",
      addedAt: existingMembership?.addedAt || now,
      addedBy: adminUid,
      updatedAt: now,
      updatedBy: adminUid,
    };

    await update(ref(db, `users/${uid}/instituteMemberships/${universityId}`), membership);

    // Also update active university context if user has none
    if (!existingUser.universityId) {
      await update(ref(db, `users/${uid}`), {
        universityId,
        universityName,
      });
    }

    // 2. Index in universityMemberships/{universityId}/{uid}
    const memberRecord: UniversityStudentMember = {
      id: uid,
      uid,
      email: cleanEmail,
      name: data.name?.trim() || existingUser.displayName || cleanEmail.split("@")[0] || "Student",
      studentId: data.studentId?.trim() || existingMembership?.studentId || "",
      department: data.department?.trim() || existingMembership?.department || "General",
      universityId,
      universityName,
      status: "active",
      isInvitation: false,
      addedAt: existingMembership?.addedAt || now,
      addedBy: adminUid,
      updatedAt: now,
      updatedBy: adminUid,
    };

    await set(ref(db, `universityMemberships/${universityId}/${uid}`), memberRecord);

    // 3. Queue Welcome Email
    await queueWelcomeExistingEmail({
      email: cleanEmail,
      studentName: memberRecord.name,
      studentId: memberRecord.studentId,
      universityId,
      universityName,
    });

    return { success: true, isExistingAccount: true, memberId: uid };
  } else {
    // New Account: Create invitation and pending membership
    const invRef = push(ref(db, "studentInvitations"));
    const invitationId = invRef.key!;
    const inviteToken = generateInvitationToken();
    const expiresAt = now + 7 * 24 * 60 * 60 * 1000; // 7 days

    const invitation: StudentInvitation = {
      id: invitationId,
      email: cleanEmail,
      name: data.name?.trim() || undefined,
      studentId: data.studentId?.trim() || undefined,
      department: data.department?.trim() || "General",
      universityId,
      universityName,
      status: "pending",
      token: inviteToken,
      expiresAt,
      invitedAt: now,
      invitedBy: adminUid,
    };

    await set(invRef, cleanForFirebase(invitation));

    // Index in universityMemberships
    const memberRecord: UniversityStudentMember = {
      id: invitationId,
      email: cleanEmail,
      name: data.name?.trim() || cleanEmail.split("@")[0] || "Invited Student",
      studentId: data.studentId?.trim() || "",
      department: data.department?.trim() || "General",
      universityId,
      universityName,
      status: "pending",
      isInvitation: true,
      invitationId,
      addedAt: now,
      addedBy: adminUid,
    };

    await set(ref(db, `universityMemberships/${universityId}/${invitationId}`), cleanForFirebase(memberRecord));

    // Queue Invitation Email & Dispatch Passwordless Link
    await queueInviteNewEmail({
      email: cleanEmail,
      studentName: data.name?.trim(),
      studentId: data.studentId?.trim(),
      universityId,
      universityName,
      inviteId: invitationId,
      inviteToken,
    });

    return { success: true, isExistingAccount: false, memberId: invitationId };
  }
}

/**
 * Remove a student from a university
 * Strict: Never deletes Firebase Auth account or global profile or other memberships!
 */
export async function removeStudentMembership(
  universityId: string,
  memberId: string,
  adminUid: string
): Promise<void> {
  const memberSnap = await get(ref(db, `universityMemberships/${universityId}/${memberId}`));
  if (!memberSnap.exists()) {
    throw new Error("Student membership record not found.");
  }

  const member = memberSnap.val() as UniversityStudentMember;

  // 1. Remove from universityMemberships
  await remove(ref(db, `universityMemberships/${universityId}/${memberId}`));

  // 2. If it was an invitation, cancel invitation
  if (member.isInvitation && member.invitationId) {
    await update(ref(db, `studentInvitations/${member.invitationId}`), {
      status: "cancelled",
    });
  }

  // 3. If it is an existing user account
  if (member.uid) {
    const userRef = ref(db, `users/${member.uid}`);
    const userSnap = await get(userRef);

    if (userSnap.exists()) {
      const user = userSnap.val() as UserProfile;

      // Remove specific institute membership
      await remove(ref(db, `users/${member.uid}/instituteMemberships/${universityId}`));

      // If active context matches removed university, switch to another active one or null
      if (user.universityId === universityId) {
        const remaining = { ...(user.instituteMemberships || {}) };
        delete remaining[universityId];

        const otherActive = Object.values(remaining).find((m) => m.status === "active");
        await update(userRef, {
          universityId: otherActive?.universityId || null,
          universityName: otherActive?.universityName || null,
          updatedAt: Date.now(),
        });
      }
    }
  }
}

/**
 * Suspend or reactivate a student's membership for a specific university
 */
export async function setStudentMembershipStatus(
  universityId: string,
  memberId: string,
  newStatus: "active" | "suspended",
  adminUid: string
): Promise<void> {
  const memberRef = ref(db, `universityMemberships/${universityId}/${memberId}`);
  const memberSnap = await get(memberRef);
  if (!memberSnap.exists()) {
    throw new Error("Student record not found in this university.");
  }

  const member = memberSnap.val() as UniversityStudentMember;
  const now = Date.now();

  // Update universityMemberships record
  await update(memberRef, {
    status: newStatus,
    updatedAt: now,
    updatedBy: adminUid,
  });

  // If user account exists, update user's instituteMemberships
  if (member.uid) {
    await update(ref(db, `users/${member.uid}/instituteMemberships/${universityId}`), {
      status: newStatus,
      updatedAt: now,
      updatedBy: adminUid,
    });
  }
}

/**
 * Bulk suspend or reactivate student memberships
 */
export async function bulkUpdateStudentStatus(
  universityId: string,
  emails: string[],
  newStatus: "active" | "suspended",
  adminUid: string
): Promise<{ updatedCount: number; notFoundEmails: string[]; failedCount: number }> {
  const membersSnap = await get(ref(db, `universityMemberships/${universityId}`));
  if (!membersSnap.exists()) {
    return { updatedCount: 0, notFoundEmails: emails, failedCount: 0 };
  }

  const membersVal = membersSnap.val();
  const emailToMemberMap: Record<string, UniversityStudentMember> = {};

  Object.keys(membersVal).forEach((key) => {
    const item = membersVal[key] as UniversityStudentMember;
    if (item.email) {
      emailToMemberMap[item.email.toLowerCase().trim()] = { ...item, id: key };
    }
  });

  let updatedCount = 0;
  let failedCount = 0;
  const notFoundEmails: string[] = [];

  // Process in bounded batches of 50
  const BATCH_SIZE = 50;
  for (let i = 0; i < emails.length; i += BATCH_SIZE) {
    const slice = emails.slice(i, i + BATCH_SIZE);
    await Promise.all(
      slice.map(async (rawEmail) => {
        const clean = rawEmail.toLowerCase().trim();
        const member = emailToMemberMap[clean];
        if (!member) {
          notFoundEmails.push(clean);
          return;
        }

        try {
          await setStudentMembershipStatus(universityId, member.id, newStatus, adminUid);
          updatedCount += 1;
        } catch (err) {
          console.error(`Failed to update status for ${clean}:`, err);
          failedCount += 1;
        }
      })
    );
  }

  return { updatedCount, notFoundEmails, failedCount };
}

export interface InvitationValidationResult {
  valid: boolean;
  reason?: "not_found" | "expired" | "cancelled" | "already_accepted" | "invalid_token";
  invitation?: StudentInvitation;
}

/**
 * Validate a specific invitation by ID and token.
 */
export async function validateInvitation(
  inviteId: string,
  token?: string | null
): Promise<InvitationValidationResult> {
  try {
    const snap = await get(ref(db, `studentInvitations/${inviteId}`));
    if (!snap.exists()) {
      return { valid: false, reason: "not_found" };
    }
    const inv = snap.val() as StudentInvitation;
    if (inv.token && token !== inv.token) {
      return { valid: false, reason: "invalid_token" };
    }
    if (inv.status === "cancelled") {
      return { valid: false, reason: "cancelled", invitation: inv };
    }
    if (inv.status === "accepted") {
      return { valid: false, reason: "already_accepted", invitation: inv };
    }
    if (inv.status === "expired" || (inv.expiresAt && inv.expiresAt < Date.now())) {
      return { valid: false, reason: "expired", invitation: inv };
    }
    return { valid: true, invitation: inv };
  } catch (err) {
    console.error("Failed to validate invitation:", err);
    return { valid: false, reason: "not_found" };
  }
}

/**
 * Redeem a specific invitation for an authenticated user whose email matches.
 */
export async function redeemInvitationById(
  inviteId: string,
  token: string | null | undefined,
  user: { uid: string; email: string; displayName?: string }
): Promise<{ success: boolean; universityId?: string; universityName?: string; error?: string }> {
  const validation = await validateInvitation(inviteId, token);
  if (!validation.valid || !validation.invitation) {
    if (validation.reason === "already_accepted" && validation.invitation?.acceptedByUid === user.uid) {
      return {
        success: true,
        universityId: validation.invitation.universityId,
        universityName: validation.invitation.universityName,
      };
    }
    return { success: false, error: validation.reason || "invalid_invitation" };
  }

  const inv = validation.invitation;
  const cleanUserEmail = user.email.trim().toLowerCase();
  const cleanInvEmail = inv.email.trim().toLowerCase();

  if (cleanUserEmail !== cleanInvEmail) {
    return { success: false, error: "email_mismatch" };
  }

  await activateMembershipFromInvitation(inviteId, inv, user.uid, user.displayName);
  return {
    success: true,
    universityId: inv.universityId,
    universityName: inv.universityName,
  };
}

async function activateMembershipFromInvitation(
  invId: string,
  inv: StudentInvitation,
  uid: string,
  displayName?: string
): Promise<void> {
  const now = Date.now();
  const cleanEmail = inv.email.trim().toLowerCase();
  const universityId = inv.universityId;

  // 1. Create membership on user profile
  const membership: InstituteMembership = cleanForFirebase({
    universityId,
    universityName: inv.universityName,
    status: "active",
    studentId: inv.studentId,
    department: inv.department || "General",
    addedAt: inv.invitedAt || now,
    addedBy: inv.invitedBy || "invitation",
    updatedAt: now,
    updatedBy: uid,
  });

  await update(ref(db, `users/${uid}/instituteMemberships/${universityId}`), membership);

  // 2. Activate user status and set active university context if missing
  const userSnap = await get(ref(db, `users/${uid}`));
  const userUpdates: Record<string, any> = {
    status: "active",
    updatedAt: now,
  };
  if (userSnap.exists()) {
    const user = userSnap.val() as UserProfile;
    if (!user.universityId) {
      userUpdates["universityId"] = universityId;
      userUpdates["universityName"] = inv.universityName;
    }
  } else {
    userUpdates["universityId"] = universityId;
    userUpdates["universityName"] = inv.universityName;
  }
  await update(ref(db, `users/${uid}`), cleanForFirebase(userUpdates));

  // 3. Replace invitation record in universityMemberships with proper UID record
  await remove(ref(db, `universityMemberships/${universityId}/${invId}`)).catch(() => {});

  const memberRecord: UniversityStudentMember = cleanForFirebase({
    id: uid,
    uid,
    email: cleanEmail,
    name: displayName || inv.name || cleanEmail.split("@")[0] || "Student",
    studentId: inv.studentId || "",
    department: inv.department || "General",
    universityId,
    universityName: inv.universityName,
    status: "active",
    isInvitation: false,
    addedAt: inv.invitedAt || now,
    addedBy: inv.invitedBy || "invitation",
    updatedAt: now,
    updatedBy: uid,
  });

  await set(ref(db, `universityMemberships/${universityId}/${uid}`), memberRecord);

  // 4. Mark invitation accepted
  await update(ref(db, `studentInvitations/${invId}`), {
    status: "accepted",
    acceptedAt: now,
    acceptedByUid: uid,
  });
}

/**
 * Resolve pending invitations when a student completes sign in.
 * Returns the list of newly activated university IDs.
 */
export async function resolvePendingInvitationsForEmail(
  email: string,
  uid: string,
  displayName?: string
): Promise<string[]> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return [];
  const activatedUnivIds: string[] = [];
  try {
    const invSnap = await get(ref(db, "studentInvitations"));
    if (!invSnap.exists()) return [];

    const val = invSnap.val();
    const now = Date.now();

    for (const invId of Object.keys(val)) {
      const inv = val[invId] as StudentInvitation;
      const isNotExpired = !inv.expiresAt || inv.expiresAt > now;
      if (inv.email?.toLowerCase().trim() === cleanEmail && inv.status === "pending" && isNotExpired) {
        await activateMembershipFromInvitation(invId, inv, uid, displayName);
        activatedUnivIds.push(inv.universityId);
      }
    }
  } catch (err) {
    console.error("Failed resolving invitations for", cleanEmail, err);
  }
  return activatedUnivIds;
}

/**
 * Safe Migration Strategy:
 * Converts existing legacy user records with single universityId into multi-institute memberships
 */
export async function migrateLegacyUserData(
  adminUid: string
): Promise<{ migratedCount: number; scannedCount: number }> {
  try {
    const usersSnap = await get(ref(db, "users"));
    if (!usersSnap.exists()) return { migratedCount: 0, scannedCount: 0 };

    const users = usersSnap.val();
    let migratedCount = 0;
    let scannedCount = 0;
    const now = Date.now();

    for (const uid of Object.keys(users)) {
      scannedCount += 1;
      const user = users[uid] as UserProfile;

      // Check if user has legacy universityId but no instituteMemberships
      if (user.universityId && (!user.instituteMemberships || Object.keys(user.instituteMemberships).length === 0)) {
        const uId = user.universityId;
        const uName = user.universityName || "Campus";

        const membership: InstituteMembership = {
          universityId: uId,
          universityName: uName,
          status: user.status === "suspended" ? "suspended" : "active",
          addedAt: user.createdAt || now,
          addedBy: "legacy_migration",
        };

        // Write to user profile
        await update(ref(db, `users/${uid}/instituteMemberships/${uId}`), membership);

        // Write index in universityMemberships
        const memberRecord: UniversityStudentMember = {
          id: uid,
          uid,
          email: user.email,
          name: user.displayName || user.email.split("@")[0] || "Student",
          universityId: uId,
          universityName: uName,
          status: user.status === "suspended" ? "suspended" : "active",
          isInvitation: false,
          addedAt: user.createdAt || now,
          addedBy: "legacy_migration",
        };

        await set(ref(db, `universityMemberships/${uId}/${uid}`), memberRecord);
        migratedCount += 1;
      }
    }

    return { migratedCount, scannedCount };
  } catch (err) {
    console.error("Legacy migration error:", err);
    return { migratedCount: 0, scannedCount: 0 };
  }
}

/**
 * Redeem an official 6-character Campus Code to instantly link student account to a campus
 */
export async function redeemStudentCampusCode(
  campusCode: string,
  user: UserProfile
): Promise<{ success: boolean; universityId: string; universityName: string }> {
  const normalized = campusCode.trim().toUpperCase();
  if (!normalized) throw new Error("Please enter a valid campus code.");

  const campus = await resolveCampusCode(normalized);
  if (!campus) {
    throw new Error("Invalid or unrecognised campus code. Please check with your campus administrator.");
  }

  const now = Date.now();
  const membership: InstituteMembership = {
    universityId: campus.universityId,
    universityName: campus.universityName,
    status: "active",
    addedAt: now,
    addedBy: "campus_code_redemption",
  };

  // 1. Update user profile
  await update(ref(db, `users/${user.uid}`), cleanForFirebase({
    status: "active",
    universityId: campus.universityId,
    universityName: campus.universityName,
    updatedAt: now,
  }));
  await update(ref(db, `users/${user.uid}/instituteMemberships/${campus.universityId}`), cleanForFirebase(membership));

  // 2. Add to universityMemberships index
  const memberRecord: UniversityStudentMember = {
    id: user.uid,
    uid: user.uid,
    email: user.email,
    name: user.displayName || user.email.split("@")[0] || "Student",
    universityId: campus.universityId,
    universityName: campus.universityName,
    status: "active",
    isInvitation: false,
    addedAt: now,
    addedBy: "campus_code_redemption",
  };
  await set(ref(db, `universityMemberships/${campus.universityId}/${user.uid}`), cleanForFirebase(memberRecord));

  return {
    success: true,
    universityId: campus.universityId,
    universityName: campus.universityName,
  };
}
