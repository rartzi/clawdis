import fs from "node:fs";
import { query } from "@anthropic-ai/claude-agent-sdk";
import type { ClawdisConfig } from "../config/config.js";
import type { ThinkLevel, VerboseLevel } from "../auto-reply/thinking.js";
import type { enqueueCommand } from "../process/command-queue.js";
import type { SkillSnapshot } from "./skills.js";
import type { EmbeddedPiRunResult } from "./pi-embedded-runner.js";
import { resolveUserPath } from "../utils.js";
import { loadWorkspaceBootstrapFiles } from "./workspace.js";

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
  const resolvedWorkspace = resolveUserPath(params.workspaceDir);

  console.log(`[claude-code-runner] Using Claude Code SDK with OAuth`);
  console.log(`[claude-code-runner] Workspace: ${resolvedWorkspace}`);
  console.log(`[claude-code-runner] Model: ${params.model || "default"}`);

  // Build system prompt from workspace files and skills
  const bootstrapFiles = await loadWorkspaceBootstrapFiles(resolvedWorkspace);
  let systemPrompt = "";

  // Add workspace bootstrap files (AGENTS.md, SOUL.md, TOOLS.md, etc.)
  for (const file of bootstrapFiles) {
    if (file.content) {
      systemPrompt += file.content + "\n\n";
    }
  }

  // Add skills documentation
  if (params.skillsSnapshot?.prompt) {
    systemPrompt += params.skillsSnapshot.prompt + "\n\n";
  }

  // Add any extra system prompt
  if (params.extraSystemPrompt) {
    systemPrompt += params.extraSystemPrompt + "\n\n";
  }

  console.log(`[claude-code-runner] System prompt length: ${systemPrompt.length} chars`);

  // Accumulate the final response
  let finalText = "";
  const mediaUrls: string[] = [];

  // Determine permission mode from config (default: "default" for security)
  const permissionMode = params.config?.agent?.permissionMode || "default";
  const allowDangerouslySkipPermissions = permissionMode === "bypassPermissions";

  console.log(`[claude-code-runner] Permission mode: ${permissionMode}`);

  try {
    // Call Claude Agent SDK with OAuth (no API key needed!)
    for await (const message of query({
      prompt: params.prompt,
      options: {
        cwd: resolvedWorkspace,
        systemPrompt: systemPrompt || undefined,
        allowedTools: ["Read", "Write", "Edit", "Bash", "Glob", "Grep"],
        permissionMode,
        allowDangerouslySkipPermissions,
        model: params.model,
        // OAuth is used automatically if available, no API key needed
      },
    })) {
      // Handle streaming assistant messages (partial text)
      if (message.type === "stream_event") {
        // Stream events are emitted during response generation
        // We can extract partial text from these if needed
        const event = message.event;
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
          finalText += event.delta.text;
          params.onPartialReply?.({ text: finalText });
        }
      }

      // Handle assistant messages (full responses)
      if (message.type === "assistant") {
        // Extract text from assistant message
        const content = message.message.content;
        for (const block of content) {
          if (block.type === "text") {
            finalText += block.text;
          }
        }
        params.onPartialReply?.({ text: finalText });
      }

      // Handle final result
      if (message.type === "result") {
        if (message.subtype === "success") {
          finalText = message.result;

          const durationMs = Date.now() - started;

          return {
            payloads: [{ text: finalText, mediaUrls: mediaUrls.length > 0 ? mediaUrls : undefined }],
            meta: {
              durationMs,
              agentMeta: {
                sessionId: params.sessionId,
                provider: "anthropic",
                model: params.model || "claude-sonnet-4-5",
                usage: message.usage ? {
                  input: message.usage.input_tokens || 0,
                  output: message.usage.output_tokens || 0,
                  total: (message.usage.input_tokens || 0) + (message.usage.output_tokens || 0),
                } : undefined,
              },
            },
          };
        } else {
          // Error result
          const errorMsg = message.errors?.join("; ") || `Query failed: ${message.subtype}`;
          throw new Error(errorMsg);
        }
      }
    }

    // If we get here without a result, return what we have
    const durationMs = Date.now() - started;
    return {
      payloads: [{ text: finalText || "No response", mediaUrls: mediaUrls.length > 0 ? mediaUrls : undefined }],
      meta: {
        durationMs,
        agentMeta: {
          sessionId: params.sessionId,
          provider: "anthropic",
          model: params.model || "claude-sonnet-4-5",
        },
      },
    };
  } catch (error) {
    console.error("[claude-code-runner] Error:", error);
    throw error;
  }
}
