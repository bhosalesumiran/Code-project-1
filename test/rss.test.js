// Run with: node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFeed, decodeEntities } from "../lib/rss.js";

const RSS_SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:content="http://purl.org/rss/1.0/modules/content/">
<channel>
  <title>Sample Feed</title>
  <item>
    <title><![CDATA[Markets rally as RBI holds rates &amp; outlook improves]]></title>
    <link>https://example.com/markets-rally?utm_source=rss</link>
    <pubDate>Thu, 11 Jun 2026 08:30:00 GMT</pubDate>
    <description><![CDATA[<p>Benchmark indices rose <b>1.2%</b> on Thursday&hellip;</p>]]></description>
    <media:thumbnail url="https://example.com/img/rally.jpg"/>
  </item>
  <item>
    <title>Story without a date</title>
    <link>https://example.com/no-date</link>
    <description>Short summary.</description>
  </item>
  <item>
    <title>Broken item with no link</title>
  </item>
</channel>
</rss>`;

const ATOM_SAMPLE = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Atom Feed</title>
  <entry>
    <title type="html">Chip startup raises $200M &#8212; Series C</title>
    <link rel="alternate" type="text/html" href="https://example.org/chip-startup"/>
    <link rel="self" href="https://example.org/feed/1"/>
    <published>2026-06-10T14:00:00Z</published>
    <summary>A semiconductor startup closed its Series C round.</summary>
  </entry>
</feed>`;

test("parses RSS items with CDATA, entities and media thumbnails", () => {
  const items = parseFeed(RSS_SAMPLE, "Sample");
  assert.equal(items.length, 2); // item without link is dropped
  const [first, second] = items;
  assert.equal(first.title, "Markets rally as RBI holds rates & outlook improves");
  assert.equal(first.link, "https://example.com/markets-rally?utm_source=rss");
  assert.equal(first.source, "Sample");
  assert.equal(first.publishedAt, "2026-06-11T08:30:00.000Z");
  assert.match(first.summary, /Benchmark indices rose 1.2% on Thursday…/);
  assert.equal(first.image, "https://example.com/img/rally.jpg");
  assert.equal(second.publishedAt, null);
});

test("parses Atom entries and picks the alternate link", () => {
  const items = parseFeed(ATOM_SAMPLE, "AtomSrc");
  assert.equal(items.length, 1);
  assert.equal(items[0].title, "Chip startup raises $200M — Series C");
  assert.equal(items[0].link, "https://example.org/chip-startup");
  assert.equal(items[0].publishedAt, "2026-06-10T14:00:00.000Z");
});

test("decodes numeric and named entities", () => {
  assert.equal(decodeEntities("Tom &amp; Jerry &#8211; S&#x26;P"), "Tom & Jerry – S&P");
});
