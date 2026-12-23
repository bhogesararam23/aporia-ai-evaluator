/**
 * Crawler product tokens whose vendor documentation was read, with the purpose the vendor states.
 *
 * Every entry names the page it came from and when it was read. Vendors change these pages, so an entry is a
 * dated record and not a live fact. A crawler missing here is *not checked*, never *not blocked*: Bing's page
 * did not return its crawler list when these were read, so Bing is absent rather than filled in from memory.
 */
export const CRAWLER_CATALOGUE_VERSION = 'crawler-catalogue-2026-12-23';
export const CRAWLER_CATALOGUE_CHECKED_ON = '2026-12-23';

export const CRAWLER_PURPOSES = [
  'SEARCH',
  'MODEL_TRAINING',
  'USER_REQUESTED',
  'OPEN_DATASET',
] as const;
export type CrawlerPurpose = (typeof CRAWLER_PURPOSES)[number];

export const CRAWLER_PURPOSE_LABELS: Record<CrawlerPurpose, string> = {
  SEARCH: 'Search results',
  MODEL_TRAINING: 'Model training',
  USER_REQUESTED: 'Fetches a user asked for',
  OPEN_DATASET: 'Open web dataset',
};

export interface CrawlerRecord {
  readonly token: string;
  readonly vendor: string;
  readonly purpose: CrawlerPurpose;
  readonly statedPurpose: string;
  /** What the vendor says about robots.txt, where that limits how far a rule can be relied on. */
  readonly robotsCaveat: string | null;
  readonly sourceUrl: string;
}

const OPENAI = 'https://developers.openai.com/api/docs/bots';
const ANTHROPIC =
  'https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler';
const PERPLEXITY = 'https://docs.perplexity.ai/guides/bots';
const GOOGLE =
  'https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers';
const APPLE = 'https://support.apple.com/en-us/119829';
const META = 'https://developers.facebook.com/docs/sharing/webmasters/web-crawlers/';
const AMAZON = 'https://developer.amazon.com/amazonbot';

export const CRAWLERS: readonly CrawlerRecord[] = [
  {
    token: 'Googlebot',
    vendor: 'Google',
    purpose: 'SEARCH',
    statedPurpose: 'Google Search and other Google products.',
    robotsCaveat: null,
    sourceUrl: GOOGLE,
  },
  {
    token: 'OAI-SearchBot',
    vendor: 'OpenAI',
    purpose: 'SEARCH',
    statedPurpose: 'Surfacing sites in ChatGPT search results.',
    robotsCaveat: null,
    sourceUrl: OPENAI,
  },
  {
    token: 'Claude-SearchBot',
    vendor: 'Anthropic',
    purpose: 'SEARCH',
    statedPurpose: 'Improving search result quality for Claude users.',
    robotsCaveat: null,
    sourceUrl: ANTHROPIC,
  },
  {
    token: 'PerplexityBot',
    vendor: 'Perplexity',
    purpose: 'SEARCH',
    statedPurpose: 'Surfacing and linking websites in Perplexity search results.',
    robotsCaveat: null,
    sourceUrl: PERPLEXITY,
  },
  {
    token: 'Applebot',
    vendor: 'Apple',
    purpose: 'SEARCH',
    statedPurpose: 'Search features in Spotlight, Siri and Safari.',
    robotsCaveat: null,
    sourceUrl: APPLE,
  },
  {
    token: 'Meta-WebIndexer',
    vendor: 'Meta',
    purpose: 'SEARCH',
    statedPurpose: 'Improving AI search result quality, and citing content in Meta AI products.',
    robotsCaveat: null,
    sourceUrl: META,
  },
  {
    token: 'Amzn-SearchBot',
    vendor: 'Amazon',
    purpose: 'SEARCH',
    statedPurpose: 'Search experiences in Amazon products and services.',
    robotsCaveat: null,
    sourceUrl: AMAZON,
  },
  {
    token: 'GPTBot',
    vendor: 'OpenAI',
    purpose: 'MODEL_TRAINING',
    statedPurpose: 'Training OpenAI foundation models.',
    robotsCaveat: null,
    sourceUrl: OPENAI,
  },
  {
    token: 'ClaudeBot',
    vendor: 'Anthropic',
    purpose: 'MODEL_TRAINING',
    statedPurpose: 'Collecting web content that can contribute to training Anthropic models.',
    robotsCaveat: null,
    sourceUrl: ANTHROPIC,
  },
  {
    token: 'Google-Extended',
    vendor: 'Google',
    purpose: 'MODEL_TRAINING',
    statedPurpose: 'A control token for use in Google AI models. It is not a separate crawler.',
    robotsCaveat: null,
    sourceUrl: GOOGLE,
  },
  {
    token: 'Applebot-Extended',
    vendor: 'Apple',
    purpose: 'MODEL_TRAINING',
    statedPurpose: 'A control token for training Apple foundation models. It does not crawl.',
    robotsCaveat: null,
    sourceUrl: APPLE,
  },
  {
    token: 'Meta-ExternalAgent',
    vendor: 'Meta',
    purpose: 'MODEL_TRAINING',
    statedPurpose: 'Training foundation models or improving products by indexing content.',
    robotsCaveat: null,
    sourceUrl: META,
  },
  {
    token: 'Amazonbot',
    vendor: 'Amazon',
    purpose: 'MODEL_TRAINING',
    statedPurpose: 'Improving Amazon products and services; may be used to train Amazon AI models.',
    robotsCaveat: null,
    sourceUrl: AMAZON,
  },
  {
    token: 'CCBot',
    vendor: 'Common Crawl',
    purpose: 'OPEN_DATASET',
    statedPurpose: 'Building an open repository of web crawl data that others reuse.',
    robotsCaveat: null,
    sourceUrl: 'https://commoncrawl.org/ccbot',
  },
  {
    token: 'ChatGPT-User',
    vendor: 'OpenAI',
    purpose: 'USER_REQUESTED',
    statedPurpose: 'Visiting a page because a ChatGPT user asked something.',
    robotsCaveat: 'OpenAI says robots.txt rules may not apply to these requests.',
    sourceUrl: OPENAI,
  },
  {
    token: 'Claude-User',
    vendor: 'Anthropic',
    purpose: 'USER_REQUESTED',
    statedPurpose: 'Accessing a website because a Claude user asked something.',
    robotsCaveat: null,
    sourceUrl: ANTHROPIC,
  },
  {
    token: 'Perplexity-User',
    vendor: 'Perplexity',
    purpose: 'USER_REQUESTED',
    statedPurpose: 'Supporting an action a Perplexity user took.',
    robotsCaveat: 'Perplexity says this fetcher generally ignores robots.txt rules.',
    sourceUrl: PERPLEXITY,
  },
  {
    token: 'Meta-ExternalFetcher',
    vendor: 'Meta',
    purpose: 'USER_REQUESTED',
    statedPurpose: 'Fetching an individual link a user requested.',
    robotsCaveat: 'Meta says this fetcher may bypass robots.txt rules.',
    sourceUrl: META,
  },
  {
    token: 'Amzn-User',
    vendor: 'Amazon',
    purpose: 'USER_REQUESTED',
    statedPurpose: 'Supporting an action an Amazon user took.',
    robotsCaveat: 'Amazon says it may not follow all robots.txt directives.',
    sourceUrl: AMAZON,
  },
];

export const CRAWLER_CATALOGUE_NOTE =
  'Purposes are what each vendor stated on the linked page when it was read. Crawlers not listed, including ' +
  'Bing’s, were not checked. A robots.txt rule is a request a crawler may honour; it is not access control, and ' +
  'being allowed does not mean a page is crawled, indexed or cited.';
