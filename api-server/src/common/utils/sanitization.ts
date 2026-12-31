/**
 * Security: Input sanitization utilities.
 * Prevents XSS, prompt injection, and no-op control characters in user inputs.
 */

const CONTROL_CHAR_PATTERN = /[\x00-\x08\x0b-\x0c\x0e-\x1f\x7f]/g;
// eslint-disable-next-line no-control-regex
const ANSI_PATTERN = /\[[0-9;]*m?/g;

/** Remove suspicious control characters that may break AI prompts or logs. */
export function sanitizeString(input: string | undefined): string {
  if (!input || typeof input !== 'string') return '';
  return input
    .replace(CONTROL_CHAR_PATTERN, '')
    .replace(ANSI_PATTERN, '')
    .trim();
}

/**
 * Strip prompt-injection attack vectors from user inputs sent to AI models.
 * Removes / ignores markdown code fences, system-role markers, and stop sequences.
 */
export function sanitizeForAIPrompt(input: string, maxLength = 2000): string {
  if (!input || typeof input !== 'string') return '';
  let cleaned = input
    .replace(/```[\s\S]*?```/g, ' [code-block] ')
    .replace(/`{3,}/g, '')
    .replace(/\/system\b/gi, '/_system_')
    .replace(/role:\s*system/gi, 'role: user')
    .replace(/<\|endoftext\|>/gi, '')
    .replace(/\[DONE\]/gi, '')
    .trim();

  // Respect maximum length to prevent giant DoS payloads
  if (cleaned.length > maxLength) {
    cleaned = cleaned.substring(0, maxLength);
  }

  return sanitizeString(cleaned);
}

/** Remove characters that could be used in path traversal attempts. */
export function sanitizePath(input: string): string {
  return input
    .replace(/\.{2,}/g, '')
    .replace(/[<>|?*]/g, '')
    .trim();
}
