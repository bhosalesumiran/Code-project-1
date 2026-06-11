// Minimal RSS 2.0 / Atom parser. Handles the structures used by mainstream
// news feeds (CDATA, namespaced tags, atom link attributes, media thumbnails)
// without pulling in an XML dependency.

const ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  mdash: "—", ndash: "–", hellip: "…", rsquo: "’", lsquo: "‘",
  rdquo: "”", ldquo: "“", copy: "©", reg: "®", trade: "™"
};

export function decodeEntities(text) {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&([a-zA-Z]+);/g, (m, name) => ENTITIES[name] ?? m);
}

function stripCdata(text) {
  return text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
}

function stripHtml(text) {
  return text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

// Extracts the inner text of the first occurrence of any of the given tags.
function tagContent(xml, ...tags) {
  for (const tag of tags) {
    const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i");
    const m = xml.match(re);
    if (m) return m[1].trim();
  }
  return "";
}

function cleanText(raw, maxLength = 0) {
  let text = decodeEntities(stripHtml(decodeEntities(stripCdata(raw))));
  if (maxLength && text.length > maxLength) {
    text = text.slice(0, maxLength).replace(/\s+\S*$/, "") + "…";
  }
  return text;
}

function extractLink(itemXml) {
  // Atom: <link rel="alternate" href="..."/> (rel defaults to alternate)
  const atomLinks = [...itemXml.matchAll(/<link\b([^>]*)\/?>(?!\s*<\/link>[\s\S]*?<link)/gi)];
  for (const [, attrs] of atomLinks) {
    const href = attrs.match(/href=["']([^"']+)["']/i);
    if (!href) continue;
    const rel = attrs.match(/rel=["']([^"']+)["']/i);
    if (!rel || rel[1] === "alternate") return href[1];
  }
  // RSS: <link>https://…</link>, sometimes wrapped in CDATA
  const plain = tagContent(itemXml, "link");
  if (plain) {
    const url = stripCdata(plain).trim();
    if (url.startsWith("http")) return decodeEntities(url);
  }
  const guid = tagContent(itemXml, "guid");
  if (guid && stripCdata(guid).trim().startsWith("http")) {
    return decodeEntities(stripCdata(guid).trim());
  }
  return "";
}

function extractImage(itemXml) {
  const media = itemXml.match(
    /<(?:media:content|media:thumbnail|enclosure)\b[^>]*url=["']([^"']+\.(?:jpe?g|png|webp|gif)[^"']*)["'][^>]*>/i
  ) || itemXml.match(/<(?:media:content|media:thumbnail)\b[^>]*url=["']([^"']+)["'][^>]*>/i);
  if (media) return decodeEntities(media[1]);
  const img = itemXml.match(/<img\b[^>]*src=(?:["']|&quot;)(https?:\/\/[^"'&\s]+)/i);
  return img ? decodeEntities(img[1]) : "";
}

export function parseFeed(xml, sourceName) {
  const items = [];
  const blocks = [...xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)];

  for (const [, , body] of blocks) {
    const title = cleanText(tagContent(body, "title"));
    const link = extractLink(body);
    if (!title || !link) continue;

    const dateRaw = stripCdata(
      tagContent(body, "pubDate", "published", "updated", "dc:date")
    ).trim();
    const date = dateRaw ? new Date(dateRaw) : null;

    items.push({
      title,
      link,
      source: sourceName,
      publishedAt: date && !isNaN(date) ? date.toISOString() : null,
      summary: cleanText(
        tagContent(body, "description", "summary", "content:encoded", "content"),
        280
      ),
      image: extractImage(body)
    });
  }
  return items;
}

export async function fetchFeed({ source, url }, timeoutMs = 12000) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; PulseNewsReader/1.0)",
      Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*"
    },
    redirect: "follow"
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  return parseFeed(xml, source);
}
