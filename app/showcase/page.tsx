import type {Metadata} from 'next';
import {APP_NAME} from '@/lib/config';
import {Stage} from './stage';

export const metadata: Metadata = {
  title: `The Showcase · ${APP_NAME}`,
  description: 'A short stand-up showcase: a host and four comics, with you in the front row.',
};

export default function Page() {
  return <Stage />;
}
