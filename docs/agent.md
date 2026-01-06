---
summary: "Agent runtime (Claude Code SDK or Pi Agent), workspace contract, and session bootstrap"
read_when:
  - Changing agent runtime, workspace bootstrap, or session behavior
  - Configuring agent backend or permissions
---
<!-- {% raw %} -->
# Agent Runtime 🤖

CLAWDIS supports two agent backends:

- **Claude Code SDK** (default) — OAuth-based, uses your Claude Pro/Max subscription
- **Pi Agent** (fallback) — API key-based, derived from **p-mono** (internal name: **p**)

## Agent Backend Configuration

### Claude Code SDK (Recommended)

**Advantages:**
- ✅ OAuth authentication (no API keys to manage)
- ✅ Uses Claude Pro/Max subscription (no per-token billing)
- ✅ Official Anthropic SDK with latest features
- ✅ Automatic authentication via `claude` CLI

**Configuration:**

```json5
{
  "agent": {
    "backend": "claude-code",         // Default
    "permissionMode": "default",      // See "Permission Modes" below
    "workspace": "~/clawd",
    "model": "anthropic/claude-haiku-4-5"
  }
}
```

**Prerequisites:**
1. Install Claude Code CLI: See https://docs.anthropic.com/claude-code
2. Authenticate: `claude auth login` (uses OAuth)
3. Verify: `which claude` should find the CLI in your PATH

**Permission Modes** (security-critical):

- `"default"` — ⚠️ **RECOMMENDED**: Prompts for dangerous operations (file writes, bash commands)
- `"acceptEdits"` — Auto-accepts file edits, prompts for bash commands
- `"bypassPermissions"` — **⚠️ DANGEROUS**: Skips ALL permission checks (use only in fully trusted environments)

⚠️ **Security Warning**: Using `"bypassPermissions"` allows the AI to execute arbitrary bash commands and modify any file in the workspace without confirmation. Only use in environments where you fully trust the workspace content and skills.

See [`SECURITY_REVIEW_CLAUDE_CODE.md`](./SECURITY_REVIEW_CLAUDE_CODE.md) for detailed security analysis.

### Pi Agent (Fallback)

**When to use:**
- Claude Code CLI not available
- Prefer explicit API key control
- Running in restricted environments

**Configuration:**

```json5
{
  "agent": {
    "backend": "pi-agent",
    "workspace": "~/clawd",
    "model": "anthropic/claude-haiku-4-5"
  }
}
```

**Prerequisites:**
- Set `ANTHROPIC_API_KEY` environment variable
- API key available at: https://console.anthropic.com/settings/keys

**Graceful Fallback:**
If `backend: "claude-code"` is set but Claude CLI is not found, CLAWDIS automatically falls back to Pi Agent (requires `ANTHROPIC_API_KEY`).

## Workspace (required)

You must set an agent home directory via `agent.workspace`. CLAWDIS uses this as the agent’s **only** working directory (`cwd`) for tools and context.

Recommended: use `clawdis setup` to create `~/.clawdis/clawdis.json` if missing and initialize the workspace files.

## Bootstrap files (injected)

Inside `agent.workspace`, CLAWDIS expects these user-editable files:
- `AGENTS.md` — operating instructions + “memory”
- `SOUL.md` — persona, boundaries, tone
- `TOOLS.md` — user-maintained tool notes (e.g. `imsg`, `sag`, conventions)
- `BOOTSTRAP.md` — one-time first-run ritual (deleted after completion)
- `IDENTITY.md` — agent name/vibe/emoji
- `USER.md` — user profile + preferred address

On the first turn of a new session, CLAWDIS injects the contents of these files directly into the agent context.

If a file is missing, CLAWDIS injects a single “missing file” marker line (and `clawdis setup` will create a safe default template).

## Built-in tools (internal)

p’s embedded core tools (read/bash/edit/write and related internals) are defined in code and always available. `TOOLS.md` does **not** control which tools exist; it’s guidance for how *you* want them used.

## Skills

Clawdis loads skills from three locations (workspace wins on name conflict):
- Bundled (shipped with the install)
- Managed/local: `~/.clawdis/skills`
- Workspace: `<workspace>/skills`

Skills can be gated by config/env (see `skills` in `docs/configuration.md`).

## Backend Implementation Details

### Claude Code SDK
- Uses `@anthropic-ai/claude-agent-sdk` npm package
- Spawns Claude CLI subprocess for tool execution
- OAuth authentication handled by CLI
- Session history maintained in CLAWDIS format (JSONL)

### Pi Agent (p-mono integration)
Clawdis reuses pieces of the p-mono codebase (models/tools), but **session management, discovery, and tool wiring are Clawdis-owned**.

- No p-coding agent runtime.
- No `~/.pi/agent` or `<workspace>/.pi` settings are consulted.

## Peter @ steipete (only)

Apply these notes **only** when the user is Peter Steinberger at steipete.

- Gateway runs on the **Mac Studio in London**.
- Primary work computer: **MacBook Pro**.
- Peter travels between **Vienna** and **London**; there are two networks bridged via **Tailscale**.
- For debugging, connect to the Mac Studio (London) or MacBook Pro (primary).
- There is also an **M1 MacBook Pro** on the Vienna tailnet you can use to access the Vienna network.
- Nodes can be accessed via the `clawdis` binary (`pnpm clawdis` in `~/Projects/clawdis`).
- See also `skills/clawdis*` for node/browser/canvas/cron usage.

## Sessions

Session transcripts are stored as JSONL at:
- `~/.clawdis/sessions/<SessionId>.jsonl`

The session ID is stable and chosen by CLAWDIS.
Legacy Pi/Tau session folders are **not** read.

## Steering while streaming

Incoming user messages are queued while the agent is streaming. The queue is checked **after each tool call**. If a queued message is present, remaining tool calls from the current assistant message are skipped (error tool results with "Skipped due to queued user message."), then the queued user message is injected before the next assistant response.

## Configuration (minimal)

At minimum, set:
- `agent.workspace`
- `agent.backend` (optional, defaults to `"claude-code"`)
- `agent.permissionMode` (optional, defaults to `"default"` - RECOMMENDED)
- `whatsapp.allowFrom` (strongly recommended)

**For Claude Code SDK:**
- Ensure `claude` CLI is installed and authenticated

**For Pi Agent:**
- Set `ANTHROPIC_API_KEY` environment variable

---

*Next: [Group Chats](./group-messages.md)* 🦞
<!-- {% endraw %} -->
