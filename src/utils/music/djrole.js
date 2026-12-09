import fs from 'fs';
import path from 'path';
import { PermissionFlagsBits } from 'discord.js';

const DJ_CONFIG_FILE = path.resolve('config/data/djroles.json');
const djRoles = new Map();

function loadDJRoles() {
  try {
    if (fs.existsSync(DJ_CONFIG_FILE)) {
      const data = JSON.parse(fs.readFileSync(DJ_CONFIG_FILE, 'utf8'));
      if (data && typeof data === 'object') {
        Object.entries(data).forEach(([guildId, roleId]) => {
          djRoles.set(guildId, roleId);
        });
      }
    }
  } catch (e) {
    console.error('[DJ Role] Failed to load config:', e.message);
  }
}

function saveDJRoles() {
  try {
    const dir = path.dirname(DJ_CONFIG_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const data = Object.fromEntries(djRoles);
    fs.writeFileSync(DJ_CONFIG_FILE, JSON.stringify(data, null, 2));
  } catch (e) {
    console.error('[DJ Role] Failed to save config:', e.message);
  }
}

loadDJRoles();

export function getDJRole(guildId) {
  return djRoles.get(guildId) || null;
}

export function setDJRole(guildId, roleId) {
  djRoles.set(guildId, roleId);
  saveDJRoles();
}

export function clearDJRole(guildId) {
  djRoles.delete(guildId);
  saveDJRoles();
}

export function isDJ(member) {
  if (!member) return false;
  
  if (member.permissions.has(PermissionFlagsBits.ManageGuild)) {
    return true;
  }
  
  const djRoleId = getDJRole(member.guild.id);
  if (!djRoleId) {
    return true;
  }
  
  return member.roles.cache.has(djRoleId);
}

export function requireDJ(member) {
  if (!isDJ(member)) {
    const djRoleId = getDJRole(member.guild.id);
    const role = member.guild.roles.cache.get(djRoleId);
    const roleName = role ? role.name : 'DJ';
    throw new Error(`You need the ${roleName} role or Manage Server permission to use this command`);
  }
}
