
import React from 'react';

export interface Vector {
  x: number;
  y: number;
}

export type PowerUpType = 'health' | 'rapid_fire' | 'shield';
export type AimStyle = 'crosshair' | 'circle' | 'dot';

// Active Skill (Right Click)
export type WeaponType = 'shotgun' | 'single' | 'double' | 'spread' | 'pulse' | 'omni';

// NEW: Primary Fire Modes (Left Click)
export type PrimaryWeaponType = 'blaster' | 'laser' | 'cannon' | 'missile';

export type GameMode = 'survival' | 'boss_rush';

export interface PlayerModifiers {
  damageMult: number;
  fireRateMult: number;
  speedMult: number;
  maxLifeAdd: number;
  multishotChance: number;
  primaryWeapon: PrimaryWeaponType; // Track current primary weapon
}

export interface Upgrade {
  id: string;
  name: string;
  description: string;
  rarity: 'common' | 'rare' | 'legendary' | 'epic';
  icon: React.ElementType;
  weaponType?: WeaponType; // Active Skill
  primaryType?: PrimaryWeaponType; // Primary Weapon Mod
  apply: (mods: PlayerModifiers) => void;
}

export interface FloatingText {
  id: string;
  pos: Vector;
  text: string;
  life: number;
  color: string;
}

export interface Entity {
  id: string;
  pos: Vector;
  vel: Vector;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
  angle: number;
  type: 'player' | 'ally' | 'enemy_chaser' | 'enemy_shooter' | 'enemy_dasher' | 'enemy_orbiter' | 'enemy_boss' | 'bullet_player' | 'bullet_enemy' | 'powerup' | 'effect_shockwave' | 'effect_beam';
  scoreValue?: number;
  powerUpType?: PowerUpType;
  damage?: number;
  penetration?: number;
  
  // New Weapon Mechanics
  homingTargetId?: string; // For missiles
  beamEnd?: Vector; // For lasers
  
  // Visuals
  trail?: Vector[];
  hitTimer?: number; // Contador para o brilho de dano
  
  // AI State
  aiState?: {
    mode: 'entrance' | 'chasing' | 'charging' | 'firing' | 'cooldown' | 'boss_phase_1' | 'boss_phase_2' | 'boss_dash_prep' | 'boss_dashing' | 'preparing_dash' | 'dashing' | 'orbiting' | 'following';
    timer: number;
    shotsFired: number;
    bossType?: 'titan' | 'swarm_lord' | 'hyperion';
    targetPos?: Vector; // For boss dashes
  };
}

export type ParticleType = 'circle' | 'spark' | 'ring' | 'smoke' | 'glow';

export interface Particle {
  id: string;
  pos: Vector;
  vel: Vector;
  life: number;
  decay: number;
  color: string;
  size: number;
  renderType?: ParticleType;
}

export interface Skin {
  id: string;
  name: string;
  color: string;
  cost: number;
}

export interface ShipConfig {
  id: string;
  name: string;
  cost: number;
  description: string;
  color: string; // Default color
  skins: Skin[];
  stats: {
    maxLife: number;
    speed: number;
    fireRate: number;
  }
}

export interface ActiveSkill {
  id: WeaponType;
  name: string;
  icon: React.ElementType;
  cooldown: number; // ms
  lastUsed: number;
}

export interface GameState {
  isPlaying: boolean;
  score: number;
  gameOver: boolean;
  wave: number;
}

export enum GameStatus {
  MENU = 'MENU',
  PLAYING = 'PLAYING',
  PAUSED = 'PAUSED',
  GAME_OVER = 'GAME_OVER',
  SHIP_SELECT = 'SHIP_SELECT',
  LEVEL_UP = 'LEVEL_UP',
  SKILL_REPLACE = 'SKILL_REPLACE',
  CHAT = 'CHAT',
  SHOP = 'SHOP'
}
