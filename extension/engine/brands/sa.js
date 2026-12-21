// Saudi Arabia: government services, banks, telecom and delivery that scams copy.
// Format is described in README.md.

export default {
  // Government
  absher: { name: 'Absher', aliases: ['أبشر'], domains: ['absher.sa', 'moi.gov.sa'] },
  gosi: { name: 'GOSI', domains: ['gosi.gov.sa'] },
  zatca: { name: 'ZATCA', domains: ['zatca.gov.sa'] },
  qiwa: { name: 'Qiwa', domains: ['qiwa.sa'] },
  najiz: { name: 'Najiz', aliases: ['ناجز'], domains: ['najiz.sa'] },

  // Banks and payments
  alrajhi: { name: 'Al Rajhi Bank', aliases: ['Al Rajhi', 'الراجحي'], domains: ['alrajhibank.com.sa'] },
  alahli: { name: 'SNB', aliases: ['AlAhli', 'Saudi National Bank', 'البنك الأهلي'], domains: ['alahli.com'] },
  riyadbank: { name: 'Riyad Bank', aliases: ['بنك الرياض'], domains: ['riyadbank.com'] },
  alinma: { name: 'Alinma Bank', typos: false, aliases: ['Alinma', 'مصرف الإنماء'], domains: ['alinma.com'] },
  alfransi: { name: 'Banque Saudi Fransi', domains: ['alfransi.com.sa'] },

  // Telecom
  stc: { name: 'stc', domains: ['stc.com.sa'] },
  mobily: { name: 'Mobily', typos: false, aliases: ['موبايلي'], domains: ['mobily.com.sa'] },

  // Delivery (fake "your parcel is held" messages are common)
  splonline: { name: 'Saudi Post', typos: false, aliases: ['SPL', 'سبل'], domains: ['splonline.com.sa'] },
  aramex: { name: 'Aramex', countrySites: true, domains: ['aramex.com', 'aramex.com.au', 'aramex.co.za', 'aramex.co.nz'] },
  smsa: { name: 'SMSA Express', aliases: ['SMSA'], domains: ['smsaexpress.com'] },
};
