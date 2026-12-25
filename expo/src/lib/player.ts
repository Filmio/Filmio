import { router } from 'expo-router';
import { currentStream } from './jellyfin';
import { addRecentChannel } from './live';
import type { Channel, PlaybackRequest, WatchProgress } from './types';
import { stash } from './utils';

export function play(request: PlaybackRequest) {
  router.push({ pathname: '/player', params: { key: stash({ ...request, url: currentStream(request.url) }) } });
}

/** Map (of 'favorites') die nu op het scherm staat */
let liveList: string | undefined;
export const setLiveList = (id: string | undefined) => { liveList = id; };

/** Zender afspelen en bij "Recent Bekeken" zetten. */
export function playChannel(channel: Channel) {
  if (!channel.streamURL) return;
  if (channel.key) addRecentChannel(channel.key);
  play({ itemID: channel.id, kind: 'live', url: channel.streamURL, title: channel.name, imageURL: channel.logoURL, listID: liveList });
}

export const requestFromProgress = (p: WatchProgress): PlaybackRequest => ({
  itemID: p.id,
  kind: p.kind,
  url: p.streamURL,
  title: p.title,
  subtitle: p.subtitle,
  imageURL: p.imageURL,
  logoURL: p.logoURL,
  seriesID: p.seriesID,
  startAt: p.position,
});
