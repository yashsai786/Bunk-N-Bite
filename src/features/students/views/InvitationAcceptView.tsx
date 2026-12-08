/**
 * Student invitation acceptance view.
 * Validates the invitation token, verifies email match, and activates membership.
 */
import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Loader2,
  LogIn,
  LogOut,
  MailCheck,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useBunk } from "@/features/bunk/state";
import {
  redeemInvitationById,
  resolvePendingInvitationsForEmail,
  validateInvitation,
  type InvitationValidationResult,
} from "@/features/students/services/studentService";

export function InvitationAcceptView() {
  const {
    pendingInvitation,
    clearPendingInvitation,
    currentUser,
    universities,
    setIsAuthModalOpen,
    logout,
    refreshUserProfile,
    setSelectedUniversityId,
    setActiveTab,
  } = useBunk();

  const [validation, setValidation] = useState<InvitationValidationResult | null>(null);
  const [isValidating, setIsValidating] = useState(true);
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [redeemError, setRedeemError] = useState<string | null>(null);

  const univFromList = universities.find((u) => u.id === pendingInvitation?.univId);

  // 1. Validate invitation if inviteId + token are present
  useEffect(() => {
    let cancelled = false;
    async function check() {
      if (!pendingInvitation) {
        setIsValidating(false);
        return;
      }
      if (pendingInvitation.inviteId) {
        setIsValidating(true);
        const res = await validateInvitation(pendingInvitation.inviteId, pendingInvitation.token);
        if (!cancelled) {
          setValidation(res);
          setIsValidating(false);
        }
      } else {
        // Legacy ?emailLink=true&univId=... link: requires verified email match via resolvePendingInvitationsForEmail
        setIsValidating(false);
      }
    }
    check();
    return () => {
      cancelled = true;
    };
  }, [pendingInvitation]);

  // 2. Automatically redeem when user is authenticated
  useEffect(() => {
    let cancelled = false;
    async function attemptRedeem() {
      if (!pendingInvitation || !currentUser || isValidating || isRedeeming) return;

      // Token-based invitation
      if (pendingInvitation.inviteId) {
        if (!validation) return;
        if (!validation.valid && validation.reason !== "already_accepted") {
          return;
        }
        setIsRedeeming(true);
        setRedeemError(null);
        const res = await redeemInvitationById(
          pendingInvitation.inviteId,
          pendingInvitation.token,
          {
            uid: currentUser.uid,
            email: currentUser.email,
            displayName: currentUser.displayName,
          }
        );
        if (cancelled) return;
        setIsRedeeming(false);

        if (res.success && res.universityId) {
          await refreshUserProfile();
          setSelectedUniversityId(res.universityId);
          setActiveTab("Home");
          clearPendingInvitation();
          toast.success(`Welcome to ${res.universityName || "your campus"}! Campus access activated.`);
        } else if (res.error === "email_mismatch") {
          setRedeemError("email_mismatch");
        } else {
          setRedeemError(res.error || "Could not redeem invitation.");
        }
        return;
      }

      // Legacy ?emailLink=true&univId=... link
      if (pendingInvitation.legacyEmailLink && currentUser.email) {
        setIsRedeeming(true);
        setRedeemError(null);
        const activated = await resolvePendingInvitationsForEmail(
          currentUser.email,
          currentUser.uid,
          currentUser.displayName
        );
        if (cancelled) return;
        setIsRedeeming(false);

        if (activated.length > 0) {
          await refreshUserProfile();
          setSelectedUniversityId(activated[0] || pendingInvitation.univId || "");
          setActiveTab("Home");
          clearPendingInvitation();
          toast.success("Campus invitation accepted! Your dining profile is now active.");
        } else if (
          pendingInvitation.univId &&
          currentUser.instituteMemberships?.[pendingInvitation.univId]?.status === "active"
        ) {
          setSelectedUniversityId(pendingInvitation.univId);
          setActiveTab("Home");
          clearPendingInvitation();
        } else {
          setRedeemError("no_matching_invitation");
        }
      }
    }
    attemptRedeem();
    return () => {
      cancelled = true;
    };
  }, [pendingInvitation, currentUser, validation, isValidating]);

  const campusName =
    validation?.invitation?.universityName || univFromList?.name || "Your University Campus";

  const handleSwitchAccount = async () => {
    setRedeemError(null);
    await logout();
    setIsAuthModalOpen(true);
  };

  if (isValidating || isRedeeming) {
    return (
      <div className="mx-auto max-w-lg py-12 px-4">
        <div className="rounded-3xl border border-border bg-card p-8 text-center shadow-card space-y-4">
          <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
            <Loader2 className="size-6 animate-spin" />
          </div>
          <h2 className="text-lg font-black text-foreground">
            {isRedeeming ? "Activating Your Campus Access..." : "Verifying Campus Invitation..."}
          </h2>
          <p className="text-xs text-muted-foreground">
            Please wait while we securely verify your invitation and link your student profile to {campusName}.
          </p>
        </div>
      </div>
    );
  }

  // Invalid / Expired / Cancelled token state
  if (
    pendingInvitation?.inviteId &&
    validation &&
    !validation.valid &&
    validation.reason !== "already_accepted"
  ) {
    const reasonText =
      validation.reason === "expired"
        ? "This campus invitation link has expired."
        : validation.reason === "cancelled"
        ? "This campus invitation was revoked by your university administrator."
        : "This invitation link is invalid or could not be verified.";

    return (
      <div className="mx-auto max-w-lg py-12 px-4">
        <div className="rounded-3xl border border-rose-300/60 bg-card p-8 text-center shadow-card space-y-4">
          <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-rose-500/15 text-rose-600">
            <XCircle className="size-6" />
          </div>
          <h2 className="text-xl font-black text-foreground">Invitation Unavailable</h2>
          <p className="text-xs text-muted-foreground">{reasonText}</p>
          <p className="text-[11px] text-muted-foreground">
            If you believe this is a mistake, please ask your University Administrator to resend your invitation, or sign in with your invited email.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={clearPendingInvitation}
              className="rounded-full text-xs font-semibold"
            >
              Back to Home
            </Button>
            {!currentUser && (
              <Button
                type="button"
                onClick={() => setIsAuthModalOpen(true)}
                className="rounded-full text-xs font-bold"
              >
                Sign In Anyway
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Email mismatch or no matching invitation for signed-in user
  if (currentUser && (redeemError === "email_mismatch" || redeemError === "no_matching_invitation")) {
    return (
      <div className="mx-auto max-w-lg py-12 px-4">
        <div className="rounded-3xl border border-amber-300/60 bg-card p-8 shadow-card space-y-5">
          <div className="flex items-center gap-3">
            <div className="grid size-12 place-items-center rounded-2xl bg-amber-500/15 text-amber-600 shrink-0">
              <AlertTriangle className="size-6" />
            </div>
            <div>
              <h2 className="text-lg font-black text-foreground">Wrong Account Signed In</h2>
              <p className="text-xs text-muted-foreground">
                You are currently signed in as <strong className="text-foreground">{currentUser.email}</strong>.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-border/70 bg-muted/40 p-4 text-xs text-muted-foreground space-y-1">
            {validation?.invitation?.email ? (
              <p>
                This invitation for <strong>{campusName}</strong> was issued to{" "}
                <strong className="text-foreground">{validation.invitation.email}</strong>.
              </p>
            ) : (
              <p>
                No pending invitation for <strong>{campusName}</strong> was found for{" "}
                <strong className="text-foreground">{currentUser.email}</strong>.
              </p>
            )}
            <p>Please switch to the invited university email address to accept this invitation.</p>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={clearPendingInvitation}
              className="rounded-full text-xs font-semibold"
            >
              Dismiss
            </Button>
            <Button
              type="button"
              onClick={handleSwitchAccount}
              className="rounded-full text-xs font-bold gap-1.5"
            >
              <LogOut className="size-3.5" />
              Switch Account
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Unauthenticated: Prompt user to sign in / register to accept invitation
  return (
    <div className="mx-auto max-w-xl py-10 px-4">
      <div className="rounded-3xl border border-primary/25 bg-card p-7 sm:p-9 shadow-card space-y-6">
        <div className="flex items-center gap-3.5 border-b border-border/70 pb-5">
          <div className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary shrink-0">
            <Building2 className="size-6" />
          </div>
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold text-primary uppercase tracking-wider">
              <MailCheck className="size-3" />
              Official Campus Invitation
            </span>
            <h1 className="mt-1 text-xl font-black tracking-tight text-foreground sm:text-2xl">
              Join {campusName}
            </h1>
          </div>
        </div>

        <div className="space-y-3 text-xs text-muted-foreground">
          <p>
            You have been invited to join <strong className="text-foreground">{campusName}</strong> on BUNK N BITE.
          </p>
          {validation?.invitation?.email && (
            <div className="rounded-2xl border border-border/70 bg-muted/30 p-3.5 flex items-center justify-between">
              <span>Invited Email</span>
              <span className="font-mono font-bold text-foreground">{validation.invitation.email}</span>
            </div>
          )}
          <div className="rounded-2xl border border-border/60 bg-card p-4 space-y-1.5">
            <p className="font-bold text-foreground flex items-center gap-1.5">
              <ShieldCheck className="size-4 text-primary" />
              One-Step Campus Activation
            </p>
            <p className="text-[11px]">
              Sign in or create your account using your invited email address (via Google or Email/Password). Your campus access will be activated automatically—no campus code required.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clearPendingInvitation}
            className="text-xs text-muted-foreground"
          >
            Browse as Visitor instead
          </Button>
          <Button
            type="button"
            onClick={() => setIsAuthModalOpen(true)}
            className="w-full sm:w-auto rounded-full px-6 text-xs font-bold gap-1.5"
          >
            <LogIn className="size-3.5" />
            Sign In / Register to Accept
            <ArrowRight className="size-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
