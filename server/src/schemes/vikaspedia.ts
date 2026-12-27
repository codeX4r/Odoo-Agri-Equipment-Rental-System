import { z } from "zod";

/** Vikaspedia is the central government's public knowledge portal. It needs no key: each page carries its record as JSON. */
const PORTAL = "https://schemes.vikaspedia.in/viewcontent/schemesall/";
export const addressOf = (page: string) => `${PORTAL}${page}?lgn=en`;

const record = z.object({
  props: z.object({
    pageProps: z.object({ ssrPageContent: z.object({ title: z.string().min(1), content: z.string(), updated_at: z.string().nullish(), created_at: z.string() }) }),
  }),
});

const letters: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", bull: "•", hellip: "…" };
const plain = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(\d{1,6});/g, (_, code: string) => String.fromCodePoint(Math.min(Number(code), 0x10ffff)))
    .replace(/&([a-z]+);/gi, (whole, name: string) => letters[name.toLowerCase()] ?? whole)
    .replace(/\s+/g, " ")
    .trim();

/** Only what a farmer needs, as plain text. The rest of a page is history and figures. */
const useful = /benefit|eligib|document|apply/i;
export function sectionsOf(html: string) {
  const [, ...parts] = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "").split(/<h[1-6]\b[^>]*>/i);
  return parts.flatMap((part) => {
    const [head = "", body = ""] = part.split(/<\/h[1-6]>/i);
    const title = plain(head);
    const lines = body.split(/<\/(?:p|li|tr|div)>|<br\s*\/?>/i).map(plain).filter((line) => line.length > 4); // shorter ones are loose table cells
    return useful.test(title) && lines.length ? [{ title: title.slice(0, 120), lines: lines.slice(0, 12).map((line) => line.slice(0, 400)) }] : [];
  }).slice(0, 4);
}

async function load(page: string) {
  const res = await fetch(addressOf(page), { signal: AbortSignal.timeout(8000), redirect: "error" });
  if (!res.ok) throw new Error("Scheme page unavailable");
  const json = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(await res.text())?.[1];
  const { title, content, updated_at, created_at } = record.parse(JSON.parse(json ?? "null")).props.pageProps.ssrPageContent;
  return { title: plain(title), updated_on: z.iso.date().parse((updated_at ?? created_at).slice(0, 10)), sections: sectionsOf(content) };
}

const MINUTE = 60_000;
type Scheme = Awaited<ReturnType<typeof load>>;
const kept = new Map<string, { until: number; scheme: Promise<Scheme | null> }>();
/** Kept for 12 hours. When the portal does not answer, the last answer stays and we ask again after 5 minutes. */
export function schemePage(page: string) {
  const hit = kept.get(page);
  if (hit && hit.until > Date.now()) return hit.scheme;
  const entry = {
    until: Date.now() + 720 * MINUTE,
    scheme: load(page).catch(() => {
      entry.until = Date.now() + 5 * MINUTE;
      return hit?.scheme ?? null;
    }),
  };
  kept.set(page, entry);
  return entry.scheme;
}
