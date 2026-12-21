// Philippines: e-wallets, banks, government agencies, shopping and delivery that scams copy.
// Format is described in README.md.

export default {
  // E-wallets
  gcash: { name: 'GCash', domains: ['gcash.com'] },
  // Key is "paymaya", not "maya": "maya" is a common word and name, so it would cause false alarms.
  paymaya: { name: 'Maya', caseSensitiveName: true, aliases: ['PayMaya'], domains: ['maya.ph', 'paymaya.com'] },

  // Banks
  bdo: { name: 'BDO', domains: ['bdo.com.ph'], unrelated: ['bdo.com', 'bdo.global', 'bdo.co.uk', 'bdo.ca', 'bdo.com.au', 'bdo.de', 'bdo.nl', 'bdo.ch', 'bdo.dk', 'bdo.fr', 'bdo.in', 'bdo.ru'] },
  bpi: { name: 'BPI', domains: ['bpi.com.ph'] },
  metrobank: { name: 'Metrobank', unrelated: ['metrobank.plc.uk'], domains: ['metrobank.com.ph'] },
  landbank: { name: 'Landbank', ordinaryWord: true, caseSensitiveName: true, unrelated: ['landbank.com.tw'], domains: ['landbank.com'] },
  unionbank: { name: 'UnionBank', unrelated: ['unionbank.com', 'unionbank.al'], domains: ['unionbankph.com'] },
  securitybank: { name: 'Security Bank', ordinaryWord: true, caseSensitiveName: true, domains: ['securitybank.com'] },
  pnb: { name: 'PNB', aliases: ['Philippine National Bank'], domains: ['pnb.com.ph'] },

  // Government
  sss: { name: 'SSS', caseSensitiveName: true, aliases: ['Social Security System'], domains: ['sss.gov.ph'] },
  pagibig: { name: 'Pag-IBIG', domains: ['pagibigfund.gov.ph'] },
  philhealth: { name: 'PhilHealth', domains: ['philhealth.gov.ph'] },
  bir: { name: 'BIR', caseSensitiveName: true, aliases: ['Bureau of Internal Revenue'], domains: ['bir.gov.ph'] },
  lto: { name: 'LTO', caseSensitiveName: true, aliases: ['Land Transportation Office'], domains: ['lto.gov.ph'] },

  // Shopping and delivery
  shopee: { name: 'Shopee', caseSensitiveName: true, typos: false, countrySites: true, domains: ['shopee.ph', 'shopee.sg', 'shopee.com.my', 'shopee.co.id', 'shopee.co.th', 'shopee.vn', 'shopee.tw', 'shopee.com.br', 'shopee.com.mx', 'shopee.com.co', 'shopee.cl'] },
  lazada: { name: 'Lazada', countrySites: true, unrelated: ['lapada.org'], domains: ['lazada.com.ph'] },
  lbc: { name: 'LBC Express', typos: false, aliases: ['LBC'], domains: ['lbcexpress.com'] },
};
