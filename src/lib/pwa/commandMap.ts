/**
 * Typed CommandMap and feature alternative declarations (C1 contract).
 *
 * Every command dispatched through the PWA boundary is classified with its
 * owning feature, platform support, distribution grant, and real alternative
 * when unavailable on the web/PWA target.
 */

export type CommandSupport = "implemented" | "alternative" | "unavailable";

export type CommandPlatform = "web" | "pwa" | "desktop" | "android" | "ios";

export interface FeatureAlternative {
  id: string;
  feature: string;
  actionKind: "user_file_picker" | "manual_export" | "native_app" | "browser_import" | "settings";
  messageKey: string;
  route?: string;
}

export interface CommandDescriptor {
  command: string;
  feature: string;
  source: "browser" | "native" | "both";
  platforms: readonly CommandPlatform[];
  distributionGrant?: string;
  support: CommandSupport;
  alternativeId?: string;
  messageKey: string;
  requiresOnline?: boolean;
  requiresAuth?: boolean;
  requiresConsent?: string;
  requiresPersistence?: boolean;
  isWrite?: boolean;
}

export const FEATURE_ALTERNATIVES: Readonly<Record<string, FeatureAlternative>> = Object.freeze({
  "alt.native_health_unavailable": {
    id: "alt.native_health_unavailable",
    feature: "F68",
    actionKind: "native_app",
    messageKey: "pwa.alternative.native_health_unavailable",
  },
  "alt.native_integration_manual_export": {
    id: "alt.native_integration_manual_export",
    feature: "F69",
    actionKind: "manual_export",
    messageKey: "pwa.alternative.native_integration_manual_export",
  },
  "alt.user_initiated_file_picker": {
    id: "alt.user_initiated_file_picker",
    feature: "F70",
    actionKind: "user_file_picker",
    messageKey: "pwa.alternative.user_initiated_file_picker",
  },
  "alt.recording_studio_file_import": {
    id: "alt.recording_studio_file_import",
    feature: "F36",
    actionKind: "browser_import",
    messageKey: "pwa.alternative.recording_studio_file_import",
  },
  "alt.manual_backup": {
    id: "alt.manual_backup",
    feature: "F58",
    actionKind: "settings",
    messageKey: "pwa.alternative.manual_backup",
    route: "/settings?tab=import-export",
  },
});

const ALL_PLATFORMS: readonly CommandPlatform[] = ["web", "pwa", "desktop", "android", "ios"];
const NATIVE_ONLY_PLATFORMS: readonly CommandPlatform[] = ["desktop", "android", "ios"];
const DESKTOP_ONLY_PLATFORMS: readonly CommandPlatform[] = ["desktop"];

/**
 * Explicit command descriptors for policy-gated, native-only, alternative-backed,
 * and critical write/sync commands.
 */
export const EXPLICIT_COMMAND_MAP: Readonly<Record<string, CommandDescriptor>> = Object.freeze({
  // F68: Health, sleep, wearables and platform stores (native-only)
  health_connect_native: {
    command: "health_connect_native",
    feature: "F68",
    source: "native",
    platforms: NATIVE_ONLY_PLATFORMS,
    support: "unavailable",
    alternativeId: "alt.native_health_unavailable",
    messageKey: "pwa.command.unavailable.health_native",
    isWrite: true,
  },
  health_connect_cloud: {
    command: "health_connect_cloud",
    feature: "F68",
    source: "native",
    platforms: NATIVE_ONLY_PLATFORMS,
    support: "unavailable",
    alternativeId: "alt.native_health_unavailable",
    messageKey: "pwa.command.unavailable.health_cloud",
    isWrite: true,
  },
  health_add_watched_folder: {
    command: "health_add_watched_folder",
    feature: "F70",
    source: "native",
    platforms: DESKTOP_ONLY_PLATFORMS,
    support: "alternative",
    alternativeId: "alt.user_initiated_file_picker",
    messageKey: "pwa.command.alternative.file_picker",
    isWrite: true,
  },
  health_pick_wearable_import_files: {
    command: "health_pick_wearable_import_files",
    feature: "F68",
    source: "native",
    platforms: NATIVE_ONLY_PLATFORMS,
    support: "unavailable",
    alternativeId: "alt.native_health_unavailable",
    messageKey: "pwa.command.unavailable.wearables",
  },
  health_preview_wearable_import: {
    command: "health_preview_wearable_import",
    feature: "F68",
    source: "native",
    platforms: NATIVE_ONLY_PLATFORMS,
    support: "unavailable",
    alternativeId: "alt.native_health_unavailable",
    messageKey: "pwa.command.unavailable.wearables",
  },
  health_commit_wearable_import: {
    command: "health_commit_wearable_import",
    feature: "F68",
    source: "native",
    platforms: NATIVE_ONLY_PLATFORMS,
    support: "unavailable",
    alternativeId: "alt.native_health_unavailable",
    messageKey: "pwa.command.unavailable.wearables",
    isWrite: true,
  },
  health_get_sleep_chart_data: {
    command: "health_get_sleep_chart_data",
    feature: "F68",
    source: "native",
    platforms: NATIVE_ONLY_PLATFORMS,
    support: "unavailable",
    alternativeId: "alt.native_health_unavailable",
    messageKey: "pwa.command.unavailable.health_sleep",
  },

  // F69: NotebookLM CLI, Logseq bridge, MCP host and updater (native-only / distribution-gated)
  notebooklm_connect: {
    command: "notebooklm_connect",
    feature: "F69",
    source: "native",
    platforms: DESKTOP_ONLY_PLATFORMS,
    distributionGrant: "desktopCli",
    support: "unavailable",
    alternativeId: "alt.native_integration_manual_export",
    messageKey: "pwa.command.policy.desktop_cli",
    isWrite: true,
  },
  notebooklm_cli_login: {
    command: "notebooklm_cli_login",
    feature: "F69",
    source: "native",
    platforms: DESKTOP_ONLY_PLATFORMS,
    distributionGrant: "desktopCli",
    support: "unavailable",
    alternativeId: "alt.native_integration_manual_export",
    messageKey: "pwa.command.policy.desktop_cli",
    isWrite: true,
  },
  notebooklm_cli_status: {
    command: "notebooklm_cli_status",
    feature: "F69",
    source: "native",
    platforms: DESKTOP_ONLY_PLATFORMS,
    distributionGrant: "desktopCli",
    support: "unavailable",
    alternativeId: "alt.native_integration_manual_export",
    messageKey: "pwa.command.policy.desktop_cli",
  },
  sync_from_logseq: {
    command: "sync_from_logseq",
    feature: "F69",
    source: "native",
    platforms: DESKTOP_ONLY_PLATFORMS,
    support: "unavailable",
    alternativeId: "alt.native_integration_manual_export",
    messageKey: "pwa.command.unavailable.logseq",
    isWrite: true,
  },
  sync_to_logseq: {
    command: "sync_to_logseq",
    feature: "F69",
    source: "native",
    platforms: DESKTOP_ONLY_PLATFORMS,
    support: "unavailable",
    alternativeId: "alt.native_integration_manual_export",
    messageKey: "pwa.command.unavailable.logseq",
    isWrite: true,
  },
  mcp_list_servers: {
    command: "mcp_list_servers",
    feature: "F69",
    source: "native",
    platforms: DESKTOP_ONLY_PLATFORMS,
    distributionGrant: "localMcp",
    support: "unavailable",
    alternativeId: "alt.native_integration_manual_export",
    messageKey: "pwa.command.policy.local_mcp",
  },
  mcp_add_server: {
    command: "mcp_add_server",
    feature: "F69",
    source: "native",
    platforms: DESKTOP_ONLY_PLATFORMS,
    distributionGrant: "localMcp",
    support: "unavailable",
    alternativeId: "alt.native_integration_manual_export",
    messageKey: "pwa.command.policy.local_mcp",
    isWrite: true,
  },
  updater_bundle_type: {
    command: "updater_bundle_type",
    feature: "F69",
    source: "native",
    platforms: NATIVE_ONLY_PLATFORMS,
    distributionGrant: "updater",
    support: "unavailable",
    messageKey: "pwa.command.policy.updater",
  },

  // F70: Global keys, arbitrary path access and persistent daemons
  watch_folder: {
    command: "watch_folder",
    feature: "F70",
    source: "native",
    platforms: DESKTOP_ONLY_PLATFORMS,
    support: "alternative",
    alternativeId: "alt.user_initiated_file_picker",
    messageKey: "pwa.command.alternative.file_picker",
  },
  register_global_shortcut: {
    command: "register_global_shortcut",
    feature: "F70",
    source: "native",
    platforms: DESKTOP_ONLY_PLATFORMS,
    support: "unavailable",
    messageKey: "pwa.command.unavailable.global_shortcuts",
  },

  // F58: Legacy sync stubs — must never pretend to succeed
  sync_now: {
    command: "sync_now",
    feature: "F58",
    source: "both",
    platforms: ALL_PLATFORMS,
    support: "unavailable",
    alternativeId: "alt.manual_backup",
    messageKey: "pwa.command.unavailable.legacy_sync_now",
    isWrite: true,
  },
  get_sync_log: {
    command: "get_sync_log",
    feature: "F58",
    source: "both",
    platforms: ALL_PLATFORMS,
    support: "unavailable",
    alternativeId: "alt.manual_backup",
    messageKey: "pwa.command.unavailable.legacy_sync_log",
  },
  resolve_sync_conflict: {
    command: "resolve_sync_conflict",
    feature: "F58",
    source: "both",
    platforms: ALL_PLATFORMS,
    support: "unavailable",
    alternativeId: "alt.manual_backup",
    messageKey: "pwa.command.unavailable.legacy_sync_conflict",
    isWrite: true,
  },

  // F36: Native recording studio (explicitly native-only on web/PWA)
  create_recording_session: {
    command: "create_recording_session",
    feature: "F36",
    source: "native",
    platforms: NATIVE_ONLY_PLATFORMS,
    support: "unavailable",
    alternativeId: "alt.recording_studio_file_import",
    messageKey: "pwa.command.unavailable.recording_studio",
    isWrite: true,
  },
  get_recording_session: {
    command: "get_recording_session",
    feature: "F36",
    source: "native",
    platforms: NATIVE_ONLY_PLATFORMS,
    support: "unavailable",
    alternativeId: "alt.recording_studio_file_import",
    messageKey: "pwa.command.unavailable.recording_studio",
  },
  list_recording_sessions: {
    command: "list_recording_sessions",
    feature: "F36",
    source: "native",
    platforms: NATIVE_ONLY_PLATFORMS,
    support: "unavailable",
    alternativeId: "alt.recording_studio_file_import",
    messageKey: "pwa.command.unavailable.recording_studio",
  },
  finalize_recording_session: {
    command: "finalize_recording_session",
    feature: "F36",
    source: "native",
    platforms: NATIVE_ONLY_PLATFORMS,
    support: "unavailable",
    alternativeId: "alt.recording_studio_file_import",
    messageKey: "pwa.command.unavailable.recording_studio",
    isWrite: true,
  },
});

const PREFIX_FAMILY_DESCRIPTORS: readonly {
  prefix: string;
  feature: string;
  support: CommandSupport;
  distributionGrant?: string;
  alternativeId?: string;
  messageKey: string;
  isWrite?: boolean;
}[] = [
  {
    prefix: "health_",
    feature: "F68",
    support: "unavailable",
    alternativeId: "alt.native_health_unavailable",
    messageKey: "pwa.command.unavailable.health_native",
  },
  {
    prefix: "notebooklm_",
    feature: "F69",
    support: "unavailable",
    distributionGrant: "desktopCli",
    alternativeId: "alt.native_integration_manual_export",
    messageKey: "pwa.command.policy.desktop_cli",
  },
  {
    prefix: "mcp_",
    feature: "F69",
    support: "unavailable",
    distributionGrant: "localMcp",
    alternativeId: "alt.native_integration_manual_export",
    messageKey: "pwa.command.policy.local_mcp",
  },
];

/**
 * Resolve the C1 CommandDescriptor for a command at the browser/PWA boundary.
 * Returns null if the command is completely unknown (which must fail with `unsupported`).
 */
export function resolveCommandDescriptor(
  command: string,
  hasBrowserHandler: boolean
): CommandDescriptor | null {
  if (Object.hasOwn(EXPLICIT_COMMAND_MAP, command)) {
    return EXPLICIT_COMMAND_MAP[command];
  }

  for (const family of PREFIX_FAMILY_DESCRIPTORS) {
    if (command.startsWith(family.prefix)) {
      return {
        command,
        feature: family.feature,
        source: "native",
        platforms: NATIVE_ONLY_PLATFORMS,
        distributionGrant: family.distributionGrant,
        support: family.support,
        alternativeId: family.alternativeId,
        messageKey: family.messageKey,
        isWrite: family.isWrite,
      };
    }
  }

  if (hasBrowserHandler) {
    return {
      command,
      feature: inferFeatureForBrowserHandler(command),
      source: "browser",
      platforms: ALL_PLATFORMS,
      support: "implemented",
      messageKey: "pwa.command.implemented",
      isWrite: isWriteCommandName(command),
    };
  }

  return null;
}

function isWriteCommandName(command: string): boolean {
  return (
    command.startsWith("create_") ||
    command.startsWith("save_") ||
    command.startsWith("update_") ||
    command.startsWith("delete_") ||
    command.startsWith("remove_") ||
    command.startsWith("set_") ||
    command.startsWith("submit_") ||
    command.startsWith("import_") ||
    command.startsWith("bulk_")
  );
}

function inferFeatureForBrowserHandler(command: string): string {
  if (command.includes("collection")) return "F13";
  if (command.includes("category") || command.includes("tag")) return "F14";
  if (command.includes("document")) return "F01";
  if (command.includes("extract")) return "F09";
  if (command.includes("learning_item") || command.includes("cloze")) return "F10";
  if (command.includes("review") || command.includes("fsrs")) return "F16";
  if (command.includes("reading_goal") || command.includes("streak")) return "F21";
  if (command.includes("rss") || command.includes("feed")) return "F24";
  if (command.includes("podcast")) return "F26";
  if (command.includes("youtube")) return "F27";
  if (command.includes("study_plan") || command.includes("lesson")) return "F46";
  if (command.includes("sync")) return "F58";
  return "core";
}
