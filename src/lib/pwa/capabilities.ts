import { permitsDistribution } from "../distributionPolicy";
import { RUNTIME_TARGET, type FrontendRuntimeTarget } from "../runtimeTarget";
import {
  FEATURE_ALTERNATIVES,
  resolveCommandDescriptor,
  type CommandDescriptor,
  type FeatureAlternative,
} from "./commandMap";
import {
  createPwaCommandError,
  isPwaCommandError,
  recordRedactedCommandDiagnostic,
  type PwaCommandErrorCode,
} from "./errors";

export type AdmissionStatus = "enabled" | "needs_user_action" | "unavailable";

export interface AdmissionDecision {
  status: AdmissionStatus;
  command: string;
  feature: string;
  descriptor: CommandDescriptor | null;
  code?: PwaCommandErrorCode;
  messageKey: string;
  alternative?: FeatureAlternative;
  retryable: boolean;
}

export interface CommandRuntimeContext {
  runtimeTarget?: FrontendRuntimeTarget;
  isOnline?: boolean;
  isAuthenticated?: boolean;
  hasConsent?: boolean;
  hasPersistence?: boolean;
}

function readOnlineStatus(ctx?: CommandRuntimeContext): boolean {
  if (typeof ctx?.isOnline === "boolean") return ctx.isOnline;
  if (typeof navigator !== "undefined" && typeof navigator.onLine === "boolean") {
    return navigator.onLine;
  }
  return true;
}

/**
 * Evaluate C1 command admission for the browser/PWA boundary.
 * Always treats runtimeTarget and distributionPolicy as hard upper bounds.
 */
export function evaluateCommandAdmission(
  command: string,
  hasBrowserHandler: boolean,
  ctx?: CommandRuntimeContext
): AdmissionDecision {
  const descriptor = resolveCommandDescriptor(command, hasBrowserHandler);
  if (!descriptor) {
    return {
      status: "unavailable",
      command,
      feature: "unknown",
      descriptor: null,
      code: "unsupported",
      messageKey: "pwa.command.unsupported",
      retryable: false,
    };
  }

  const alternative = descriptor.alternativeId
    ? FEATURE_ALTERNATIVES[descriptor.alternativeId]
    : undefined;

  if (descriptor.distributionGrant && !permitsDistribution(descriptor.distributionGrant)) {
    return {
      status: alternative ? "needs_user_action" : "unavailable",
      command,
      feature: descriptor.feature,
      descriptor,
      code: "policy",
      messageKey: descriptor.messageKey,
      alternative,
      retryable: false,
    };
  }

  const target = ctx?.runtimeTarget ?? RUNTIME_TARGET;
  const isBrowserTarget = target === "pwa" || target === "web";
  if (isBrowserTarget && !descriptor.platforms.includes(target)) {
    return {
      status: descriptor.support === "alternative" && alternative ? "needs_user_action" : "unavailable",
      command,
      feature: descriptor.feature,
      descriptor,
      code: "unsupported",
      messageKey: descriptor.messageKey,
      alternative,
      retryable: false,
    };
  }

  if (descriptor.support === "unavailable") {
    return {
      status: "unavailable",
      command,
      feature: descriptor.feature,
      descriptor,
      code: "unsupported",
      messageKey: descriptor.messageKey,
      alternative,
      retryable: false,
    };
  }

  if (descriptor.support === "alternative") {
    return {
      status: "needs_user_action",
      command,
      feature: descriptor.feature,
      descriptor,
      code: "unsupported",
      messageKey: descriptor.messageKey,
      alternative,
      retryable: false,
    };
  }

  if (!hasBrowserHandler) {
    return {
      status: "unavailable",
      command,
      feature: descriptor.feature,
      descriptor,
      code: "unsupported",
      messageKey: "pwa.command.unsupported",
      alternative,
      retryable: false,
    };
  }

  if (descriptor.requiresOnline && !readOnlineStatus(ctx)) {
    return {
      status: "needs_user_action",
      command,
      feature: descriptor.feature,
      descriptor,
      code: "offline",
      messageKey: "pwa.command.offline",
      alternative,
      retryable: true,
    };
  }

  if (descriptor.requiresAuth && ctx?.isAuthenticated === false) {
    return {
      status: "needs_user_action",
      command,
      feature: descriptor.feature,
      descriptor,
      code: "auth",
      messageKey: "pwa.command.auth_required",
      alternative,
      retryable: true,
    };
  }

  if (descriptor.requiresConsent && ctx?.hasConsent === false) {
    return {
      status: "needs_user_action",
      command,
      feature: descriptor.feature,
      descriptor,
      code: "denied",
      messageKey: "pwa.command.consent_required",
      alternative,
      retryable: false,
    };
  }


  if (descriptor.requiresPersistence && ctx?.hasPersistence === false) {
    return {
      status: "unavailable",
      command,
      feature: descriptor.feature,
      descriptor,
      code: "quota",
      messageKey: "pwa.command.persistence_unavailable",
      alternative,
      retryable: false,
    };
  }

  return {
    status: "enabled",
    command,
    feature: descriptor.feature,
    descriptor,
    messageKey: descriptor.messageKey,
    alternative,
    retryable: false,
  };
}

/**
 * Admit and execute a command at the browser/PWA boundary, throwing a structured
 * PwaCommandError on denial/failure and recording strictly redacted diagnostics.
 */
export async function admitAndExecuteCommand<T>(
  command: string,
  hasBrowserHandler: boolean,
  executor: () => Promise<T>,
  ctx?: CommandRuntimeContext
): Promise<T> {
  const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
  const elapsed = () =>
    Math.max(0, (typeof performance !== "undefined" ? performance.now() : Date.now()) - startedAt);

  const decision = evaluateCommandAdmission(command, hasBrowserHandler, ctx);
  if (decision.status !== "enabled") {
    const code = decision.code ?? "unsupported";
    recordRedactedCommandDiagnostic(command, elapsed(), `denied:${code}`);
    throw createPwaCommandError({
      code,
      command,
      feature: decision.feature,
      retryable: decision.retryable,
      messageKey: decision.messageKey,
      alternative: decision.alternative?.id,
    });
  }

  try {
    const result = await executor();
    recordRedactedCommandDiagnostic(command, elapsed(), "ok");
    return result;
  } catch (error) {
    if (isPwaCommandError(error)) {
      recordRedactedCommandDiagnostic(command, elapsed(), `error:${error.code}`);
      throw error;
    }
    const reason = classifyRuntimeFailure(error);
    recordRedactedCommandDiagnostic(command, elapsed(), `error:${reason}`);
    throw error;
  }
}

function classifyRuntimeFailure(error: unknown): PwaCommandErrorCode {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "offline";
  }
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  if (msg.includes("offline") || msg.includes("network") || msg.includes("failed to fetch")) {
    return "offline";
  }
  if (msg.includes("quota")) return "quota";
  if (msg.includes("permission") || msg.includes("consent")) return "denied";
  if (msg.includes("auth") || msg.includes("unauthorized") || msg.includes("401")) return "auth";
  if (msg.includes("conflict") || msg.includes("409")) return "conflict";
  return "failed";
}
