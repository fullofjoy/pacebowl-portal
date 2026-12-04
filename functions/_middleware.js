/**
 * Cloudflare Pages Middleware:
 * Passive zero-overhead AI crawler radar -> Ops Hub D1 ingest (via waitUntil).
 */

const AI_CRAWLER_INGEST_URL = 'https://hub.252698.xyz/api/public/ai-crawler/ingest';
const STATIC_ASSET_RE = /\.(css|js|png|jpg|webp|svg|ico|woff2|map|mp4)$/i;
const AI_CRAWLER_RULES = [
  { name: 'ChatGPT-User', type: 'user_fetch', re: /ChatGPT-User/i },
  { name: 'OAI-SearchBot', type: 'search', re: /OAI-SearchBot/i },
  { name: 'Claude-SearchBot', type: 'search', re: /Claude-SearchBot/i },
  { name: 'Claude-User', type: 'user_fetch', re: /Claude-User/i },
  { name: 'Perplexity-User', type: 'user_fetch', re: /Perplexity-User/i },
  { name: 'ExaSearchBot', type: 'search', re: /ExaSearchBot/i },
  { name: 'ExaUser', type: 'user_fetch', re: /ExaUser/i },
  { name: 'MistralAI-User', type: 'user_fetch', re: /MistralAI-User/i },
  { name: 'DuckAssistBot', type: 'user_fetch', re: /DuckAssistBot/i },
  { name: 'Amzn-SearchBot', type: 'search', re: /Amzn-SearchBot/i },
  { name: 'GPTBot', type: 'training', re: /GPTBot/i },
  { name: 'ClaudeBot', type: 'training', re: /ClaudeBot/i },
  { name: 'PerplexityBot', type: 'search', re: /PerplexityBot/i },
  { name: 'Bytespider', type: 'training', re: /Bytespider/i },
  { name: 'Amazonbot', type: 'training', re: /Amazonbot/i },
  { name: 'Meta-ExternalAgent', type: 'training', re: /Meta-ExternalAgent/i },
];

function detectAiCrawler(ua) {
  if (!ua || !/(bot|user|spider|agent|duckassist)/i.test(ua)) return null;
  for (const rule of AI_CRAWLER_RULES) {
    if (rule.re.test(ua)) return rule;
  }
  return null;
}

export async function onRequest(context) {
  const res = await context.next();
  const url = new URL(context.request.url);

  if (!STATIC_ASSET_RE.test(url.pathname)) {
    const crawler = detectAiCrawler(context.request.headers.get('user-agent') || '');
    const token = (context.env?.AI_CRAWLER_INGEST_SECRET || context.env?.PATROL_PUSH_SECRET || '').trim();
    if (crawler && token && typeof context.waitUntil === 'function') {
      context.waitUntil(
        fetch(AI_CRAWLER_INGEST_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Crawler-Token': token,
          },
          body: JSON.stringify({
            site: 'pacebowl',
            bot: crawler.name,
            bot_type: crawler.type,
            path: url.pathname,
            status: res.status,
          }),
        }).catch(() => {})
      );
    }
  }

  return res;
}
