// Global brands most often copied by phishing sites. Format is described in brands/README.md.
// Sources: most-impersonated-brand reports (OpenPhish, PhishTank, vendor reports).

export default {
  // Tech and email
  microsoft: { name: 'Microsoft', countrySites: true, domains: ['microsoft.com', 'microsoftonline.com', 'live.com', 'outlook.com', 'office.com', 'office365.com', 'microsoft365.com', 'msn.com', 'bing.com', 'skype.com', 'xbox.com', 'azure.com', 'microsoft.us', 'microsoftonline.us', 'office365.us'] },
  google: { name: 'Google', countrySites: true, domains: ['google.com', 'gmail.com', 'youtube.com'] },
  apple: { name: 'Apple', countrySites: true, domains: ['apple.com', 'icloud.com', 'apple.co', 'apple.news'] },
  yahoo: { name: 'Yahoo', countrySites: true, domains: ['yahoo.com', 'yahoo.net', 'yahoo.cloud'] },
  adobe: { name: 'Adobe', countrySites: true, domains: ['adobe.com', 'adobe.io', 'adobe.net'] },
  dropbox: { name: 'Dropbox', domains: ['dropbox.com'] },
  docusign: { name: 'DocuSign', domains: ['docusign.com', 'docusign.net'] },
  zoom: { name: 'Zoom', domains: ['zoom.us', 'zoom.com'] },
  slack: { name: 'Slack', countrySites: true, domains: ['slack.com'] },
  github: { name: 'GitHub', countrySites: true, domains: ['github.com', 'github.blog'] },

  // Social and messaging
  facebook: { name: 'Facebook', countrySites: true, domains: ['facebook.com', 'fb.com', 'messenger.com', 'meta.com', 'facebook.net'] },
  instagram: { name: 'Instagram', domains: ['instagram.com'] },
  whatsapp: { name: 'WhatsApp', domains: ['whatsapp.com', 'whatsapp.net'] },
  twitter: { name: 'Twitter', domains: ['twitter.com', 'x.com'] },
  linkedin: { name: 'LinkedIn', domains: ['linkedin.com'] },
  tiktok: { name: 'TikTok', domains: ['tiktok.com', 'tiktokv.com', 'tiktokv.us', 'tiktokv.eu', 'tiktokw.us', 'tiktokw.eu'] },
  snapchat: { name: 'Snapchat', domains: ['snapchat.com'] },
  discord: { name: 'Discord', countrySites: true, domains: ['discord.com', 'discord.gg', 'discordapp.com', 'discordapp.net', 'discord.media'] },
  telegram: { name: 'Telegram', typos: false, domains: ['telegram.org', 't.me', 'telegram.me', 'telegra.ph'] },

  // Shopping, streaming, gaming
  amazon: { name: 'Amazon', countrySites: true, domains: ['amazon.com', 'amazon.co.uk', 'amazon.de', 'amazon.fr', 'amazon.it', 'amazon.es', 'amazon.ca', 'amazon.co.jp', 'amazon.in', 'amazon.com.au', 'amazon.com.br'] },
  ebay: { name: 'eBay', countrySites: true, domains: ['ebay.com', 'ebay.co.uk', 'ebay.de'] },
  walmart: { name: 'Walmart', countrySites: true, domains: ['walmart.com', 'wal-mart.com'] },
  netflix: { name: 'Netflix', domains: ['netflix.com', 'netflix.net'] },
  spotify: { name: 'Spotify', countrySites: true, domains: ['spotify.com', 'spotify.net', 'spotify.dev'] },
  steam: { name: 'Steam', domains: ['steampowered.com', 'steamcommunity.com'] },
  roblox: { name: 'Roblox', domains: ['roblox.com'] },
  epicgames: { name: 'Epic Games', domains: ['epicgames.com', 'epicgames.dev'] },
  booking: { name: 'Booking.com', countrySites: true, typos: false, domains: ['booking.com'] },
  airbnb: { name: 'Airbnb', countrySites: true, domains: ['airbnb.com'] },

  // Delivery
  dhl: { name: 'DHL', countrySites: true, domains: ['dhl.com', 'dhl.de'] },
  fedex: { name: 'FedEx', domains: ['fedex.com'] },
  usps: { name: 'USPS', domains: ['usps.com'] },

  // Banks and payments
  paypal: { name: 'PayPal', countrySites: true, domains: ['paypal.com', 'paypal.me'] },
  chase: { name: 'Chase', domains: ['chase.com'] },
  wellsfargo: { name: 'Wells Fargo', domains: ['wellsfargo.com'] },
  bankofamerica: { name: 'Bank of America', domains: ['bankofamerica.com'] },
  citi: { name: 'Citi', domains: ['citi.com', 'citibank.com'] },
  capitalone: { name: 'Capital One', domains: ['capitalone.com'] },
  americanexpress: { name: 'American Express', countrySites: true, domains: ['americanexpress.com'] },
  hsbc: { name: 'HSBC', countrySites: true, domains: ['hsbc.com', 'hsbc.co.uk'] },
  visa: { name: 'Visa', domains: ['visa.com'] },
  mastercard: { name: 'Mastercard', countrySites: true, domains: ['mastercard.com'] },
  stripe: { name: 'Stripe', countrySites: true, typos: false, domains: ['stripe.com', 'stripe.network'] },

  // Crypto
  coinbase: { name: 'Coinbase', domains: ['coinbase.com'] },
  binance: { name: 'Binance', countrySites: true, typos: false, domains: ['binance.com', 'binance.info'] },
  kraken: { name: 'Kraken', countrySites: true, domains: ['kraken.com'] },
  metamask: { name: 'MetaMask', domains: ['metamask.io'] },
};
