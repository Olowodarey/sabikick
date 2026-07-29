/** Share to WhatsApp: native share sheet on mobile (includes WhatsApp), with a
 *  wa.me deep-link fallback that pre-fills the message. */
export async function shareToWhatsApp(text: string, url?: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ text, url });
      return;
    } catch {
      // user cancelled or unsupported — fall through to wa.me
    }
  }
  const full = url ? `${text}\n${url}` : text;
  const wa = `https://wa.me/?text=${encodeURIComponent(full)}`;
  if (typeof window !== 'undefined') window.open(wa, '_blank');
}

export function shortAddr(a: string): string {
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}
