// Single source of truth for timing. Voice take A (ElevenLabs, eleven_v4) is placed at VO_AT, with a
// silence of GAP seconds inserted at VO_CUT (voice time) for the grey-out. vt(v) maps voice time to film time.
export const VO_AT = 0.3, VO_CUT = 10.88, GAP = 0.9;
export const vt = v => v + VO_AT + (v >= VO_CUT ? GAP : 0);
export const DUR = 28.6;

// Scene boundaries (film seconds).
export const SC = {
  stadium: 0, crowd1: 3.6, common: 5.3, crowd2: 6.9, rare: 8.0, crowd3: 10.0,
  rabona: 12.2, title: 15.45, menu: 20.3, end: 23.6,
};

// Key hits.
export const HIT = {
  messi: vt(3.38),            // first MESSI bubble
  commonKick: 5.55, commonNet: 5.8, commonCall: 5.8,
  hurst: vt(6.76),
  rareKick: 8.55, rareNet: 8.72, rareCall: 8.72,
  vava: vt(9.95),
  grey: [10.75, 10.95, 11.15, 11.35],
  pushIn: [11.0, 11.4],
  rabonaKick: vt(11.82),      // on "Vavá!"
  rabonaNet: vt(11.82) + 0.45,
  million: vt(11.82) + 0.45,
  slam: vt(14.72),            // "Rabona"
  rows: [vt(19.28), vt(20.4), vt(21.58)],
  press: 25.0,
};

// Dialog-box subtitles (also exported to .srt).
export const CUES = [
  { t0: 0.3, t1: 3.55, text: 'Name a player who scored in a World Cup final.' },
  { t0: 3.62, t1: 6.85, text: 'Messi? Everyone said Messi. Ten points.' },
  { t0: 6.92, t1: 9.98, text: 'Geoff Hurst? Now that\'s rare. Thirty.' },
  { t0: 10.1, t1: 12.15, text: 'Vavá?!' },
  { t0: 12.2, t1: 15.2, text: 'Nobody said Vavá! One in a million!' },
  { t0: 15.3, t1: 20.25, text: 'This is Rabona. The daily football quiz where the rarest right answer wins.' },
  { t0: 20.35, t1: 23.55, text: 'Seven questions. Same for everyone. Every day.' },
  { t0: 23.65, t1: 28.6, text: 'Name the one nobody else will.' },
];
