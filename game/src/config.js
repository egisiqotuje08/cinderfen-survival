// Core tuning constants, resource definitions, crafting recipes, and creature archetypes for Cinderfen.

export const WORLD_WIDTH = 2600;
export const WORLD_HEIGHT = 2000;
export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

export const DAY_LENGTH_SECONDS = 96;

export const RESOURCE_TYPES = {
  wood: { id: 'wood', name: 'Charwood', color: '#a86b3c', accent: '#d99b62', icon: 'wood' },
  flint: { id: 'flint', name: 'Flint', color: '#8f9ba8', accent: '#c9d4de', icon: 'flint' },
  berry: { id: 'berry', name: 'Glowberry', color: '#d94d6a', accent: '#ff9ab2', icon: 'berry' },
  ember: { id: 'ember', name: 'Ember Core', color: '#f27227', accent: '#ffd36e', icon: 'ember' },
  reed: { id: 'reed', name: 'Moss Reed', color: '#6ea868', accent: '#b3e39a', icon: 'reed' },
  stew: { id: 'stew', name: 'Spiced Stew', color: '#d48236', accent: '#ffe19c', icon: 'stew' },
};

export const INVENTORY_ORDER = ['wood', 'flint', 'berry', 'ember', 'reed', 'stew'];

export const RECIPES = [
  {
    id: 'campfire',
    name: 'Campfire',
    kind: 'structure',
    key: '1',
    cost: { wood: 3, flint: 2 },
    desc: 'Warmth & light; stoke w/ Wood',
    lightRadius: 235,
    maxHp: 110,
    maxFuel: 100,
  },
  {
    id: 'lantern',
    name: 'Lantern Post',
    kind: 'structure',
    key: '2',
    cost: { wood: 2, ember: 1 },
    desc: 'Permanent anti-Wraith beacon',
    lightRadius: 175,
    maxHp: 75,
    maxFuel: 100,
  },
  {
    id: 'barricade',
    name: 'Spike Wall',
    kind: 'structure',
    key: '3',
    cost: { wood: 3, flint: 1 },
    desc: 'Blocks & spikes Ash Hounds',
    lightRadius: 0,
    maxHp: 140,
    thorns: 14,
  },
  {
    id: 'shelter',
    name: 'Timber Hut',
    kind: 'structure',
    key: '4',
    cost: { wood: 5, reed: 3 },
    desc: 'Storm cover & slow heal',
    lightRadius: 95,
    maxHp: 180,
  },
  {
    id: 'spear',
    name: 'Ember Spear',
    kind: 'upgrade',
    key: '5',
    cost: { wood: 2, flint: 2, ember: 1 },
    desc: 'Long reach & burns foes',
  },
  {
    id: 'stew',
    name: 'Spiced Stew',
    kind: 'consumable',
    key: '6',
    cost: { berry: 3, ember: 1 },
    desc: '+45 Hunger +30 Warmth +20 HP',
  },
  {
    id: 'cloak',
    name: 'Woven Cloak',
    kind: 'upgrade',
    key: '7',
    cost: { reed: 3, ember: 1 },
    desc: 'Halves night & storm chill',
  },
];

export const CREATURE_SPECS = {
  stag: {
    id: 'stag',
    name: 'Moss Stag',
    role: 'passive',
    hp: 45,
    speed: 92,
    radius: 18,
    damage: 0,
    drops: { berry: 2, reed: 2 },
  },
  beetle: {
    id: 'beetle',
    name: 'Ember Beetle',
    role: 'neutral',
    hp: 40,
    speed: 62,
    radius: 14,
    damage: 8,
    drops: { ember: 2, flint: 1 },
  },
  hound: {
    id: 'hound',
    name: 'Ash Hound',
    role: 'hostile',
    hp: 58,
    speed: 132,
    radius: 16,
    damage: 14,
    drops: { ember: 1, wood: 1 },
  },
  wraith: {
    id: 'wraith',
    name: 'Gloom Wraith',
    role: 'night_stalker',
    hp: 65,
    speed: 110,
    radius: 17,
    damage: 11,
    chillDamage: 16,
    drops: { ember: 2 },
  },
};
