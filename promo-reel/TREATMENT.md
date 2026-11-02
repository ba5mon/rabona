# RABONA: "Nobody Said Vavá" (Instagram reel)

Style: **16-bit Pixel RPG**, adapted to a vertical 180×320 framebuffer scaled ×6 to 1080×1920 at 24 fps. About 26 s.
Voice: ElevenLabs, "Tom – Advertising" (an excited British sports-promo read), model eleven_v4, one continuous take. The picture is timed to its word timestamps.
Language: English. Subtitles are the game's own dialog box.

## Three candidate structures

1. **Encounter battle.** The question appears as a monster ("A WILD QUESTION APPEARS"), and the player attacks three times, with answers as moves and points as damage numbers. Clear, but it's a fight, while RABONA is about being *different from the crowd*. The rarity idea gets lost.
2. **Press Start attract mode.** A title screen plays a demo loop of the game. Faithful to the product, but the hook comes late, and it's the obvious cliché for a game ad.
3. **The crowd and the one.** A stand full of pixel fans all shout the same answer. Common answers get a scrappy tap-in, the rarer answer gets a rocket. Then one fan in gold says the name nobody else said. The whole stadium drains to grey (palette collapse) except that one fan. Silence, then a rabona flick floods the screen back to full colour: ONE IN A MILLION.

**Chosen: 3.** The game's whole rule (rarer = better) becomes visible as crowd vs. individual, and the medium's native move (palette collapse / flood with a protected colour) lands exactly on the emotional peak. The opening is the question itself, so the hook arrives in the first second. The ending echoes the opening: the same dialog box now asks the viewer.

## Logline and arc

A player faces a question the whole crowd thinks it knows. They get noticed by naming the one answer nobody else gave.

- **Setup** (0–3 s): the question types into a dialog box over a floodlit pitch.
- **Turn** (3–13 s): three answers, three shots, each rarer and better. The crowd shouting MESSI → a scrappy goal +10. One fan says HURST → a rocket +30. The gold fan says VAVÁ → grey-out, silence → rabona → colour flood, +100.
- **Ending** (13–26 s): the RABONA title slams in, then three quick rules, then the dialog box returns with the question turned on the viewer: "NAME THE ONE NOBODY ELSE WILL."

## Benchmark

- **Learn from** mid-90s console sports and RPG title sequences (attract modes, the "press start" rhythm) and modern vertical game ads that state the rule in the first two seconds.
  - Composition: one subject, centred, large.
  - Pacing: punchline on the downbeat.
  - Score: chip lead + noise drums with echo.
- **Don't take** any existing game's UI frames, fonts, characters, melodies or logos. Every sprite, frame, font glyph and note is original.

## Shot list (vertical 180×320 native px)

| # | Shot | Framing / move | Dur | Why |
|---|---|---|---|---|
| 1 | Question box types over night stadium | wide, slow integer tilt down from floodlights to pitch | ~3.0 | hook: the question is the first thing read |
| 2 | Crowd stand, 30 fans, MESSI bubbles pop row by row | medium, locked; a 1-px bob per fan | ~2.4 | "everyone said Messi", the sameness shown as a grid |
| 3 | Penalty box: striker taps a weak goal, keeper flops; "COMMON +10" in grey-lilac | full, side view, small push | ~1.6 | lowest tier = least spectacular |
| 4 | One fan stands, bubble HURST | close insert on the fan | ~1.0 | a single voice breaks the grid |
| 5 | Rocket shot, net bulges, shake 3-2-1 px; "RARE +30" in cyan | full, side view | ~1.6 | better finish for a rarer answer |
| 6 | Gold fan stands: VAVÁ? Whole frame palette-steps to grey (4 steps), only gold protected | locked wide crowd → push to gold fan | ~1.6 | native move: crowd vanishes, the individual remains |
| 7 | Silence beat, then the rabona: striker wraps leg behind, ball curls top bins; colour floods back in a Bayer dissolve wave from the ball; fireworks; "ONE IN A MILLION +100" gold | full → snap wide | ~3.0 | the peak; loudest after the only silence |
| 8 | RABONA title slams (2× pixel font, row gradient green, ink outline), ball spins above | locked, title card | ~3.0 | brand |
| 9 | Three menu rows tick in with cursor: 7 QUESTIONS / SAME FOR EVERYONE / NEW EVERY DAY | locked, menu window | ~4.2 | product facts in game-native UI |
| 10 | Dialog box returns: NAME THE ONE NOBODY ELSE WILL. ▼ then PRESS START blinks + "PLAY FREE DAILY" | wide, back to the opening stadium (bookend) | ~4.5 | echo of the opening; call to action |

Camera moves used: tilt (1), locked (2, 8, 9), push (3, 6), insert (4), shake (5), snap wide (7). Signature shot: 6→7, the grey-out and colour flood.

## Beat sheet

Locked to the voice word timings in `voice/words.json` once the take is chosen (`timeline.js` reads them). Rough plan:
0.0 question types · 3.2 "Messi?" crowd bubbles · 4.6 "Ten points" goal · 6.0 "Geoff Hurst?" · 7.4 "Thirty" rocket · 9.0 "Vavá?!" grey-out · 10.6 "One in a million" flood · 12.4 "This is Rabona" title · 16 rules · 21 "Name the one…" · 26 end.

## Cue map

132 bpm (0.4545 s per beat), 4/4. Chip score synthesized in numpy:
- **Intro** (bars 1–2): pulse arpeggio + triangle bass, hi-hat noise.
- **Answers** (bars 3–6): add kick/snare noise; each goal gets a rising 3-note jingle on its points word (common: 1 note up, rare: 3, million: full fanfare).
- **Grey-out**: arrangement drops one layer per palette step; at full grey true silence (~0.5 s) except a single heartbeat thump.
- **Flood**: full band returns a key up (+2 semitones), crash noise on the rabona contact.
- **Title / rules**: driving groove, cursor blips on each menu row on the beat.
- **End**: groove resolves on the tonic under "nobody else will", then an item-get fanfare as PRESS START appears.

## Sound design

| Section | Bed | Foley | Music |
|---|---|---|---|
| Question | distant crowd murmur (filtered noise) | text blips per character | intro arp |
| Messi | crowd chant swell (bit-crushed noise rhythm) | bubble pops, weak kick thud, keeper flop | groove |
| Hurst | crowd hush slightly | whoosh, net thump, shake rumble | groove + jingle |
| Vavá | crowd drops to nothing | bit-drop per palette step, heartbeat | layers drop → silence |
| Rabona | crowd ROAR (wide noise burst) | flick, curling whistle, net, fireworks crackle | full band, key up |
| Title / rules | crowd tail | title slam, cursor blips | groove |
| End | low murmur | dialog blips, fanfare | resolve + fanfare |

Mix: voice compressed, music ducked ~8 dB under voice, −14 LUFS, no grain (pixel style).

## Subtitle and title design

- The dialog box is the subtitle: bottom quarter of the vertical frame, layered border (ink/white/silver), dithered navy fill, an original 5×7 pixel font scaled ×2 in the framebuffer, typing at ~38 chars/s, ▼ blink when done. A small whistle-icon "portrait" stands for the commentator.
- Callouts ("COMMON +10", "RARE +30", "ONE IN A MILLION +100") are in the tier colours of the real game: common #d9d4ff, rare #3ee6ff, one in a million #ffd23f.
- Title: RABONA in the original pixel font at 4×, row gradient pitch-green, 8-neighbour ink outline, Bayer dissolve in.
- `.srt` is exported from the same cue list.
