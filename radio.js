/* BLESS · Global Economic Radio (mc-35)
   Toutes les adresses ci-dessous ont été vérifiées le 20/12/2026 (premiers octets du son reçus, ou flux RSS lu en entier).
   Aucune n'est inventée : elles viennent de l'annuaire public radio-browser.info (flux des radios, servis par les radios
   elles-mêmes ou leur diffuseur) et de l'annuaire des podcasts d'Apple (flux RSS officiels publiés par chaque média).
   etat du direct : 'ok' = son reçu ; 'redir' = l'adresse officielle renvoie bien vers le son, serveur final non testé ;
   'annuaire' = pas testable ici, déclaré en marche par radio-browser ; 'iphone' = à confirmer sur l'iPhone.
   Les épisodes des podcasts sont lus par la recherche d'Apple (itunes.apple.com/lookup, ouverte aux apps web) ;
   le flux RSS officiel reste affiché et sert de secours. */
var RADIO = (function () {
  'use strict';
  var CATS = [
    { id: 'marches', nom: 'Marchés financiers', en: 'Financial Markets', ico: '📈' },
    { id: 'monde', nom: 'Économie mondiale et géopolitique', en: 'Global Economy & Geopolitics', ico: '🌍' },
    { id: 'maroc', nom: 'Maroc et Bourse de Casablanca', en: 'Morocco & Casablanca Stock Exchange', ico: '🇲🇦' },
    { id: 'tech', nom: 'Technologie et innovation', en: 'Technology & Innovation', ico: '💡' },
    { id: 'idees', nom: 'Idées économiques et stratégie', en: 'Economic Ideas & Strategy', ico: '🧭' }
  ];
  var LANGUES = { fr: 'Français', en: 'Anglais', ar: 'Arabe' };
  /* pages Apple Podcasts telles que l'annuaire d'Apple les donne */
  var SLUG = { 1438449989: 'ft-news-briefing', 152016440: 'wsj-whats-news', 151230264: 'economist-podcasts', 290783428: 'planet-money', 261786876: 'business-daily', 730188152: 'masters-in-business', 201853034: 'marketplace', 296237493: 'bloomberg-surveillance', 300710113: 'entendez-vous-l%C3%A9co' };
  var A = function (id) { return 'https://podcasts.apple.com/us/podcast/' + SLUG[id] + '/id' + id; };

  var SOURCES = [
    /* ---------- Marchés financiers ---------- */
    { id: 'bloomberg', nom: 'Bloomberg Radio', pays: 'États-Unis', langues: ['en'], cat: 'marches', sigle: 'B', c1: '#1a1a1a', c2: '#5b2be0',
      site: 'https://www.bloombergradio.com/',
      direct: { url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/WBBRAMAAC48.aac', format: 'AAC', etat: 'ok', titre: 'Bloomberg 1130 New York' },
      podcasts: [{ apple: 1056200096, nom: 'Odd Lots', rss: 'https://www.omnycontent.com/d/playlist/e73c998e-6e60-432f-8610-ae210140c5b1/8a94442e-5a74-4fa2-8b8d-ae27003a8d6b/982f5071-765c-403d-969d-ae27003a8d83/podcast.rss' }] },
    { id: 'cnbc', nom: 'CNBC', pays: 'États-Unis', langues: ['en'], cat: 'marches', sigle: 'CNBC', c1: '#0a3d8f', c2: '#00a3e0',
      site: 'https://www.cnbc.com/',
      sansDirect: 'Pas de flux audio en direct officiel et gratuit trouvé : on écoute ses émissions en podcast.',
      podcasts: [
        { apple: 1480890290, nom: 'Squawk Pod', rss: 'https://feeds.simplecast.com/VHAcgaw_' },
        { apple: 1612281974, nom: 'Closing Bell', rss: 'https://feeds.simplecast.com/Nh1wIaXT' }] },
    { id: 'bfm', nom: 'BFM Business', pays: 'France', langues: ['fr'], cat: 'marches', sigle: 'BFM', c1: '#0b2a5b', c2: '#1d7cf2',
      site: 'https://www.bfmtv.com/economie/',
      direct: { url: 'https://audio.bfmtv.com/bfmbusiness_128.mp3', format: 'MP3', etat: 'ok' },
      podcasts: [
        { apple: 328729492, nom: 'BFM Bourse', rss: 'https://feeds.simplecast.com/dCzX0hyl' },
        { apple: 82335643, nom: 'Good Morning Business', rss: 'https://feeds.simplecast.com/GwKPZCN1' }] },
    { id: 'ft', nom: 'Financial Times', pays: 'Royaume-Uni', langues: ['en'], cat: 'marches', sigle: 'FT', c1: '#fcd0b1', c2: '#f2a477', texte: '#33302e',
      site: A(1438449989), podcastSeul: true,
      podcasts: [
        { apple: 1438449989, nom: 'FT News Briefing', rss: 'https://feeds.acast.com/public/shows/73fe3ede-5c5c-4850-96a8-30db8dbae8bf' },
        { apple: 1691284824, nom: 'Unhedged', rss: 'https://feeds.acast.com/public/shows/6478a825654260001190a7cb' }] },
    { id: 'wsj', nom: 'The Wall Street Journal', pays: 'États-Unis', langues: ['en'], cat: 'marches', sigle: 'WSJ', c1: '#2b2b2b', c2: '#5a5a5a',
      site: A(152016440), podcastSeul: true,
      podcasts: [
        { apple: 152016440, nom: 'WSJ What’s News', rss: 'https://video-api.shdsvc.dowjones.io/api/podcasts/the%20wall%20street%20journal%20whats%20news/feed' },
        { apple: 152024419, nom: 'WSJ Your Money Briefing', rss: 'https://video-api.shdsvc.dowjones.io/api/podcasts/the%20wall%20street%20journals%20your%20money%20matters/feed' }] },

    /* ---------- Économie mondiale et géopolitique ---------- */
    { id: 'bbcws', nom: 'BBC World Service', pays: 'Royaume-Uni', langues: ['en'], cat: 'monde', sigle: 'BBC', c1: '#111', c2: '#bb1919',
      site: 'https://www.bbc.co.uk/worldserviceradio',
      direct: { url: 'https://stream.live.vc.bbcmedia.co.uk/bbc_world_service', format: 'MP3', etat: 'ok' } },
    { id: 'f24', nom: 'France 24', pays: 'France', langues: ['fr'], cat: 'monde', sigle: 'F24', c1: '#0b1f4b', c2: '#00a1de',
      site: 'https://www.france24.com/fr/',
      direct: { url: 'https://static.france24.com/live/F24_FR_LO_HLS/live_audio.m3u8', format: 'HLS', etat: 'iphone',
        note: 'Le son de la chaîne passe par un serveur non sécurisé (http) : l’iPhone peut le refuser. Dans ce cas, ouvre le site.' } },
    { id: 'rfi', nom: 'RFI', pays: 'France', langues: ['fr'], cat: 'monde', sigle: 'RFI', c1: '#c8102e', c2: '#e5404f',
      site: 'https://www.rfi.fr/',
      direct: { url: 'https://rfimonde-96k.ice.infomaniak.ch/rfimonde-96k.mp3', format: 'MP3', etat: 'ok', titre: 'RFI Monde' },
      podcasts: [{ apple: 1500234607, nom: 'Aujourd’hui l’économie', rss: 'https://apis.rfi.fr/products/get_product/rfi_getpodcast_by_nid?token_application=975d23b8-7a07-11e8-9f62-005056a90194&program.entrepriseId=WB912692-RFI-FR-20130121' }] },
    { id: 'dw', nom: 'Deutsche Welle', pays: 'Allemagne', langues: ['en'], cat: 'monde', sigle: 'DW', c1: '#05141f', c2: '#0e7bc4',
      site: 'https://www.dw.com/', podcastSeul: true,
      sansDirect: 'Pas de flux audio en direct trouvé pour DW (sa chaîne en direct est une chaîne de télévision) : on écoute ses podcasts.',
      podcasts: [{ apple: 1840373319, nom: 'The Dip (argent, pouvoir et conséquences)', rss: 'https://www.omnycontent.com/d/playlist/4bbc2710-b45c-4959-b6e6-b46b00ea378f/057324a1-4296-49b2-85a8-b4ae00d610b2/a30fa0d5-85ad-4dcf-92cb-b4ae00d610ba/podcast.rss' }] },
    { id: 'economist', nom: 'The Economist', pays: 'Royaume-Uni', langues: ['en'], cat: 'monde', sigle: 'E', c1: '#e3120b', c2: '#a50d08',
      site: A(151230264), podcastSeul: true,
      podcasts: [
        { apple: 1449631195, nom: 'The Intelligence', rss: 'https://access.acast.com/rss/d556eb54-6160-4c85-95f4-47d9f5216c49' },
        { apple: 151230264, nom: 'Economist Podcasts', rss: 'https://access.acast.com/rss/ec380acc-fe13-46a0-991f-a1e508d126f8' }] },

    /* ---------- Maroc ---------- */
    { id: 'medi1', nom: 'Medi1 Radio', pays: 'Maroc', langues: ['ar', 'fr'], cat: 'maroc', sigle: 'M1', c1: '#004b87', c2: '#e30613',
      site: 'https://www.medi1.com/',
      direct: { url: 'https://cdn.live.easybroadcast.io/live/83_medi1radio-maghreb_8s9i4bn/playlist.m3u8', format: 'HLS', etat: 'ok', titre: 'Medi1 Radio Maghreb' } },
    { id: 'aswat', nom: 'Radio Aswat', pays: 'Maroc', langues: ['fr', 'ar'], cat: 'maroc', sigle: 'Aswat', c1: '#6b1d8f', c2: '#e2007a',
      site: 'https://radioaswat.ma/',
      direct: { url: 'https://aswat.ice.infomaniak.ch/aswat-high.mp3', format: 'MP3', etat: 'ok' } },
    { id: 'atlantic', nom: 'Atlantic Radio', pays: 'Maroc', langues: ['fr'], cat: 'maroc', sigle: 'AR', c1: '#00406e', c2: '#00a0c6',
      site: 'https://atlanticradio.ma/',
      direct: { url: 'https://atlantic-sonic.nindohost.net:9300/stream', format: 'MP3', etat: 'annuaire',
        note: 'Pas testable depuis mon poste ; l’annuaire radio-browser l’a trouvé en marche le 20/12 à 5 h.' } },

    /* ---------- Technologie et innovation ---------- */
    { id: 'npr', nom: 'NPR · Planet Money', pays: 'États-Unis', langues: ['en'], cat: 'tech', sigle: 'npr', c1: '#2c3e50', c2: '#d62021',
      site: A(290783428), podcastSeul: true,
      podcasts: [
        { apple: 290783428, nom: 'Planet Money', rss: 'https://feeds.npr.org/510289/podcast.xml' },
        { apple: 1320118593, nom: 'The Indicator from Planet Money', rss: 'https://feeds.npr.org/510325/podcast.xml' }] },
    { id: 'bbcbd', nom: 'BBC Business Daily', pays: 'Royaume-Uni', langues: ['en'], cat: 'tech', sigle: 'BBC', c1: '#111', c2: '#bb1919',
      site: A(261786876), podcastSeul: true,
      podcasts: [{ apple: 261786876, nom: 'Business Daily', rss: 'https://podcasts.files.bbci.co.uk/p002vsxs.rss' }] },
    { id: 'monocle', nom: 'Monocle Radio', pays: 'Royaume-Uni', langues: ['en'], cat: 'tech', sigle: 'M24', c1: '#1b1b1b', c2: '#3c3c3c',
      site: 'https://monocle.com/radio/',
      direct: { url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/MONOCLE_24.mp3', format: 'MP3', etat: 'redir' },
      podcasts: [{ apple: 474763182, nom: 'The Globalist', rss: 'https://www.omnycontent.com/d/playlist/e6127ab7-b81e-456b-893c-a8d600215365/9c42dc1e-9f07-4f76-b8fb-ab8a0120014e/f2eddba2-287e-448b-a454-ab8a01200152/podcast.rss' }] },

    /* ---------- Idées et stratégie ---------- */
    { id: 'mib', nom: 'Bloomberg · Masters in Business', pays: 'États-Unis', langues: ['en'], cat: 'idees', sigle: 'B', c1: '#1a1a1a', c2: '#5b2be0',
      site: A(730188152), podcastSeul: true,
      podcasts: [{ apple: 730188152, nom: 'Masters in Business', rss: 'https://www.omnycontent.com/d/playlist/e73c998e-6e60-432f-8610-ae210140c5b1/4e4cd910-40a1-4619-a5f3-ae2b0012ffff/5873a3cb-298f-40bc-b71f-ae2b0013000d/podcast.rss' }] },
    { id: 'marketplace', nom: 'Marketplace', pays: 'États-Unis', langues: ['en'], cat: 'idees', sigle: 'MP', c1: '#0f4c81', c2: '#3aa0d8',
      site: A(201853034), podcastSeul: true,
      podcasts: [
        { apple: 201853034, nom: 'Marketplace', rss: 'https://feeds.publicradio.org/public_feeds/marketplace' },
        { apple: 137329814, nom: 'Marketplace Morning Report', rss: 'https://feeds.publicradio.org/public_feeds/marketplace-morning-report' }] },
    { id: 'fculture', nom: 'France Culture', pays: 'France', langues: ['fr'], cat: 'idees', sigle: 'FC', c1: '#6e2c91', c2: '#b0378f',
      site: 'https://www.radiofrance.fr/franceculture',
      direct: { url: 'https://icecast.radiofrance.fr/franceculture-hifi.aac', format: 'AAC', etat: 'ok' },
      lien: { nom: 'Entendez-vous l’éco ? (sur Apple Podcasts)', url: A(300710113),
        note: 'Radio France ne publie plus de flux RSS ouvert pour ses podcasts : l’émission s’ouvre dans Apple Podcasts.' } },
    { id: 'surveillance', nom: 'Bloomberg Surveillance', pays: 'États-Unis', langues: ['en'], cat: 'idees', sigle: 'B', c1: '#1a1a1a', c2: '#5b2be0',
      site: A(296237493), podcastSeul: true,
      podcasts: [{ apple: 296237493, nom: 'Bloomberg Surveillance', rss: 'https://www.omnycontent.com/d/playlist/e73c998e-6e60-432f-8610-ae210140c5b1/8e704079-ca57-4eac-9741-ae27003e2b7f/9739700c-72c3-4176-ae55-ae27003e2b96/podcast.rss' }] }
  ];

  /* « Recommended for Investors » : ce qui aide le plus quelqu'un qui suit la Bourse de Casablanca et les marchés. */
  var CONSEILS = [
    { src: 'medi1', type: 'direct', pourquoi: 'Infos du Maroc et du Maghreb en direct' },
    { src: 'aswat', type: 'direct', pourquoi: 'Radio marocaine, actualité nationale' },
    { src: 'bfm', type: 'direct', pourquoi: 'Bourse et entreprises en français, en direct' },
    { src: 'bloomberg', type: 'direct', pourquoi: 'Marchés mondiaux en continu' },
    { src: 'bfm', type: 'podcast', apple: 328729492, pourquoi: 'Le point Bourse de la journée' },
    { src: 'rfi', type: 'podcast', apple: 1500234607, pourquoi: 'Économie africaine et mondiale, 3 min' },
    { src: 'ft', type: 'podcast', apple: 1438449989, pourquoi: 'L’essentiel des marchés chaque matin' },
    { src: 'wsj', type: 'podcast', apple: 152016440, pourquoi: 'Les nouvelles du jour qui font bouger les cours' },
    { src: 'surveillance', type: 'podcast', apple: 296237493, pourquoi: 'Taux, Fed et actions vus par Bloomberg' },
    { src: 'marketplace', type: 'podcast', apple: 137329814, pourquoi: 'Le matin économique en 10 min' }
  ];

  function source(id) { for (var i = 0; i < SOURCES.length; i++) if (SOURCES[i].id === id) return SOURCES[i]; return null; }
  function podcast(apple) {
    for (var i = 0; i < SOURCES.length; i++) {
      var p = SOURCES[i].podcasts || [];
      for (var j = 0; j < p.length; j++) if (p[j].apple === apple) return { src: SOURCES[i], pod: p[j] };
    }
    return null;
  }
  return { CATS: CATS, LANGUES: LANGUES, SOURCES: SOURCES, CONSEILS: CONSEILS, source: source, podcast: podcast, verifie: '20/12/2026' };
})();
