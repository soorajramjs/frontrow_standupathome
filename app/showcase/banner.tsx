'use client';

import {useEffect, useState} from 'react';
import NextLink from 'next/link';
import {isShow} from '@/lib/show';
import s from './banner.module.css';

/** The home page's "now showing" sign for the current showcase. Hidden when no show is on. */
export function ShowcaseBanner() {
  const [theme, setTheme] = useState<string | null>(null);
  useEffect(() => {
    fetch('/shows/current.json', {cache: 'no-store'})
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setTheme(isShow(d) ? d.theme : null))
      .catch(() => {});
  }, []);
  if (!theme) return null;
  return (
    <NextLink href="/showcase" className={s.banner}>
      <span className={s.kicker}>Now showing</span>
      <span className={s.title}>The Front Row Showcase</span>
      <span className={s.meta}>A host, four comics and you in the front row · Theme: {theme}</span>
      <span className={s.cta}>Take your seat →</span>
    </NextLink>
  );
}
