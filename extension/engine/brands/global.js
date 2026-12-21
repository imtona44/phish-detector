// Global brands most often copied by phishing sites. Format is described in README.md.
// Sources: most-impersonated-brand reports (OpenPhish, PhishTank, vendor reports).

export default {
  // Tech and email
  microsoft: { name: 'Microsoft', commonSubdomain: true, domains: ['microsoft.com', 'microsoftonline.com', 'live.com', 'outlook.com', 'office.com', 'office365.com', 'microsoft365.com', 'msn.com', 'bing.com', 'skype.com', 'xbox.com', 'azure.com', 'microsoft.us', 'microsoftonline.us', 'office365.us', 'microsoft.de', 'microsoft.cn', 'microsoft.co.il', 'microsoft.design', 'microsoftonline.de', 'office365.de', 'office365.net', 'microsoft.net', 'microsoft.ai', 'microsoft.io', 'microsoft.cloud'] },
  google: { name: 'Google', commonSubdomain: true, countrySites: true, domains: ['google.com', 'gmail.com', 'youtube.com', 'google.dev', 'google.ai'] },
  apple: { name: 'Apple', commonSubdomain: true, ordinaryWord: true, caseSensitiveName: true, countrySites: true, domains: ['apple.com', 'icloud.com', 'apple.co', 'apple.news'] },
  yahoo: { name: 'Yahoo', countrySites: true, domains: ['yahoo.com', 'yahoo.net', 'yahoo.cloud', 'yahoo.co.jp', 'yahoo.ne.jp'] },
  adobe: { name: 'Adobe', commonSubdomain: true, domains: ['adobe.com', 'adobe.io', 'adobe.net', 'adobe.fr', 'adobe.es', 'adobe.it', 'adobe.co.uk'] },
  dropbox: { name: 'Dropbox', commonSubdomain: true, domains: ['dropbox.com', 'dropbox.tech', 'dropbox.jobs'] },
  docusign: { name: 'DocuSign', commonSubdomain: true, domains: ['docusign.com', 'docusign.net'] },
  zoom: { name: 'Zoom', commonSubdomain: true, ordinaryWord: true, caseSensitiveName: true, domains: ['zoom.us', 'zoom.com', 'zoom.com.cn'] },
  slack: { name: 'Slack', commonSubdomain: true, ordinaryWord: true, caseSensitiveName: true, domains: ['slack.com', 'slack.engineering', 'slack.help', 'slack.dev'] },
  github: { name: 'GitHub', commonSubdomain: true, unrelated: ['github.dev', 'uithub.com', 'ithub.ru'], domains: ['github.com', 'github.blog', 'github.community', 'github.careers', 'github.net', 'github.org'] },

  // Social and messaging
  facebook: { name: 'Facebook', excludeWords: ['messenger'], domains: ['facebook.com', 'fb.com', 'messenger.com', 'meta.com', 'facebook.net', 'facebook.design', 'facebook.fr', 'facebook.nl', 'facebook.it', 'facebook.es', 'facebook.se', 'facebook.pl', 'facebook.us', 'facebook.co', 'facebook.com.es'] },
  instagram: { name: 'Instagram', domains: ['instagram.com'] },
  whatsapp: { name: 'WhatsApp', domains: ['whatsapp.com', 'whatsapp.net'] },
  twitter: { name: 'Twitter', domains: ['twitter.com', 'x.com'] },
  linkedin: { name: 'LinkedIn', domains: ['linkedin.com'] },
  tiktok: { name: 'TikTok', domains: ['tiktok.com', 'tiktokv.com', 'tiktokv.us', 'tiktokv.eu', 'tiktokw.us', 'tiktokw.eu', 'tiktok.shop'] },
  snapchat: { name: 'Snapchat', domains: ['snapchat.com'] },
  discord: { name: 'Discord', commonSubdomain: true, ordinaryWord: true, caseSensitiveName: true, domains: ['discord.com', 'discord.gg', 'discordapp.com', 'discordapp.net', 'discord.media', 'discord.gift', 'discord.gifts', 'discord.new', 'discord.dev', 'discord.design'] },
  telegram: { name: 'Telegram', commonSubdomain: true, ordinaryWord: true, caseSensitiveName: true, typos: false, domains: ['telegram.org', 't.me', 'telegram.me', 'telegra.ph'] },

  // Shopping, streaming, gaming
  amazon: { name: 'Amazon', countrySites: true, unrelated: ['amaron.com', 'amazone.de', 'amazone.net'], domains: ['amazon.com', 'amazon.co.uk', 'amazon.de', 'amazon.fr', 'amazon.it', 'amazon.es', 'amazon.ca', 'amazon.co.jp', 'amazon.in', 'amazon.com.au', 'amazon.com.br', 'amazon.com.mx', 'amazon.com.tr', 'amazon.com.be', 'amazon.nl', 'amazon.pl', 'amazon.se', 'amazon.ie', 'amazon.ae', 'amazon.sa', 'amazon.eg', 'amazon.sg', 'amazon.co.za', 'amazon.jobs', 'amazon.science', 'amazon.dev'] },
  ebay: { name: 'eBay', countrySites: true, domains: ['ebay.com', 'ebay.co.uk', 'ebay.de', 'ebay.co.jp'] },
  walmart: { name: 'Walmart', countrySites: true, unrelated: ['wallart.com'], domains: ['walmart.com', 'wal-mart.com', 'walmart.ca', 'walmart.com.mx', 'walmart.co.cr', 'walmart.org'] },
  netflix: { name: 'Netflix', domains: ['netflix.com', 'netflix.net', 'netflix.shop'] },
  spotify: { name: 'Spotify', domains: ['spotify.com', 'spotify.net', 'spotify.dev', 'spotify.design', 'spotify.link'] },
  steam: { name: 'Steam', commonSubdomain: true, ordinaryWord: true, caseSensitiveName: true, unrelated: ['steam.com'], domains: ['steampowered.com', 'steamcommunity.com'] },
  roblox: { name: 'Roblox', domains: ['roblox.com'] },
  epicgames: { name: 'Epic Games', caseSensitiveName: true, domains: ['epicgames.com', 'epicgames.dev'] },
  booking: { name: 'Booking.com', genericTrade: true, commonSubdomain: true, ordinaryWord: true, caseSensitiveName: true, countrySites: true, typos: false, domains: ['booking.com', 'booking.cn'] },
  airbnb: { name: 'Airbnb', countrySites: true, unrelated: ['fairbnb.coop'], domains: ['airbnb.com', 'airbnb.io', 'airbnb.design', 'airbnb.tech'] },

  // Delivery
  dhl: { name: 'DHL', countrySites: true, domains: ['dhl.com', 'dhl.de', 'dhl.es', 'dhl.co.uk', 'dhl.ru', 'dhl.com.pl', 'dhl.fr', 'dhl.it'] },
  fedex: { name: 'FedEx', domains: ['fedex.com'] },
  usps: { name: 'USPS', domains: ['usps.com'] },

  // Banks and payments
  paypal: { name: 'PayPal', domains: ['paypal.com', 'paypal.me', 'paypal.de', 'paypal.fr', 'paypal.es', 'paypal.it', 'paypal.co.uk', 'paypal.com.au', 'paypal.cn'] },
  chase: { name: 'Chase', ordinaryWord: true, caseSensitiveName: true, domains: ['chase.com'] },
  wellsfargo: { name: 'Wells Fargo', domains: ['wellsfargo.com'] },
  bankofamerica: { name: 'Bank of America', domains: ['bankofamerica.com'] },
  citi: { name: 'Citi', caseSensitiveName: true, unrelated: ['citicbank.com', 'citicbank.citic'], domains: ['citi.com', 'citibank.com', 'citibank.co.in', 'citibank.com.br', 'citibank.ru'] },
  capitalone: { name: 'Capital One', caseSensitiveName: true, unrelated: ['capitaline.com'], domains: ['capitalone.com'] },
  americanexpress: { name: 'American Express', unrelated: ['americanexpress.co.il'], domains: ['americanexpress.com', 'americanexpress.co.in'] },
  hsbc: { name: 'HSBC', countrySites: true, domains: ['hsbc.com', 'hsbc.co.uk', 'hsbc.us', 'hsbc.com.cn', 'hsbc.de', 'hsbc.fr', 'hsbc.com.br', 'hsbc.ca', 'hsbc.com.tr'] },
  visa: { name: 'Visa', genericTrade: true, commonSubdomain: true, ordinaryWord: true, caseSensitiveName: true, domains: ['visa.com', 'visa.ca', 'visa.co.uk', 'visa.de', 'visa.fr', 'visa.es', 'visa.com.hk', 'visa.com.sg', 'visa.co.jp', 'visa.com.au', 'visa.com.br', 'visa.com.mx', 'visa.com.ar', 'visa.com.co', 'visa.co.in', 'visa.com.tw', 'visa.cn', 'visa.pl'] },
  mastercard: { name: 'Mastercard', caseSensitiveName: true, domains: ['mastercard.com', 'mastercard.com.au', 'mastercard.co.uk', 'mastercard.co.jp', 'mastercard.com.br', 'mastercard.pl', 'mastercard.ua', 'mastercard.rs', 'mastercard.co.in'] },
  stripe: { name: 'Stripe', commonSubdomain: true, ordinaryWord: true, caseSensitiveName: true, typos: false, domains: ['stripe.com', 'stripe.network', 'stripe.dev', 'stripe.press'] },

  // Crypto
  coinbase: { name: 'Coinbase', domains: ['coinbase.com'] },
  binance: { name: 'Binance', typos: false, domains: ['binance.com', 'binance.info', 'binance.me', 'binance.tr', 'binance.th', 'binance.us', 'binance.org', 'binance.vision', 'binance.cloud'] },
  kraken: { name: 'Kraken', ordinaryWord: true, caseSensitiveName: true, unrelated: ['kraken.io', 'kraken.tech', 'kraken.pl', 'krakend.io', 'kaken.co.jp'], domains: ['kraken.com'] },
  metamask: { name: 'MetaMask', domains: ['metamask.io'] },
};
