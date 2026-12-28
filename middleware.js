import { next, rewrite } from '@vercel/functions';

const BOT_UA_RE =
  /(WhatsApp|facebookexternalhit|Facebot|TelegramBot|Twitterbot|Discordbot|Slackbot|LinkedInBot|Applebot|Pinterest|SkypeUriPreview|Viber|Googlebot|Google-InspectionTool|Google-Extended|Storebot-Google|Bingbot|Slurp|DuckDuckBot|Baiduspider|YandexBot|OAI-SearchBot|GPTBot|ChatGPT-User|PerplexityBot|Perplexity-User|ClaudeBot|Claude-Web|anthropic-ai|Bytespider|Meta-ExternalAgent)/i;

export const config = {
  matcher: '/',
};

export default function middleware(request) {
  const ua = request.headers.get('user-agent') || '';
  if (BOT_UA_RE.test(ua)) {
    return rewrite(new URL('/api/og?home=1', request.url));
  }
  return next();
}
