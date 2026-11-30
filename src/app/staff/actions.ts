"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/current-user";
import { logFailure } from "@/lib/diagnostics";
import { hasPermission, type AppRole } from "@/lib/auth/permissions";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { consumeRateLimit, databaseRateLimitMessage, rateLimitMessage } from "@/lib/security/rate-limit";
import {
  staffAccountSchema,
  staffAccountRemovalSchema,
  staffAccountUpdateSchema,
  type StaffAccountInput,
  type StaffAccountRemovalInput,
  type StaffAccountUpdateInput,
} from "@/lib/validation/auth";

const ACCESS_DENIED = "Your account is not allowed to manage staff accounts.";

const GUARD_MESSAGES = [
  "You cannot change your own role or status.",
  "The last active administrator cannot be demoted or deactivated.",
  "That staff account was not found.",
  "That account is no longer new.",
  "Remit this cashier's open-day sales before changing their role or status.",
  "You cannot remove your own account.",
  "That staff account is already archived.",
  "Deactivate the staff account before removing it.",
  "Enter the employee email address exactly to confirm removal.",
  "Archived staff accounts cannot be reactivated or changed.",
];

function errorMessage(error: { message: string }, fallback: string) {
  const limited = databaseRateLimitMessage(error);
  if (limited) return limited;
  if (error.message.includes("update_staff_account") || error.message.includes("schema cache")) {
    return "Apply the latest database migration, then try again.";
  }
  if (GUARD_MESSAGES.some((message) => error.message.includes(message))) return error.message;
  if (error.message.includes("Administrator access") || error.message.includes("not allowed")) return error.message;
  return fallback;
}

export type CreatedStaffAccount = {
  profileId: string;
  fullName: string;
  email: string;
  role: AppRole;
};

export async function createStaffAccount(
  input: StaffAccountInput,
): Promise<{ ok: true; account: CreatedStaffAccount } | { ok: false; message: string }> {
  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "users:manage")) return { ok: false, message: ACCESS_DENIED };

  const parsed = staffAccountSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Review the account details." };

  if (!isSupabaseAdminConfigured()) {
    return {
      ok: false,
      message: "Adding accounts is not configured yet. Add SUPABASE_SERVICE_ROLE_KEY to the server environment, then try again.",
    };
  }

  const limit = await consumeRateLimit("staff_write");
  if (!limit.allowed) return { ok: false, message: rateLimitMessage(limit) };

  const supabase = await createClient();
  const { data: existing } = await supabase.from("profiles").select("id").eq("email", parsed.data.email).maybeSingle();
  if (existing) return { ok: false, message: "An account already uses that email address." };

  const admin = createAdminClient();
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: { full_name: parsed.data.fullName },
  });

  if (createError || !created?.user) {
    await logFailure({ source: "server_action", operation: "createStaffAccount", error: createError ?? new Error("Auth did not return a created user"), actorId: user.id });
    if (createError?.message.includes("already") || createError?.message.includes("registered")) {
      return { ok: false, message: "An account already uses that email address." };
    }
    if (createError?.message.includes("rate") || createError?.status === 429) {
      return { ok: false, message: "Too many accounts were requested. Wait a moment and try again." };
    }
    if (createError?.message.includes("password")) {
      return { ok: false, message: "That password was rejected. Use at least 8 characters." };
    }
    return { ok: false, message: "The account could not be created. Try again." };
  }

  const profileId = created.user.id;
  const { error: roleError } = await supabase.rpc("update_staff_account", {
    p_profile_id: profileId,
    p_role: parsed.data.role,
    p_status: "active",
    p_created: true,
  });

  if (roleError) {
    await logFailure({ source: "server_action", operation: "createStaffAccount.applyRole", error: roleError, actorId: user.id });
    await admin.auth.admin.deleteUser(profileId);
    return { ok: false, message: errorMessage(roleError, "The account was created but its role could not be applied, so it was removed. Try again.") };
  }

  revalidatePath("/");

  return {
    ok: true,
    account: { profileId, fullName: parsed.data.fullName, email: parsed.data.email, role: parsed.data.role },
  };
}

export async function updateStaffAccount(
  input: StaffAccountUpdateInput,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "users:manage")) return { ok: false, message: ACCESS_DENIED };

  const parsed = staffAccountUpdateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Review the account changes and try again." };

  const supabase = await createClient();
  const { data: target, error: targetError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", parsed.data.profileId)
    .maybeSingle();
  if (targetError || !target) {
    if (targetError) await logFailure({ source: "server_action", operation: "updateStaffAccount.loadRole", error: targetError, actorId: user.id });
    return { ok: false, message: "That staff account was not found." };
  }
  const { error } = await supabase.rpc("update_staff_account", {
    p_profile_id: parsed.data.profileId,
    p_role: target.role,
    p_status: parsed.data.status,
  });

  if (error) { await logFailure({ source: "server_action", operation: "updateStaffAccount", error, actorId: user.id }); return { ok: false, message: errorMessage(error, "The staff account could not be updated. Try again.") }; }

  revalidatePath("/");
  return { ok: true };
}

type StaffRemovalDecision = { action: "archive" | "delete"; full_name: string; email: string };

export async function removeInactiveStaffAccount(input: StaffAccountRemovalInput) {
  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, "users:manage")) return { ok: false as const, message: ACCESS_DENIED };
  const parsed = staffAccountRemovalSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, message: parsed.error.issues[0]?.message ?? "Review the account removal." };
  if (!isSupabaseAdminConfigured()) return { ok: false as const, message: "Account removal is not configured. Add SUPABASE_SERVICE_ROLE_KEY, then try again." };

  const limit = await consumeRateLimit("staff_write");
  if (!limit.allowed) return { ok: false as const, message: rateLimitMessage(limit) };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("prepare_staff_account_removal", {
    p_profile_id: parsed.data.profileId,
    p_confirmation_email: parsed.data.confirmationEmail,
  });
  if (error) {
    await logFailure({ source: "server_action", operation: "prepareStaffAccountRemoval", error, actorId: user.id });
    return { ok: false as const, message: errorMessage(error, "The staff account could not be removed.") };
  }
  const decision = (Array.isArray(data) ? data[0] : data) as StaffRemovalDecision | null;
  if (!decision) return { ok: false as const, message: "The database did not return an account-removal decision." };
  if (decision.action === "archive") {
    revalidatePath("/");
    return { ok: true as const, action: "archived" as const, fullName: decision.full_name };
  }

  const admin = createAdminClient();
  const { error: deleteError } = await admin.auth.admin.deleteUser(parsed.data.profileId);
  if (deleteError) {
    await logFailure({ source: "server_action", operation: "deleteStaffAccount", error: deleteError, actorId: user.id });
    return { ok: false as const, message: "The unused account could not be permanently deleted. It remains inactive." };
  }
  const { error: auditError } = await admin.from("audit_logs").insert({
    actor_id: user.id,
    action: "staff.deleted",
    entity_type: "profile",
    entity_id: parsed.data.profileId,
    details: { email: decision.email, full_name: decision.full_name },
  });
  if (auditError) await logFailure({ source: "server_action", operation: "auditDeletedStaffAccount", error: auditError, actorId: user.id });
  revalidatePath("/");
  return { ok: true as const, action: "deleted" as const, fullName: decision.full_name };
}
