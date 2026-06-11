// Feed configuration. Add, remove, or swap feeds freely — each category is
// just a list of RSS/Atom feed URLs with a display name for the source.

export const CATEGORIES = [
  {
    id: "finance",
    label: "Finance & Markets",
    icon: "📈",
    feeds: [
      { source: "CNBC", url: "https://www.cnbc.com/id/100003114/device/rss/rss.html" },
      { source: "MarketWatch", url: "https://feeds.content.dowjones.io/public/rss/mw_topstories" },
      { source: "Economic Times", url: "https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms" },
      { source: "Yahoo Finance", url: "https://finance.yahoo.com/news/rssindex" },
      { source: "Livemint", url: "https://www.livemint.com/rss/markets" }
    ]
  },
  {
    id: "global",
    label: "Global News",
    icon: "🌍",
    feeds: [
      { source: "BBC World", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
      { source: "Al Jazeera", url: "https://www.aljazeera.com/xml/rss/all.xml" },
      { source: "The Guardian", url: "https://www.theguardian.com/world/rss" },
      { source: "NYT World", url: "https://rss.nytimes.com/services/xml/rss/nyt/World.xml" }
    ]
  },
  {
    id: "geopolitics",
    label: "Geopolitics",
    icon: "🛰️",
    feeds: [
      { source: "Foreign Policy", url: "https://foreignpolicy.com/feed/" },
      { source: "The Diplomat", url: "https://thediplomat.com/feed/" },
      { source: "War on the Rocks", url: "https://warontherocks.com/feed/" },
      { source: "Foreign Affairs", url: "https://www.foreignaffairs.com/rss.xml" }
    ]
  },
  {
    id: "politics",
    label: "Domestic Politics",
    icon: "🏛️",
    feeds: [
      { source: "The Hindu", url: "https://www.thehindu.com/news/national/feeder/default.rss" },
      { source: "Indian Express", url: "https://indianexpress.com/section/political-pulse/feed/" },
      { source: "NDTV", url: "https://feeds.feedburner.com/ndtvnews-india-news" },
      { source: "Hindustan Times", url: "https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml" }
    ]
  },
  {
    id: "startups",
    label: "Startups & VC",
    icon: "🚀",
    feeds: [
      { source: "TechCrunch", url: "https://techcrunch.com/feed/" },
      { source: "Inc42", url: "https://inc42.com/feed/" },
      { source: "YourStory", url: "https://yourstory.com/feed" },
      { source: "VentureBeat", url: "https://venturebeat.com/feed/" }
    ]
  },
  {
    id: "tech",
    label: "Technology",
    icon: "💻",
    feeds: [
      { source: "The Verge", url: "https://www.theverge.com/rss/index.xml" },
      { source: "Ars Technica", url: "https://feeds.arstechnica.com/arstechnica/index" },
      { source: "Wired", url: "https://www.wired.com/feed/rss" }
    ]
  }
];
