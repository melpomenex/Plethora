/**
 * MCP (Model Context Protocol) API
 * Manages MCP servers and tool execution
 */

import { invokeCommand, isTauri } from "../lib/tauri";

export interface MCPServerInfo {
  name: string;
  version: string;
  protocolVersion: string;
}

export interface MCPServerConfig {
  id: string;
  name: string;
  command: string;
  args: string[];
  env: Record<string, string>;
  transport: "stdio" | "sse";
  transportUrl?: string;
  enabled: boolean;
}

export interface MCPTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface MCPToolCallResult {
  content: Array<{
    type: string;
    text: string;
  }>;
  isError?: boolean;
}

/**
 * List all connected MCP servers
 */
export async function listMCPServers(): Promise<MCPServerInfo[]> {
  return await invokeCommand<MCPServerInfo[]>("mcp_list_servers");
}

/**
 * Add and connect to an MCP server
 */
export async function addMCPServer(config: MCPServerConfig): Promise<string> {
  return await invokeCommand<string>("mcp_add_server", {
    id: config.id,
    name: config.name,
    command: config.command,
    args: config.args,
    env: config.env,
    transport: config.transport,
    transportUrl: config.transportUrl,
  });
}

/**
 * Remove an MCP server
 */
export async function removeMCPServer(id: string): Promise<void> {
  return await invokeCommand("mcp_remove_server", { id });
}

/**
 * Update an MCP server configuration
 */
export async function updateMCPServer(
  id: string,
  updates: Partial<Omit<MCPServerConfig, "id">>
): Promise<void> {
  return await invokeCommand("mcp_update_server", { id, updates });
}

/**
 * List available tools from all connected MCP servers
 */
export async function listMCPTools(): Promise<MCPTool[]> {
  return await invokeCommand<MCPTool[]>("mcp_list_tools");
}

/**
 * Get tools from a specific MCP server
 */
export async function getServerTools(id: string): Promise<MCPTool[]> {
  return await invokeCommand<MCPTool[]>("mcp_get_server_tools", { id });
}

/**
 * Get info about a specific MCP server
 */
export async function getServerInfo(id: string): Promise<MCPServerInfo | null> {
  return await invokeCommand<MCPServerInfo | null>("mcp_get_server_info", { id });
}

/**
 * Call a tool on a specific MCP server
 */
export async function callMCPTool(
  serverId: string,
  toolName: string,
  args: Record<string, unknown>
): Promise<MCPToolCallResult> {
  return await invokeCommand<MCPToolCallResult>("mcp_call_tool", {
    serverId,
    toolName,
    arguments: args,
  });
}

/**
 * Get the app's built-in MCP tools
 */
export async function getAppMCPTools(): Promise<MCPTool[]> {
  if (!isTauri()) return []; // App tools execute only in the native runtime.
  return await invokeCommand<MCPTool[]>("mcp_get_app_tools");
}

/**
 * Call an app MCP tool
 */
export async function callAppMCPTool(
  toolName: string,
  args: Record<string, unknown>
): Promise<MCPToolCallResult> {
  return await invokeCommand<MCPToolCallResult>("mcp_call_app_tool", {
    toolName,
    arguments: args,
  });
}

/**
 * @deprecated Pre-rebrand alias of {@link getAppMCPTools}; kept for one
 * release so external integrations keep compiling.
 */
export async function getIncrementumMCPTools(): Promise<MCPTool[]> {
  return getAppMCPTools();
}

/**
 * @deprecated Pre-rebrand alias of {@link callAppMCPTool}; kept for one
 * release so external integrations keep compiling.
 */
export async function callIncrementumMCPTool(
  toolName: string,
  args: Record<string, unknown>
): Promise<MCPToolCallResult> {
  return callAppMCPTool(toolName, args);
}
