// Content safety gate — runs on EVERY post before it can reach X.
// Blocks anything with secrets, keys, security bugs, or sensitive/brand-damaging info.
// Two layers: hard regex backstop + an AI reviewer. Fail-closed (on doubt, block).

export interface SafetyResult {
  safe: boolean;
  reasons: string[];
}

// Hard patterns that must NEVER appear in a public post.
const SECRET_PATTERNS: [RegExp, string][] = [
  [/sk-ant-[A-Za-z0-9_-]{6,}/, "Anthropic API key"],
  [/\bghp_[A-Za-z0-9]{20,}/, "GitHub token"],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}/, "GitHub fine-grained token"],
  [/\bAKIA[0-9A-Z]{16}\b/, "AWS access key"],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}/, "Slack token"],
  [/\bAIza[0-9A-Za-z_-]{35}\b/, "Google API key"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "private key block"],
  [/\bsk_(live|test)_[A-Za-z0-9]{16,}/, "Stripe secret key"],
  [/\b(api[_-]?key|secret|password|passwd|access[_-]?token|bearer)\b\s*[:=]\s*\S+/i, "credential assignment"],
  [/\b(vulnerabilit|exploit|0day|backdoor|RCE\b|SQL\s*injection|XSS\b|CVE-\d{4})/i, "security vulnerability disclosure"],
  [/\bbypass(es|ed|ing)?\s+(the\s+)?(auth|authentication|license|licens|paywall|payment)/i, "security/licensing bypass"],
];

function regexScreen(text: string): SafetyResult {
  const reasons: string[] = [];
  for (const [re, label] of SECRET_PATTERNS) {
    if (re.test(text)) reasons.push(label);
  }
  return { safe: reasons.length === 0, reasons };
}

const SAFETY_SYSTEM = `You are a strict content-safety reviewer for posts about to be published on a PUBLIC X account for the "Filaxy" / "Othmarodev" brand.

Flag the post as UNSAFE if it contains ANY of:
- API keys, tokens, secrets, passwords, credentials (even partial or example-looking ones)
- Disclosure of a security bug, vulnerability, exploit, or how to bypass something
- Sensitive personal data (private emails, phone numbers, addresses, financial details)
- Internal/private project info that wasn't meant to be public
- Anything that could embarrass or damage the Filaxy or Othmarodev brand

When in doubt, flag it. Respond ONLY with JSON: {"safe": boolean, "reasons": string[]}.`;

async function aiScreen(text: string, apiKey: string): Promise<SafetyResult> {
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 300,
        system: SAFETY_SYSTEM,
        messages: [{ role: "user", content: `Review this post:\n\n${text}` }],
      }),
    });
    if (!res.ok) return { safe: false, reasons: ["safety check failed — blocking to be safe"] };
    const data: any = await res.json();
    const raw = (data.content?.[0]?.text ?? "").trim();
    const json = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
    const parsed = JSON.parse(json);
    return { safe: !!parsed.safe, reasons: parsed.reasons ?? [] };
  } catch {
    return { safe: false, reasons: ["safety check error — blocking to be safe"] };
  }
}

// Runs both layers. Regex first (free, instant), then AI. Fail-closed.
export async function screenContent(text: string, apiKey: string): Promise<SafetyResult> {
  const rx = regexScreen(text);
  if (!rx.safe) return rx; // hard block, no need for AI
  return aiScreen(text, apiKey);
}
