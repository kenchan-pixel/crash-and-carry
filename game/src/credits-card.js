// Credits card: engine and typeface licences.

const CREDITS = [
  ['THREE.JS', '3D ENGINE, MIT LICENSE'],
  ['BOWLBY ONE', 'SIL OPEN FONT LICENSE 1.1'],
  ['BARLOW CONDENSED', 'SIL OPEN FONT LICENSE 1.1'],
  ['IBM PLEX MONO', 'SIL OPEN FONT LICENSE 1.1'],
  ['SOUND AND MUSIC', 'SYNTHESISED LIVE, NO SAMPLES'],
];

export const creditsCard = {
  title: 'CREDITS',
  html: () => CREDITS.map(([what, licence]) => `<div class="setting-row"><b>${what}</b><span>${licence}</span></div>`).join(''),
};
