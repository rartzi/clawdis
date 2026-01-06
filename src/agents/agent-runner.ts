import { execSync } from "node:child_process";
import type { ClawdisConfig } from "../config/config.js";
import type { ThinkLevel, VerboseLevel } from "../auto-reply/thinking.js";
import type { enqueueCommand } from "../process/command-queue.js";
import type { SkillSnapshot } from "./skills.js";
import { runEmbeddedPiAgent, type EmbeddedPiRunResult } from "./pi-embedded-runner.js";
import { runClaudeCodeAgent } from "./claude-code-runner.js";

/**
 * Parameters for running an agent (matches runEmbeddedPiAgent interface)
 */
export type AgentRunParams = {
  sessionId: string;
  sessionKey?: string;
  sessionFile: string;
  workspaceDir: string;
  config?: ClawdisConfig;
  skillsSnapshot?: SkillSnapshot;
  prompt: string;
  provider?: string;
  model?: string;
  thinkLevel?: ThinkLevel;
  verboseLevel?: VerboseLevel;
  timeoutMs: number;
  runId: string;
  abortSignal?: AbortSignal;
  shouldEmitToolResult?: () => boolean;
  onPartialReply?: (payload: {
    text?: string;
    mediaUrls?: string[];
  }) => void | Promise<void>;
  onToolResult?: (payload: {
    text?: string;
    mediaUrls?: string[];
  }) => void | Promise<void>;
  onAgentEvent?: (evt: {
    stream: string;
    data: Record<string, unknown>;
  }) => void;
  lane?: string;
  enqueue?: typeof enqueueCommand;
  extraSystemPrompt?: string;
  ownerNumbers?: string[];
  enforceFinalTag?: boolean;
};

/**
 * Check if Claude Code CLI is available in PATH
 */
function hasClaudeCLI(): boolean {
  try {
    execSync("which claude", { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/**
 * Add backend signature to response text
 */
function addBackendSignature(result: EmbeddedPiRunResult, backend: "claude-code" | "pi-agent"): EmbeddedPiRunResult {
  const signature = backend === "claude-code"
    ? "\n\n[Claude Code SDK]"
    : "\n\n[Pi Agent]";

  // Add signature to all text payloads
  const updatedPayloads = result.payloads?.map(payload => {
    if (payload.text) {
      return {
        ...payload,
        text: payload.text + signature,
      };
    }
    return payload;
  });

  return {
    ...result,
    payloads: updatedPayloads,
  };
}

/**
 * Main agent router - dispatches to the appropriate backend based on config.
 *
 * Default: Claude Code SDK (with graceful fallback to Pi Agent if CLI not found)
 * Override: Set agent.backend = "pi-agent" to force Pi Agent
 */
export async function runAgent(
  params: AgentRunParams
): Promise<EmbeddedPiRunResult> {
  const backend = params.config?.agent?.backend ?? "claude-code";

  if (backend === "claude-code") {
    // Check if Claude CLI is available
    if (!hasClaudeCLI()) {
      console.warn(
        "[agent-runner] Claude Code CLI not found in PATH, falling back to Pi Agent"
      );
      const fallbackResult = await runEmbeddedPiAgent(params);
      return addBackendSignature(fallbackResult, "pi-agent");
    }

    // Use Claude Code SDK with OAuth
    console.log("[agent-runner] Attempting to use Claude Code SDK...");
    try {
      const result = await runClaudeCodeAgent(params);
      console.log("[agent-runner] Claude Code SDK completed successfully");
      return addBackendSignature(result, "claude-code");
    } catch (error) {
      console.error("[agent-runner] Claude Code SDK failed:", error);
      console.error("[agent-runner] Error stack:", error instanceof Error ? error.stack : "no stack");
      console.error("[agent-runner] Falling back to Pi Agent");
      const fallbackResult = await runEmbeddedPiAgent(params);
      return addBackendSignature(fallbackResult, "pi-agent");
    }
  }

  // Pi Agent backend
  const result = await runEmbeddedPiAgent(params);
  return addBackendSignature(result, "pi-agent");
}
