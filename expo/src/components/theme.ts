import { isPad } from '@/lib/pad';

export const Theme = {
  background: '#131412',
  accent: '#8FD161',
  text: '#FFFFFF',
  secondaryText: 'rgba(255,255,255,0.58)',
  chip: 'rgba(255,255,255,0.10)',
  card: 'rgba(255,255,255,0.06)',
  imdb: '#F5C518',
  tmdb: '#01B4E4',
  rottenTomatoes: '#FA320A',
  popcorn: '#EE4538',
  posterRadius: 14,
  posterWidth: isPad ? 141 : 112,
  pad: isPad ? 28 : 16,
  tabBarSpace: 120,
};
