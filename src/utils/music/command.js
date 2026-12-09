import { isDJ } from './djrole.js';

export async function getMemberVoiceChannelId(context) {
  const message = context?.message;
  if (message) return message.member?.voice?.channelId ?? null;

  const interaction = context?.interaction;
  const guild = interaction?.guild;
  const user = interaction?.user;
  if (!guild || !user) return null;

  const member = await guild.members.fetch(user.id).catch(() => null);
  return member?.voice?.channelId ?? guild.voiceStates.cache.get(user.id)?.channelId ?? null;
}

export function getCommandGuild(context) {
  return context?.message?.guild ?? context?.interaction?.guild ?? null;
}

export async function checkDJ(context) {
  const msg = context?.message;
  const interaction = context?.interaction;
  const guild = msg?.guild ?? interaction?.guild;
  const user = msg?.author ?? interaction?.user;

  if (!guild || !user) return false;

  const member = msg?.member ?? await guild.members.fetch(user.id).catch(() => null);
  if (!member) return false;

  return isDJ(member);
}
