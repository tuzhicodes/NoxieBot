const guildQueues = new Map();

export function serializeGuild(guildId, task) {
  const previous = guildQueues.get(guildId) ?? Promise.resolve();
  const current = previous.then(task, task);
  guildQueues.set(guildId, current);
  return current.finally(() => {
    if (guildQueues.get(guildId) === current) guildQueues.delete(guildId);
  });
}
