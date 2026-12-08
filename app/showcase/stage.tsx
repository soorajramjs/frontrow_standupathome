'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import NextLink from 'next/link';
import {getPersona} from '@/lib/personas';
import {cleanAnswer, fill, isShow, type Reaction, type Segment, type Show, type ShowLine} from '@/lib/show';
import s from './stage.module.css';

// The showcase player. Lines appear at speaking pace (about 132 words a minute, the median of the
// stand-up transcripts), with a beat before each punchline and a crowd reaction after it.

const WPM = 132;
const PUNCH_BEAT = 650;
const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
const lineMs = (t: string) => Math.max(1500, (words(t) / WPM) * 60000);
const reactMs = (r?: Reaction) => (r === 'big' ? 1900 : 1300);

type Shown = {text: string; punch?: boolean; beat?: boolean; key: number};
type Phase = 'loading' | 'missing' | 'doors' | 'playing' | 'ended';

function estimate(show: Show) {
  let ms = 0;
  for (const g of show.segments) {
    ms += 1600;
    for (const l of g.lines) {
      if (l.ask) continue;
      const t = l.t ?? '';
      ms += lineMs(t) + (l.punch ? PUNCH_BEAT + reactMs(l.react) : 0) + (l.beat ? 500 : 0);
    }
  }
  return ms;
}

export function Stage() {
  const [show, setShow] = useState<Show | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [seg, setSeg] = useState<Segment | null>(null);
  const [lowerOn, setLowerOn] = useState(false);
  const [line, setLine] = useState<Shown | null>(null);
  const [prev, setPrev] = useState('');
  const [asking, setAsking] = useState<{q: string; placeholder?: string} | null>(null);
  const [draft, setDraft] = useState('');
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [reaction, setReaction] = useState<{label: string; key: number} | null>(null);
  const [laughs, setLaughs] = useState(0);

  const pausedRef = useRef(false);
  const speedRef = useRef(1);
  const skipRef = useRef(false);
  const stopRef = useRef(false);
  const elapsedRef = useRef(0);
  const answerRef = useRef<((a: string) => void) | null>(null);
  const keyRef = useRef(0);
  const lastTextRef = useRef('');

  useEffect(() => {
    fetch('/shows/current.json', {cache: 'no-store'})
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (isShow(data)) {
          setShow(data);
          setPhase('doors');
        } else setPhase('missing');
      })
      .catch(() => setPhase('missing'));
    return () => {
      stopRef.current = true;
    };
  }, []);

  const react = useCallback((r: Reaction) => {
    setReaction({label: r === 'big' ? 'BIG LAUGH' : 'LAUGHTER', key: ++keyRef.current});
  }, []);

  const say = useCallback((text: string, opts: {punch?: boolean; beat?: boolean} = {}) => {
    if (lastTextRef.current) setPrev(lastTextRef.current);
    lastTextRef.current = text;
    setLine({text, ...opts, key: ++keyRef.current});
  }, []);

  const run = useCallback(
    async (sh: Show) => {
      const total = estimate(sh);
      elapsedRef.current = 0;
      const wait = async (ms: number) => {
        let left = ms;
        while (left > 0) {
          await new Promise((r) => setTimeout(r, 50));
          if (stopRef.current) throw new Error('stopped');
          if (skipRef.current) return;
          if (!pausedRef.current) {
            left -= 50 * speedRef.current;
            elapsedRef.current += 50 * speedRef.current;
            setProgress(Math.min(1, elapsedRef.current / total));
          }
        }
      };

      let answer = '';
      let crowd: string[] = []; // the comic's live replies, in order
      let callback = '';
      let safeNote = '';
      const host = sh.segments[0]?.persona ?? 'wit';

      for (const g of sh.segments) {
        skipRef.current = false;
        setLowerOn(false);
        await new Promise((r) => setTimeout(r, 350));
        setSeg(g);
        setPrev('');
        setLine(null);
        lastTextRef.current = '';
        setLowerOn(true);
        await wait(1600);

        let crowdIdx = 0;
        for (const l of g.lines as ShowLine[]) {
          if (skipRef.current) break;

          if (l.ask) {
            say(l.ask);
            const raw = await new Promise<string>((res) => {
              answerRef.current = res;
              setDraft('');
              setAsking({q: l.ask!, placeholder: l.placeholder});
            });
            setAsking(null);
            answer = cleanAnswer(raw) || 'mystery guest';
            say('…', {beat: true});
            const ctx = g.lines.filter((x) => x.t && !x.crowd).map((x) => x.t!);
            try {
              const ctl = new AbortController();
              const timer = setTimeout(() => ctl.abort(), 10000);
              const res = await fetch('/api/showcase', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                signal: ctl.signal,
                body: JSON.stringify({persona: g.persona, host, question: l.ask, answer: raw, theme: sh.theme, context: ctx}),
              });
              clearTimeout(timer);
              const data = await res.json();
              if (data?.safe === false) safeNote = data.line ?? '';
              if (Array.isArray(data?.crowd)) crowd = data.crowd;
              if (typeof data?.callback === 'string') callback = data.callback;
            } catch {
              // fall back to the show's written lines
            }
            continue;
          }

          let text = l.t ?? '';
          let punch = l.punch;
          if (l.crowd) {
            if (safeNote) {
              if (crowdIdx++ > 0) continue;
              text = safeNote;
              punch = false;
            } else text = crowd[crowdIdx++] ?? fill(text, answer || 'mystery guest');
          }
          if (l.callback) {
            if (safeNote) text = 'Thank you, front row. Look after yourselves.';
            else text = callback || fill(text, answer || 'mystery guest');
          }
          text = fill(text, answer || 'mystery guest');

          if (punch) await wait(PUNCH_BEAT);
          say(text, {punch, beat: l.beat});
          await wait(lineMs(text));
          if (punch && !skipRef.current) {
            react(l.react ?? 'mid');
            await wait(reactMs(l.react));
          }
          if (l.beat) await wait(500);
        }
      }
      setLowerOn(false);
      setProgress(1);
      setPhase('ended');
    },
    [react, say],
  );

  const start = () => {
    if (!show) return;
    setPhase('playing');
    run(show).catch(() => {});
  };

  const togglePause = useCallback(() => {
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
  }, []);
  const toggleSpeed = () => {
    speedRef.current = speedRef.current === 1 ? 2 : 1;
    setSpeed(speedRef.current);
  };
  const skip = useCallback(() => {
    if (!answerRef.current || !asking) skipRef.current = true;
  }, [asking]);

  const laugh = () => {
    react('mid');
    const n = laughs + 1;
    setLaughs(n);
    try {
      if (show) localStorage.setItem(`fr-show-laughs:${show.id}`, String(n));
    } catch {}
  };

  const submit = () => {
    const fn = answerRef.current;
    answerRef.current = null;
    fn?.(draft);
  };

  useEffect(() => {
    if (phase !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePause();
      }
      if (e.code === 'ArrowRight') skip();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, togglePause, skip]);

  const persona = seg ? getPersona(seg.persona) : null;
  const lineup = show
    ? [...new Set(show.segments.map((g) => g.persona))].map((id, i) => `${i === 0 ? 'Host ' : ''}${getPersona(id)?.name ?? id}`)
    : [];

  return (
    <main className={s.root}>
      <div className={s.wall} aria-hidden />
      <div className={s.sign} aria-hidden>
        Front Row<small>Comedy · tonight</small>
      </div>
      <svg className={s.mic} viewBox="0 0 120 600" preserveAspectRatio="xMidYMax meet" aria-hidden>
        <rect x="56" y="80" width="8" height="520" />
        <ellipse cx="60" cy="596" rx="58" ry="10" />
        <rect x="48" y="20" width="24" height="70" rx="12" />
        <rect x="44" y="86" width="32" height="10" rx="3" />
      </svg>

      <section className={s.stage} aria-live="polite">
        <p className={s.prev}>{prev}</p>
        {line && (
          <p key={line.key} className={[s.line, line.punch ? s.punch : '', line.beat ? s.beat : ''].join(' ')}>
            {line.text}
          </p>
        )}
      </section>

      {persona && (
        <div className={`${s.lower} ${lowerOn ? s.on : ''}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={persona.avatar} alt="" />
          <div>
            <span>{seg?.role}</span>
            <b>{persona.name}</b>
          </div>
        </div>
      )}

      <div className={`${s.crowd} ${reaction ? s.laughing : ''}`} key={reaction?.key ?? 0} aria-hidden>
        {Array.from({length: 6}, (_, i) => (
          <div key={i} className={s.head} />
        ))}
      </div>
      {reaction && (
        <div key={reaction.key} className={s.react} aria-hidden>
          {reaction.label}
        </div>
      )}

      {asking && (
        <form
          className={s.ask}
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input
            autoFocus
            value={draft}
            maxLength={80}
            placeholder={asking.placeholder}
            aria-label={asking.q}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button type="submit">Say it</button>
        </form>
      )}

      {phase === 'playing' && (
        <>
          <button className={s.ha} onClick={laugh}>
            Ha!
          </button>
          <div className={s.ctl}>
            <button onClick={togglePause}>{paused ? 'Play' : 'Pause'}</button>
            <button onClick={toggleSpeed}>{speed}×</button>
            <button onClick={skip} disabled={!!asking}>
              Next act
            </button>
          </div>
        </>
      )}
      <div className={s.bar}>
        <i style={{width: `${progress * 100}%`}} />
      </div>

      {(phase === 'doors' || phase === 'loading' || phase === 'missing') && (
        <div className={s.doors}>
          <div className={s.ticket}>
            {phase === 'doors' && show ? (
              <>
                <h1>{show.title}</h1>
                <p>
                  Theme: {show.theme}
                  {show.runtime ? ` · ${show.runtime}` : ''}
                </p>
                <div className={s.lineup}>{lineup.join(' · ')}</div>
                <button onClick={start}>Take your seat</button>
                <NextLink href="/" className={s.back}>
                  Back to the lobby
                </NextLink>
              </>
            ) : phase === 'missing' ? (
              <>
                <h1>Dark tonight</h1>
                <p>No show is on stage right now. Check back soon.</p>
                <NextLink href="/" className={s.back}>
                  Back to the lobby
                </NextLink>
              </>
            ) : (
              <p>Opening the doors…</p>
            )}
          </div>
        </div>
      )}

      {phase === 'ended' && show && (
        <div className={s.doors}>
          <div className={s.ticket}>
            <h1>That&apos;s the show</h1>
            <p>{laughs > 0 ? `You laughed ${laughs} time${laughs === 1 ? '' : 's'}. The comics noticed.` : 'Tough crowd. The comics noticed.'}</p>
            <div className={s.lineup}>{lineup.join(' · ')}</div>
            <button onClick={() => location.reload()}>Watch again</button>
            <NextLink href="/" className={s.back}>
              Talk to a comic one-on-one
            </NextLink>
          </div>
        </div>
      )}
    </main>
  );
}
