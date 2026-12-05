import { lookup } from "node:dns/promises";
import type { LookupAddress, LookupAllOptions } from "node:dns";
import http from "node:http";
import https from "node:https";
import type { LookupFunction } from "node:net";
import ipaddr from "ipaddr.js";
import { parse } from "parse5";
import sharp from "sharp";
import { safePublicUrl } from "./schema";

export function isPublicAddress(address: string): boolean {
  try {
    const parsed = ipaddr.parse(address);
    if (parsed.kind() === "ipv6") {
      const ipv6 = parsed as ipaddr.IPv6;
      if (ipv6.isIPv4MappedAddress()) return false;
      // Restrict to global unicast, excluding translation/tunnel/special ranges.
      return ipv6.range() === "unicast" && ipv6.match(ipaddr.IPv6.parse("2000::"), 3);
    }
    return parsed.range() === "unicast";
  } catch { return false; }
}

export async function publicDestination(value: string, resolve: (hostname: string, options: LookupAllOptions) => Promise<LookupAddress[]> = lookup) {
  if (!safePublicUrl(value)) throw new Error("Unsupported site address");
  const url = new URL(value);
  if (url.port && url.port !== (url.protocol === "https:" ? "443" : "80")) throw new Error("Unsupported port");
  const addresses = await resolve(url.hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some((entry) => !isPublicAddress(entry.address))) throw new Error("Site destination is not public");
  return { url, address: addresses[0] };
}

async function boundedFetch(value: string, signal: AbortSignal, limit: number, redirects = 0): Promise<{ body: Buffer; url: string; type: string }> {
  signal.throwIfAborted();
  const { url, address } = await publicDestination(value);
  signal.throwIfAborted();
  // No second DNS lookup: pin the validated destination while retaining the original Host, SNI and certificate checks.
  const pinned: LookupFunction = (_host, options, callback) => {
    if (typeof options === "object" && options.all) callback(null, [address]);
    else callback(null, address.address, address.family);
  };
  return new Promise((resolve, reject) => {
    const request = (url.protocol === "https:" ? https : http).get(url, {
      lookup: pinned, agent: false, signal,
      headers: { "User-Agent": "OAuthLaunchpad/1.0 (public site metadata)", "Accept-Encoding": "identity", Accept: "text/html,image/png,image/jpeg,image/webp" },
    }, (response) => {
      const status = response.statusCode || 0;
      if ([301, 302, 303, 307, 308].includes(status)) {
        response.destroy();
        if (redirects >= 2 || !response.headers.location) { reject(new Error("Too many redirects")); return; }
        void boundedFetch(new URL(response.headers.location, url).href, signal, limit, redirects + 1).then(resolve, reject);
        return;
      }
      if (status !== 200 || (response.headers["content-encoding"] && response.headers["content-encoding"] !== "identity") || Number(response.headers["content-length"] || 0) > limit) {
        response.destroy(); reject(new Error("Unsupported metadata response")); return;
      }
      let size = 0; const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > limit) { response.destroy(); reject(new Error("Metadata too large")); }
        else chunks.push(chunk);
      });
      response.on("error", reject);
      response.on("end", () => resolve({ body: Buffer.concat(chunks), url: url.href, type: (response.headers["content-type"] || "").split(";")[0].trim() }));
    });
    request.on("error", reject);
  });
}

export function parseSiteMetadata(html: string, website: string) {
  const document = parse(html);
  let title = ""; let description = ""; const icons: string[] = [];
  type Node = { nodeName: string; value?: string; attrs?: { name: string; value: string }[]; childNodes?: Node[] };
  const walk = (node: Node) => {
    const attrs = Object.fromEntries((node.attrs || []).map((attr) => [attr.name, attr.value]));
    if (node.nodeName === "title" && !title) title = (node.childNodes || []).map((child) => child.value || "").join("");
    if (node.nodeName === "meta") {
      if (attrs.property === "og:site_name" && attrs.content) title = attrs.content;
      if (["description", "og:description"].includes(attrs.name || attrs.property) && !description) description = attrs.content || "";
    }
    if (node.nodeName === "link" && /(^|\s)(icon|apple-touch-icon)(\s|$)/i.test(attrs.rel || "") && attrs.href) {
      try { const candidate = new URL(attrs.href, website).href; if (safePublicUrl(candidate)) icons.push(candidate); } catch { /* Optional branding. */ }
    }
    // parse5 is a non-executing parser; no scripts, embeds, styles, or page instructions are run.
    if (!["script", "style", "template"].includes(node.nodeName)) node.childNodes?.forEach(walk);
  };
  walk(document as Node);
  const clean = (value: string, length: number) => value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, length);
  return { title: clean(title, 120), description: clean(description, 500), icons: [...new Set(icons)].slice(0, 3) };
}

export function isRasterImage(body: Buffer) {
  return body.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ||
    body.subarray(0, 3).equals(Buffer.from([255,216,255])) ||
    (body.subarray(0, 4).toString("ascii") === "RIFF" && body.subarray(8, 12).toString("ascii") === "WEBP");
}

export async function fetchSiteMetadata(website: string, timeout = 6000): Promise<{ title: string; description: string; icon: string | null }> {
  const signal = AbortSignal.timeout(Math.max(1, timeout));
  const empty = { title: "", description: "", icon: null };
  const work = async () => {
    const page = await boundedFetch(website, signal, 512 * 1024);
    if (page.type !== "text/html") return empty;
    const metadata = parseSiteMetadata(page.body.toString("utf8"), page.url);
    for (const iconUrl of metadata.icons) {
      try {
        const image = await boundedFetch(iconUrl, signal, 256 * 1024);
        if (!["image/png", "image/jpeg", "image/webp"].includes(image.type) || !isRasterImage(image.body)) continue;
        const decoder = sharp(image.body, { limitInputPixels: 4_000_000, animated: false });
        const info = await decoder.metadata();
        if (!["png", "jpeg", "webp"].includes(info.format || "")) continue;
        const png = await decoder.resize(128, 128, { fit: "inside", withoutEnlargement: true }).png().toBuffer();
        if (png.length <= 65_000) return { title: metadata.title, description: metadata.description, icon: `data:image/png;base64,${png.toString("base64")}` };
      } catch { /* A missing or unsupported icon never prevents app selection. */ }
    }
    return { title: metadata.title, description: metadata.description, icon: null };
  };
  // Also bounds DNS lookup, which does not itself support AbortSignal.
  return new Promise((resolve) => {
    const timeout = () => resolve(empty);
    signal.addEventListener("abort", timeout, { once: true });
    void work().then(resolve, () => resolve(empty)).finally(() => signal.removeEventListener("abort", timeout));
  });
}
