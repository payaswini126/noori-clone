import type { Category, Schedule } from './engine.js';

export const CATEGORIES: Category[] = [
  { id: 'adult', name: 'Adult content', emoji: '🛡️', color: '#F26B5B', enabled: true },
  { id: 'gambling', name: 'Gambling & betting', emoji: '🎰', color: '#F9D65C', enabled: true },
  { id: 'dating', name: 'Dating apps', emoji: '💘', color: '#F7A8D8', enabled: true },
  { id: 'social', name: 'Social media', emoji: '📱', color: '#A99BF0', enabled: false },
  { id: 'video', name: 'Video & streaming', emoji: '🎬', color: '#6FA8F5', enabled: false },
  { id: 'gaming', name: 'Gaming', emoji: '🎮', color: '#C9F25B', enabled: false },
  { id: 'news', name: 'News & forums', emoji: '📰', color: '#BDEFD5', enabled: false },
  { id: 'shopping', name: 'Shopping', emoji: '🛍️', color: '#FFC9A8', enabled: false },
];

/** A small sample of the category database. Adult examples use the reserved .example TLD. */
export const DOMAINS: Record<string, string[]> = {
  adult: ['adult-videos.example', 'explicit-cams.example', 'nsfw-gallery.example'],
  gambling: ['bet365.com', 'stake.com', 'pokerstars.com', 'betway.com', '1xbet.com'],
  dating: ['tinder.com', 'bumble.com', 'hinge.co', 'okcupid.com'],
  social: ['instagram.com', 'facebook.com', 'tiktok.com', 'x.com', 'twitter.com', 'snapchat.com', 'reddit.com', 'threads.net', 'pinterest.com', '9gag.com'],
  video: ['youtube.com', 'netflix.com', 'twitch.tv', 'primevideo.com', 'hotstar.com', 'jiocinema.com'],
  gaming: ['roblox.com', 'epicgames.com', 'steampowered.com', 'miniclip.com', 'chess.com', 'krunker.io'],
  news: ['cnn.com', 'bbc.com', 'ndtv.com', 'news.ycombinator.com', 'theguardian.com'],
  shopping: ['amazon.in', 'flipkart.com', 'myntra.com', 'meesho.com', 'ajio.com'],
};

/** Domains that are deliberately uncategorised (work, study, utilities). */
export const NEUTRAL = ['wikipedia.org', 'github.com', 'khanacademy.org', 'google.com', 'notion.so', 'classroom.google.com', 'stackoverflow.com', 'bing.com', 'duckduckgo.com', 'figma.com'];

export const SCHEDULES: Omit<Schedule, 'id'>[] = [
  { name: 'Deep work', days: [1, 2, 3, 4, 5], start: '09:30', end: '13:00', categories: ['social', 'video', 'news'], enabled: true },
  { name: 'Wind-down', days: [0, 1, 2, 3, 4, 5, 6], start: '23:00', end: '06:00', categories: ['social', 'video', 'gaming'], enabled: true },
  { name: 'Exam Saturday', days: [6], start: '10:00', end: '16:00', categories: ['gaming', 'shopping'], enabled: false },
];

export const RULES = [
  { type: 'block' as const, domain: '9gag.com' },
  { type: 'block' as const, domain: 'shorts-feed.example' },
  { type: 'allow' as const, domain: 'khanacademy.org' },
  { type: 'allow' as const, domain: 'classroom.google.com' },
];

export const DEVICES = [
  { name: "Riya's iPhone", platform: 'iOS', dnsId: 'rx7k2p', protected: true },
  { name: 'Study laptop', platform: 'Windows', dnsId: 'q4m9tz', protected: true },
  { name: 'Family iPad', platform: 'iPadOS', dnsId: 'b2n8wd', protected: true },
  { name: 'MacBook Air', platform: 'macOS', dnsId: 'h6c3ve', protected: true },
  { name: 'Pixel tablet', platform: 'Android', dnsId: 'u9f1sa', protected: true },
];

/** Relative traffic weights for the synthetic query log. */
export const TRAFFIC: [string, number][] = [
  ['google.com', 30], ['wikipedia.org', 8], ['github.com', 10], ['notion.so', 6], ['stackoverflow.com', 6], ['khanacademy.org', 5],
  ['instagram.com', 22], ['reddit.com', 12], ['x.com', 8], ['tiktok.com', 9], ['snapchat.com', 5], ['9gag.com', 3],
  ['youtube.com', 20], ['netflix.com', 6], ['twitch.tv', 4], ['hotstar.com', 4],
  ['roblox.com', 5], ['chess.com', 4], ['steampowered.com', 2],
  ['ndtv.com', 4], ['news.ycombinator.com', 5], ['bbc.com', 3],
  ['amazon.in', 7], ['flipkart.com', 5], ['myntra.com', 3],
  ['bet365.com', 2], ['stake.com', 1], ['tinder.com', 2], ['adult-videos.example', 2], ['classroom.google.com', 4], ['figma.com', 3],
];
