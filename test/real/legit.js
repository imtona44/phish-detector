// Real sites that must never raise an alarm. Login pages first: that's where a false alarm hurts most.
export const LEGIT = [
  // Global logins
  'https://www.paypal.com/signin', 'https://accounts.google.com/', 'https://login.microsoftonline.com/', 'https://login.live.com/',
  'https://www.facebook.com/login', 'https://www.instagram.com/accounts/login/', 'https://www.netflix.com/login', 'https://github.com/login',
  'https://www.linkedin.com/login', 'https://x.com/i/flow/login', 'https://www.roblox.com/login', 'https://discord.com/login',
  'https://store.steampowered.com/login/', 'https://www.dropbox.com/login', 'https://www.amazon.com/', 'https://www.ebay.com/',
  'https://www.apple.com/', 'https://www.spotify.com/', 'https://www.coinbase.com/signin', 'https://www.binance.com/en/login',
  // Brand sites in other countries (the ownership-proof list)
  'https://www.airbnb.ch/', 'https://www.amazon.sa/', 'https://www.google.com.sa/', 'https://www.google.com.ph/', 'https://www.hsbc.com.hk/',
  // Saudi Arabia
  'https://www.absher.sa/', 'https://www.alrajhibank.com.sa/', 'https://www.alahli.com/', 'https://www.stc.com.sa/', 'https://www.moi.gov.sa/',
  // Philippines
  'https://www.gcash.com/', 'https://www.maya.ph/', 'https://www.bdo.com.ph/', 'https://www.bpi.com.ph/', 'https://www.sss.gov.ph/',
  'https://shopee.ph/', 'https://www.lazada.com.ph/',
  // Smaller sites with logins, names near a brand, and government sites on gov.xx
  'https://news.ycombinator.com/login', 'https://lobste.rs/login', 'https://www.mobile.de/', 'https://cash.app/', 'https://www.gov.je/',
  // Addresses that contain a brand name for an honest reason
  'https://github.gatech.edu/', 'https://visa.visitsaudi.com/', 'https://visa.vfsglobal.com/', 'https://zoom.us/signin',
  // Shops and logins that show other companies' names
  'https://www.shopify.com/login', 'https://wordpress.com/log-in', 'https://account.proton.me/login', 'https://gitlab.com/users/sign_in',
  'https://www.etsy.com/', 'https://stackoverflow.com/users/login', 'https://www.kraken.com/', 'https://www.jarir.com/', 'https://www.noon.com/',
  'https://www.gov.uk/', 'https://en.wikipedia.org/wiki/Phishing', 'https://www.weebly.com/', 'https://pages.github.com/',
];
