// Free website builders, free hosting and free DNS names that aren't in the Public Suffix List's private
// section but work the same way: anyone can make paypal-login.weebly.com in a minute. Each customer
// name is treated as its own site, so a popular builder doesn't vouch for what its users put there.
// Picked from the hosts with the most reported phishing subdomains (2026-12-21). Hosts where real
// companies run official pages (tumblr.com, readme.io, typeform.com, app.link) don't belong here.
export const FREE_HOSTING = `
  app.github.dev
  000.pe 000webhostapp.com 16mb.com 25u.com 2waky.com 42web.io 4dq.com 4everland.app 4pu.com aba.vg
  arweave.net atwebpages.com beget.tech blogspot.ae blogspot.al blogspot.am blogspot.ba blogspot.be
  blogspot.bg blogspot.ca blogspot.ch blogspot.cl blogspot.co.at blogspot.co.id blogspot.co.il blogspot.co.ke
  blogspot.co.nz blogspot.co.uk blogspot.co.za blogspot.com.ar blogspot.com.au blogspot.com.br blogspot.com.by
  blogspot.com.co blogspot.com.cy blogspot.com.ee blogspot.com.eg blogspot.com.es blogspot.com.mt
  blogspot.com.ng blogspot.com.tr blogspot.com.uy blogspot.cz blogspot.de blogspot.dk blogspot.fi blogspot.fr
  blogspot.gr blogspot.hk blogspot.hr blogspot.hu blogspot.ie blogspot.in blogspot.is blogspot.it blogspot.jp
  blogspot.kr blogspot.li blogspot.lt blogspot.lu blogspot.md blogspot.mk blogspot.mx blogspot.my blogspot.nl
  blogspot.no blogspot.pe blogspot.pt blogspot.qa blogspot.ro blogspot.rs blogspot.ru blogspot.se blogspot.sg
  blogspot.si blogspot.sk blogspot.sn blogspot.tw blogspot.ug blogspot.vn boxmode.io brizy.site builder-
  preview.com byethost7.com c1.biz cabanova.com cloudclusters.net codeanyapp.com crabdance.com craftum.io
  created.app ct.ws cu.ma dd-dns.de ddnss.eu dns04.com dns05.com dnset.com dubya.net dumb1.com dvrlists.com
  dynamic-dns.net dyndns.dk easy.co easywp.com edgeone.app edgeone.dev epizy.com ezua.com ferozo.com
  filesusr.com flazio.com fleek.co free.nf fwh.is glitch.me godaddysites.com hostingersite.com hstn.me
  html-5.me hyperphp.com ic0.app iceiy.com ignorelist.com ihostfull.com infura-ipfs.io itemdb.com itsaol.com
  jetos.com jimdofree.com jimdosite.com jkub.com justns.ru kesug.com lflink.com lhr.life linkpc.net
  liveblog365.com m-pages.com misecure.com mmm.page moonfruit.com mooo.com mrbasic.com mrbonus.com mrslove.com
  mssg.me my03.com mybluehost.me myddns.com myddns.me mydomain.zone mystrikingly.com mytemp.website
  neocities.org netsons.org nxcli.io ocry.com onedumb.com otzo.com ourhobby.com pagedemo.co preview-domain.com
  prohoster.biz publicvm.com qhigh.com qpoe.com regruhosting.ru rf.gd royalwebhosting.net serv00.net
  serveo.net serveuser.com serveusers.com siasky.net sibpages.com sitey.me somee.com sslip.io stackstaging.com
  start.page studio.site swtest.ru temp-site.link temporary.link temporary.site tempsite.link teste.website
  tiiny.io tiiny.site tmweb.ru toh.info tripod.com turbo-gateway.com tw1.ru ubpages.com ukit.me unaux.com
  usrfiles.com w3spaces.com webcindario.com weblium.site webmo.fr webnode.page webpages.one webspace.re
  webwave.dev weebly.com weeblysite.com wikaba.com work.gd wuaze.com x10.mx x24hr.com xsph.ru xxuz.com ydns.eu
  ygto.com zapier.app zya.me zyns.com zz.com.ve zzux.com zzz.com.ua
`.trim().split(/\s+/);
