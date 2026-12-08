/* Front Row Showcase: shared sample show + player, used by the three design mockups.
   The lines are original placeholders written for the mockup, not from any transcript.
   A skin page defines window.SKIN = { segment(seg,i), line(line,seg), clear(), laugh(kind), ask(q,seg) -> Promise<string>, progress(p,t), end(), start() }. */

const SHOW = {
  title: "The Front Row Showcase",
  theme: "Weddings",
  week: "Week of 7 Dec",
  length: "6 min",
  segments: [
    { id: "host1", who: "wit", name: "Smart Alec", role: "Your host", lines: [
      { t: "Good evening, front row. Phones on silent, opinions on loud." },
      { t: "This week's theme is weddings." },
      { t: "The only event where you spend forty lakh so six hundred people can complain about the paneer.", punch: true, react: "big" },
      { t: "Our first act diagnoses strangers for fun. Please welcome Dr. House." },
    ]},
    { id: "house", who: "house", name: "Dr. House", role: "Act 1", lines: [
      { t: "Weddings. Let's do a differential." },
      { t: "Patient plans a single day for two years, cries at the venue, and remembers none of it." },
      { t: "That's not love. That's a hostage situation with a DJ.", punch: true, react: "big" },
      { t: "The groom says it's the happiest day of his life." },
      { t: "He said that about three IPL finals. Everybody lies.", punch: true, react: "mid" },
    ]},
    { id: "checkmate", who: "checkmate", name: "Checkmate", role: "Act 2", lines: [
      { t: "I like weddings." },
      { t: "…" , beat: true },
      { t: "Mostly when they're someone else's.", punch: true, react: "mid" },
      { t: "Arranged marriage is chess where both families play," },
      { t: "and the two pieces on the board aren't allowed to move.", punch: true, react: "big" },
    ]},
    { id: "nofilter", who: "nofilter", name: "No Filter", role: "Act 3 · crowdwork", lines: [
      { t: "Okay. Front row. Yes, you." },
      { ask: "What do you do for work?", placeholder: "e.g. product manager" },
      { reply: (a) => `A ${a}. On a weeknight. At a wedding-themed comedy show. Alone.` },
      { reply: (a) => `The ${a} thing is going great, then.`, punch: true, react: "big" },
    ]},
    { id: "corporate", who: "corporate", name: "Out of Office", role: "Act 4", lines: [
      { t: "Wedding invites now come with a save-the-date, a save-the-sangeet and a save-the-mehendi." },
      { t: "That's not an invitation. That's a sprint plan.", punch: true, react: "mid" },
      { t: "The RSVP asks, 'Will you attend?'" },
      { t: "In my company, 'maybe' means yes, but late, and only for lunch.", punch: true, react: "big" },
    ]},
    { id: "host2", who: "wit", name: "Smart Alec", role: "Closing", lines: [
      { t: "That's our show." },
      { reply: (a) => `Big hand for our ${a} in the front row. Very brave. Very single.`, punch: true, react: "big" },
      { t: "And go easy on the paneer. Good night!" },
    ]},
  ],
};

const Player = (() => {
  const WPM = 132;
  let speed = 1, paused = false, skip = false, answer = "", elapsed = 0, running = false;
  const est = SHOW.segments.reduce((s, g) => s + g.lines.length * 3.2, 0); // rough seconds for the sample

  const words = (s) => s.split(/\s+/).length;
  async function wait(ms) {
    let left = ms;
    while (left > 0) {
      await new Promise((r) => setTimeout(r, 50));
      if (skip) return;
      if (!paused) { left -= 50 * speed; elapsed += 0.05 * speed; SKIN.progress?.(Math.min(1, elapsed / est), elapsed); }
    }
  }

  async function run() {
    running = true; elapsed = 0; answer = "";
    SKIN.start?.();
    for (let i = 0; i < SHOW.segments.length; i++) {
      const seg = SHOW.segments[i];
      skip = false;
      SKIN.clear?.();
      await SKIN.segment(seg, i);
      await wait(1600);
      for (const ln of seg.lines) {
        if (skip) break;
        if (ln.ask) {
          answer = (await SKIN.ask(ln.ask, seg, ln.placeholder)) || "mystery job";
          answer = answer.trim().replace(/^(i am|i'm|im)\s+(an?\s+)?/i, "").replace(/^(an?)\s+/i, "").replace(/[.!]+$/, "").slice(0, 40).toLowerCase();
          continue;
        }
        const text = ln.reply ? ln.reply(answer || "mystery job") : ln.t;
        const line = { ...ln, text };
        if (ln.punch) await wait(650);        // the beat before a punchline
        SKIN.line(line, seg);
        await wait(Math.max(1500, (words(text) / WPM) * 60000));
        if (ln.punch) { SKIN.laugh?.(ln.react || "mid"); await wait(ln.react === "big" ? 1900 : 1300); }
        if (ln.beat) await wait(500);
      }
    }
    running = false;
    SKIN.end?.();
  }

  return {
    start: () => { if (!running) run(); },
    toggle: () => (paused = !paused),
    isPaused: () => paused,
    speed: () => (speed = speed === 1 ? 2 : 1),
    skip: () => (skip = true),
    restart: () => location.reload(),
  };
})();

// Keyboard: space = pause, → = skip act, L = laugh (skins wire the laugh button themselves)
document.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT") return;
  if (e.code === "Space") { e.preventDefault(); Player.toggle(); SKIN.paused?.(Player.isPaused()); }
  if (e.code === "ArrowRight") Player.skip();
});
