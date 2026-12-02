import type {Metadata} from 'next';
import {SiteFooter, SiteHeader} from '../community-ui';
import LeaderboardView from './leaderboard';

export const metadata: Metadata = {
  title: 'Supabase Builder Day — 14 cities building together | Supanauts',
  description: 'A worldwide 90-minute build. Find your local Supabase Builder Day, join your city, and follow the community leaderboard.',
  alternates: {canonical: '/builderday'},
  openGraph: {
    type: 'website',
    siteName: 'Supanauts',
    url: '/builderday',
    title: 'Supabase Builder Day — 14 cities building together',
    description: 'A worldwide 90-minute build. Find your city and join the people making it happen.',
    images: [{
      url: '/share/builderday.png',
      width: 1200,
      height: 630,
      type: 'image/png',
      alt: 'Supabase Builder Day on Supanauts — One day. 14 cities.',
    }],
  },
};

export default function BuilderDayPage() {
  return <><SiteHeader/><main id="main"><LeaderboardView/></main><SiteFooter/></>;
}
