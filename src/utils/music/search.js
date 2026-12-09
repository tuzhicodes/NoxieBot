import { getPlayer, waitForNode, getNodesConfig } from './player.js';

const SEARCH_PREFIX_REGEX = /^(ytsearch|ytmsearch|scsearch|spsearch|amsearch|dzsearch|ymsearch|bcsearch|vmsearch|ttsearch):/i;

function isUrl(str) {
  try {
    const url = new URL(str);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function detectSource(query) {
  if (!isUrl(query)) return 'youtube';

  const url = new URL(query);
  const hostname = url.hostname.replace(/^www\./, '').toLowerCase();

  if (hostname.includes('youtube.com') || hostname.includes('youtu.be')) return 'youtube';
  if (hostname.includes('soundcloud.com')) return 'soundcloud';
  if (hostname.includes('spotify.com')) return 'spotify';
  if (hostname.includes('bandcamp.com')) return 'bandcamp';
  if (hostname.includes('vimeo.com')) return 'vimeo';
  if (hostname.includes('twitch.tv')) return 'twitch';
  return 'http';
}

const SEARCH_PREFIX = {
  youtube: 'ytmsearch',
  soundcloud: 'scsearch',
  bandcamp: 'bcsearch',
  vimeo: 'vmsearch',
  twitch: 'ttsearch',
  http: 'ytmsearch',
};

function getSearchPrefix(source) {
  return SEARCH_PREFIX[source] || 'ytsearch';
}

function getConnectedNode(player) {
  for (const [, node] of player.nodes) {
    if (node.state === 1) return node;
  }
  return null;
}

function buildTracks(rawTracks, requester) {
  const tracks = [];
  for (const raw of rawTracks) {
    if (!raw || !raw.info || !raw.encoded) continue;
    const track = {
      track: raw.encoded,
      encoded: raw.encoded,
      info: {
        ...raw.info,
        requester: requester?.id ?? 'Unknown',
        requesterTag: requester?.tag ?? requester?.username ?? 'Unknown',
      },
    };
    tracks.push(track);
  }
  return tracks.length ? tracks : null;
}

function extractTracks(result, requester) {
  if (!result) return null;
  const loadType = (result.loadType || '').toLowerCase();
  if (loadType === 'track') {
    const raw = Array.isArray(result.data) ? result.data : (result.data ? [result.data] : []);
    return buildTracks(raw, requester);
  }
  if (loadType === 'search') {
    const data = Array.isArray(result.data) ? result.data : [];
    let first = data.find(t => 
      t.info?.title?.toLowerCase().includes('official') ||
      t.info?.title?.toLowerCase().includes('audio') ||
      t.info?.author?.toLowerCase().includes('official')
    );
    if (!first) first = data[0];
    return first ? buildTracks([first], requester) : null;
  }
  if (loadType === 'playlist') {
    return buildTracks(result.data?.tracks || [], requester);
  }
  if (loadType === 'error') {
    const errMsg = result.data?.message || 'Track load error';
    throw new Error(errMsg);
  }
  return null;
}

export async function search(query, requester) {
  const trimmed = (query || '').trim();
  if (!trimmed) throw new Error('Please provide a song name or URL');

  const player = getPlayer();
  if (!player) throw new Error('Player not initialized');

  let node = getConnectedNode(player);
  if (!node) {
    if (getNodesConfig().length === 0) throw new Error('No Lavalink node configured');
    const ok = await waitForNode(5000);
    if (!ok) throw new Error('No Lavalink node is online');
    node = getConnectedNode(player);
    if (!node) throw new Error('No Lavalink node is online');
  }

  const isUrlQuery = isUrl(trimmed);
  const source = detectSource(trimmed);
  const hasPrefix = SEARCH_PREFIX_REGEX.test(trimmed);
  const searchQuery = isUrlQuery || hasPrefix ? trimmed : `${getSearchPrefix(source)}:${trimmed}`;

  try {
    const result = await node.rest.resolve(searchQuery);
    const tracks = extractTracks(result, requester);
    if (!tracks) throw new Error('No results found');
    return tracks;
  } catch (error) {
    if (error.message === 'No Lavalink node is online') throw error;
    
    if (source === 'spotify') {
      try {
        const result = await node.rest.resolve(`ytmsearch:${trimmed}`);
        const tracks = extractTracks(result, requester);
        if (tracks) {
          tracks.forEach((t) => { t.info.sourceName = 'youtube music (spotify fallback)'; });
          return tracks;
        }
      } catch {}
      
      try {
        const result = await node.rest.resolve(`ytsearch:${trimmed}`);
        const tracks = extractTracks(result, requester);
        if (tracks) {
          tracks.forEach((t) => { t.info.sourceName = 'youtube (spotify fallback)'; });
          return tracks;
        }
      } catch {}
    }
    
    if (!isUrlQuery && source !== 'youtube') {
      try {
        const result = await node.rest.resolve(`ytmsearch:${trimmed}`);
        const tracks = extractTracks(result, requester);
        if (tracks) return tracks;
      } catch {}
    }
    
    if (error.message === 'No results found') throw error;
    throw new Error(`Search failed: ${error.message}`);
  }
}
