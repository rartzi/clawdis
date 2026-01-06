import fs from "node:fs";
import type { ClawdisConfig } from "../config/config.js";
import type { ThinkLevel, VerboseLevel } from "../auto-reply/thinking.js";
import type { enqueueCommand } from "../process/command-queue.js";
import type { SkillSnapshot } from "./skills.js";
import type { EmbeddedPiRunResult } from "./pi-embedded-runner.js";

/**
 * Load session messages from JSONL session file
 */
function loadSessionMessages(sessionFile: string): unknown[] {
  try {
    if (!fs.existsSync(sessionFile)) {
      return [];
    }

    const content = fs.readFileSync(sessionFile, "utf-8");
    const lines = content.split("\n").filter((line) => line.trim());

    return lines
      .map((line) => {
        try {
          const parsed = JSON.parse(line);
          return parsed.message || null;
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  } catch (error) {
    console.warn(`[claude-code-runner] Failed to load session file: ${error}`);
    return [];
  }
}

/**
 * Run agent using Claude Code SDK
 *
 * This is a parallel implementation to runEmbeddedPiAgent that uses the
 * official Claude Agent SDK instead of Pi Agent.
 */
export async function runClaudeCodeAgent(params: {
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
}): Promise<EmbeddedPiRunResult> {
  const started = Date.now();

  // TODO: Implement Claude Code SDK integration
  // Steps:
  // 1. Import { query } from '@anthropic-ai/claude-agent-sdk'
  // 2. Build system prompt (AGENTS.md + SOUL.md + TOOLS.md + skills)
  // 3. Load session history from sessionFile
  // 4. Call query() with streaming options
  // 5. Map SDK events to onPartialReply/onToolResult callbacks
  // 6. Return EmbeddedPiRunResult format for compatibility

  // Load previous messages
  const previousMessages = loadSessionMessages(params.sessionFile);
  console.log(
    `[claude-code-runner] Loaded ${previousMessages.length} previous messages`
  );

  // Build system prompt
  let systemPrompt = params.extraSystemPrompt || "";
  if (params.skillsSnapshot?.prompt) {
    systemPrompt += "\n\n" + params.skillsSnapshot.prompt;
  }

  console.log("[claude-code-runner] System prompt length:", systemPrompt.length);
  console.log("[claude-code-runner] User prompt:", params.prompt);

  // Stub implementation - will be replaced with actual SDK integration
  throw new Error(
    "Claude Code SDK integration not yet implemented. Please set agent.backend = 'pi-agent' in config."
  );
}
