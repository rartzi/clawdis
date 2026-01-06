# Security Review: Claude Code SDK Integration

**Date:** 2026-01-06
**Reviewer:** Claude Sonnet 4.5
**Scope:** Claude Code SDK backend integration (`feature/claude-code-backend`)

## Executive Summary

**CRITICAL ISSUE FOUND:** Permission bypass mode is enabled by default, allowing unrestricted file system and command execution without user approval.

**Risk Level:** HIGH
**Status:** ⚠️ REQUIRES IMMEDIATE ATTENTION

---

## Critical Findings

### 1. 🔴 CRITICAL: Unrestricted Permission Bypass (HIGH RISK)

**Location:** `src/agents/claude-code-runner.ts:121-122`

**Issue:**
```typescript
permissionMode: "bypassPermissions",
allowDangerouslySkipPermissions: true,
```

**Impact:**
- Claude Code SDK can execute ANY bash command without user approval
- Can read/write/delete ANY file in the workspace without confirmation
- No protection against malicious prompts or compromised skills
- Effectively gives the AI agent root-like access to the workspace directory

**Recommendation:**
- Change to `permissionMode: "default"` or `"acceptEdits"`
- Remove `allowDangerouslySkipPermissions: true`
- Implement user confirmation for dangerous operations
- Add explicit tool allowlisting based on config

**Fix Priority:** IMMEDIATE

---

### 2. 🟡 MEDIUM: Information Disclosure in Logs

**Location:** `src/agents/claude-code-runner.ts:82-84, 107`

**Issue:**
```typescript
console.log(`[claude-code-runner] Workspace: ${resolvedWorkspace}`);
console.log(`[claude-code-runner] System prompt length: ${systemPrompt.length} chars`);
```

**Impact:**
- Exposes full workspace paths in logs
- System prompt length could leak sensitive information
- Logs may be accessible to unauthorized users

**Recommendation:**
- Redact sensitive paths in production logs
- Use debug-level logging for detailed information
- Implement log sanitization for workspace paths

**Fix Priority:** Medium

---

### 3. 🟡 MEDIUM: Error Message Information Leakage

**Location:** `src/agents/claude-code-runner.ts:194-196`

**Issue:**
```typescript
catch (error) {
  console.error("[claude-code-runner] Error:", error);
  throw error;
}
```

**Impact:**
- Full error stack traces may expose:
  - Internal file paths
  - System configuration details
  - OAuth token information (if present in error context)

**Recommendation:**
- Sanitize error messages before logging
- Create user-friendly error messages for external display
- Log full details only in debug mode

**Fix Priority:** Medium

---

## Security Strengths

### ✅ OAuth Authentication
- **Good:** Uses OAuth instead of API keys, reducing risk of token leakage
- **Good:** No API keys stored in configuration files
- **Good:** Leverages Claude CLI's existing authentication flow

### ✅ Graceful Fallback
- Falls back to Pi Agent if Claude Code unavailable
- Prevents total system failure
- Maintains backward compatibility

### ✅ Path Resolution
- Uses `resolveUserPath()` to normalize paths
- Prevents basic path traversal attacks (assuming utility is secure)

### ✅ Session File Handling
- Safe JSON parsing with try-catch
- Returns empty array on errors rather than crashing
- Validates file existence before reading

---

## Recommendations

### Immediate Actions (CRITICAL)

1. **Fix Permission Model:**
   ```typescript
   // RECOMMENDED CHANGE:
   options: {
     cwd: resolvedWorkspace,
     systemPrompt: systemPrompt || undefined,
     allowedTools: ["Read", "Write", "Edit", "Bash", "Glob", "Grep"],
     permissionMode: params.config?.agent?.permissionMode || "default", // User configurable
     model: params.model,
   }
   ```

2. **Add Configuration Option:**
   ```typescript
   // In config.ts:
   agent: {
     backend: "claude-code" | "pi-agent",
     permissionMode: "default" | "acceptEdits" | "bypassPermissions", // Explicit opt-in
     // ... other options
   }
   ```

3. **Document Security Implications:**
   - Add warning to README about permission modes
   - Explain risks of `bypassPermissions`
   - Provide security best practices

### Short-term Actions (HIGH Priority)

4. **Implement Log Sanitization:**
   - Create `sanitizePathForLog()` utility
   - Redact sensitive information in error messages
   - Add configurable log verbosity levels

5. **Add Tool Restrictions:**
   - Make `allowedTools` configurable
   - Allow users to disable dangerous tools (e.g., Bash)
   - Add tool-specific permission rules

6. **Validate Workspace Directory:**
   - Ensure workspace is within expected bounds
   - Prevent access to system directories
   - Add allowlist/blocklist for paths

### Long-term Actions (MEDIUM Priority)

7. **Security Audit of Dependencies:**
   - Review `@anthropic-ai/claude-agent-sdk` security updates
   - Monitor for CVEs in dependencies
   - Keep SDK version up to date

8. **Add Audit Logging:**
   - Log all tool executions to audit trail
   - Track file modifications
   - Monitor bash command execution

9. **Implement Sandboxing Options:**
   - Add Docker/container support for agent execution
   - Provide VM-based isolation option
   - Support read-only workspace mode

---

## OAuth Security Considerations

### Advantages
- ✅ No API keys to leak or rotate
- ✅ User-bound authentication (tied to Claude account)
- ✅ Revocable via Claude CLI logout
- ✅ Supports 2FA and other account security features

### Risks
- ⚠️ Shared authentication across all Clawdis instances on same machine
- ⚠️ If Claude CLI is compromised, all instances are affected
- ⚠️ No per-instance or per-workspace isolation

### Mitigations
- Document multi-user scenarios
- Recommend separate user accounts for multi-tenant setups
- Consider environment-based isolation in future

---

## Comparison: Claude Code vs Pi Agent Security

| Aspect | Claude Code (Current) | Pi Agent (Previous) |
|--------|----------------------|---------------------|
| Permission Model | ⚠️ Bypassed by default | ✅ Controlled by config |
| Authentication | ✅ OAuth (secure) | ⚠️ API key (less secure) |
| Tool Execution | ⚠️ Unrestricted | ⚠️ Depends on config |
| Error Handling | 🟡 Exposes details | 🟡 Similar issues |
| Workspace Isolation | 🟡 Path-based | 🟡 Path-based |

**Overall:** Claude Code has better authentication but worse permission handling in current implementation.

---

## Compliance Considerations

- **GDPR:** Ensure logs don't contain PII from messages
- **SOC 2:** Audit trail needed for tool executions
- **PCI DSS:** If handling payment data, additional sandboxing required
- **HIPAA:** Not suitable for PHI without additional isolation

---

## Testing Recommendations

1. **Penetration Testing:**
   - Test path traversal attacks
   - Attempt to access files outside workspace
   - Try command injection via prompts

2. **Fuzzing:**
   - Test with malformed session files
   - Send malicious prompts
   - Test error handling edge cases

3. **Privilege Escalation:**
   - Verify workspace boundaries
   - Test bash command restrictions
   - Validate file permission checks

---

## Conclusion

The Claude Code SDK integration provides excellent OAuth-based authentication but has a **CRITICAL security flaw** in its permission model. The current implementation bypasses all permission checks, creating significant security risks.

**Before merging to production:**
1. ✅ Fix permission bypass (CRITICAL)
2. ✅ Add configuration option for permission mode
3. ✅ Update documentation with security warnings
4. ✅ Implement log sanitization
5. ⚠️ Consider security testing

**Recommendation:** DO NOT MERGE until permission bypass is addressed.
