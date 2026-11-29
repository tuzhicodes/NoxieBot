import { getPlayer, getConnectedNodeCount, waitForNode, getNodesConfig } from './player.js';

function isUrl(str) {
  try {
    new URL(str);
    return true;
  } catch {
    return false;
  }
}

function detectSource(query) {
  if (!isUrl(query)) return 'youtube';

  const url = new URL(query);
  const hostname = url.hostname.replace('www.', '');

  if (hostname.includes('youtube.com') || hostname.includes('youtu.be')) return 'youtube';
  if (hostname.includes('soundcloud.com')) return 'soundcloud';
  if (hostname.includes('spotify.com')) return 'spotify';
  if (hostname.includes('bandcamp.com')) return 'bandcamp';
  if (hostname.includes('vimeo.com')) return 'vimeo';
  if (hostname.includes('twitch.tv')) return 'twitch';
  if (hostname.includes('http') || hostname.includes('https')) return 'http';

  return 'youtube';
}

const SEARCH_PREFIX = {
  youtube: 'ytsearch',
  soundcloud: 'scsearch',
  bandcamp: 'bcsearch',
  vimeo: 'vmsearch',
  twitch: 'ttsearch',
  http: 'httpsearch',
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
    if (!raw || !raw.info) continue;
    const track = {
      track: raw.encoded,
      encoded: raw.encoded,
      info: {
        ...raw.info,
        requester: requester.id,
        requesterTag: requester.tag,
      },
    };
    tracks.push(track);
  }
  return tracks.length ? tracks : null;
}

export async function search(query, requester) {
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

  const source = detectSource(query);
  const isUrlQuery = isUrl(query);
  const searchQuery = isUrlQuery ? query : `${getSearchPrefix(source)}:${query}`;

  try {
    const result = await node.rest.resolve(searchQuery);
    if (!result) throw new Error('No results found');

    let tracks = null;
    const loadType = (result.loadType || '').toLowerCase();
    if (loadType === 'track') {
      tracks = buildTracks(result.data || [], requester);
    } else if (loadType === 'search') {
      // For search queries, only return the first (best match) track
      const first = result.data?.[0];
      tracks = first ? buildTracks([first], requester) : null;
    } else if (loadType === 'playlist') {
      tracks = buildTracks(result.data?.tracks || [], requester);
    }

    if (!tracks) throw new Error('No results found');
    return tracks;
  } catch (error) {
    if (error.message === 'No results found' || error.message === 'No Lavalink node is online') throw error;
    if (source === 'spotify') {
      try {
        const result = await node.rest.resolve(`ytsearch:${query}`);
        if (result && (result.loadType || '').toLowerCase() === 'search' && result.data) {
          const first = result.data[0];
          const tracks = first ? buildTracks([first], requester) : null;
          if (tracks) {
            tracks.forEach((t) => { t.info.sourceName = 'youtube (spotify fallback)'; });
            return tracks;
          }
        }
      } catch {}
    }
    throw new Error(`Search failed: ${error.message}`);
  }
}
