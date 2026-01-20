
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Entity, Particle, Vector, GameStatus, ShipConfig, PowerUpType, AimStyle, Upgrade, PlayerModifiers, WeaponType, GameMode, ActiveSkill, PrimaryWeaponType, ParticleType, FloatingText } from '../types';
import { generateBriefing, generateMissionIntro } from '../services/ai';
import { 
  Play, RotateCcw, Trophy, Zap, Heart, Target, ChevronsUp, Radio, 
  Pause, Home, Settings, X, Terminal, ChevronRight, Info, Navigation, ShieldCheck,
  ShoppingBag, Users, Flame, Wind, Cross, Box, Shield, Cpu, Rocket
} from 'lucide-react';

// --- Constantes de Equilíbrio ---
const FRICTION = 0.92; 
const BULLET_SPEED = 16; 
const PLAYER_BULLET_LIFETIME = 3500; 
const MIN_BULLET_SPEED = 0.5; 
const HIT_FLASH_DURATION = 120; 
const PI2 = Math.PI * 2; 

const SPAWN_RATE_INITIAL = 1600; 
const SPAWN_RATE_MIN = 400;
const XP_BASE = 500;
const XP_GROWTH = 1.4;

const SHIPS: ShipConfig[] = [
  {
    id: 'scout',
    name: 'Neon Scout',
    cost: 0,
    description: 'Nave padrão balanceada.',
    color: '#00e5ff',
    skins: [{ id: 'default', name: 'Cyan', color: '#00e5ff', cost: 0 }],
    stats: { maxLife: 100, speed: 0.4, fireRate: 180 }
  },
  {
    id: 'tank',
    name: 'Void Tank',
    cost: 5000,
    description: 'Blindagem pesada e disparo bruto.',
    color: '#4ade80',
    skins: [{ id: 'default', name: 'Emerald', color: '#4ade80', cost: 0 }],
    stats: { maxLife: 200, speed: 0.25, fireRate: 350 }
  },
  {
    id: 'wraith',
    name: 'Ghost Wraith',
    cost: 10000,
    description: 'Extremamente rápida e frágil.',
    color: '#a855f7',
    skins: [{ id: 'default', name: 'Violet', color: '#a855f7', cost: 0 }],
    stats: { maxLife: 60, speed: 0.6, fireRate: 120 }
  }
];

const UPGRADES_POOL: Upgrade[] = [
  { id: 'dmg_up', name: 'Núcleo de Fissão', description: '+30% de Dano Real', rarity: 'common', icon: Flame, apply: (m) => m.damageMult *= 1.3 },
  { id: 'rate_up', name: 'Turbina de Disparo', description: '+25% Cadência', rarity: 'rare', icon: Zap, apply: (m) => m.fireRateMult *= 0.75 },
  { id: 'spd_up', name: 'Propulsor Quântico', description: '+20% Movimentação', rarity: 'common', icon: Navigation, apply: (m) => m.speedMult *= 1.2 },
  { id: 'life_up', name: 'Nano-Reparo', description: 'Cura 20% da Vida Máxima', rarity: 'common', icon: Heart, apply: (m) => { /* Logic inside Game update loop or handled here */ } },
  { id: 'shield_up', name: 'Campo de Força', description: '+50 de Vida Máxima', rarity: 'rare', icon: Shield, apply: (m) => m.maxLifeAdd += 50 },
  { id: 'pierce_up', name: 'Munição Perfurante', description: '+40% de Dano Crítico', rarity: 'legendary', icon: Target, apply: (m) => m.damageMult *= 1.4 },
  { id: 'overclock', name: 'Overclock Sistêmico', description: '+15% de Tudo', rarity: 'epic', icon: Cpu, apply: (m) => { m.damageMult *= 1.15; m.fireRateMult *= 0.85; m.speedMult *= 1.15; } },
  { id: 'rocket_core', name: 'Capacitor de Plasma', description: '+50% Velocidade dos Tiros', rarity: 'rare', icon: Rocket, apply: (m) => { /* Logic handled in speed calculation */ } },
  { id: 'hyper_focus', name: 'Hiper Foco', description: 'Inimigos levam knockback x2', rarity: 'common', icon: Cross, apply: (m) => { m.damageMult *= 1.1; } },
];

const SKILL_DEFINITIONS: Record<string, Omit<ActiveSkill, 'lastUsed'>> = {
  'shotgun': { id: 'shotgun', name: 'Burst', icon: Target, cooldown: 1000 }
};

const CHEAT_MANUAL = [
  { cmd: "tiro rapido", desc: "Metralhadora laser" },
  { cmd: "imortal", desc: "Modo Deus ativado" },
  { cmd: "super velocidade", desc: "Velocidade da luz" },
  { cmd: "dano infinito", desc: "Um tiro, um abate" },
  { cmd: "matar todos", desc: "Explode todos os hostis" },
  { cmd: "proximo nivel", desc: "Força upgrade de sistema" },
  { cmd: "piloto automatico", desc: "IA assume o manche" },
  { cmd: "desativar tudo", desc: "Retorna ao estado normal" },
];

const dist = (v1: Vector, v2: Vector) => Math.sqrt(Math.pow(v2.x - v1.x, 2) + Math.pow(v2.y - v1.y, 2));

const Game: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hpBarRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);
  const requestRef = useRef<number>();
  const lastTimeRef = useRef<number>(0);
  const entitiesRef = useRef<Entity[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const floatingTextsRef = useRef<FloatingText[]>([]);
  const keysRef = useRef<{ [key: string]: boolean }>({});
  const mouseScreenRef = useRef<Vector>({ x: 0, y: 0 }); 
  const mouseWorldRef = useRef<Vector>({ x: 0, y: 0 });  
  const mouseButtonsRef = useRef<{ left: boolean, right: boolean }>({ left: false, right: false });
  const cameraRef = useRef<Vector>({ x: 0, y: 0 });
  
  const debugModeRef = useRef({
    invincible: false,
    fastFire: false,
    hitkill: false,
    superSpeed: false,
    autopilot: false
  });

  const lastShotTime = useRef<number>(0);
  const lastSpawnTime = useRef<number>(0);
  const scoreRef = useRef<number>(0);
  const gameStartTimeRef = useRef<number>(0);
  const spawnRateRef = useRef<number>(SPAWN_RATE_INITIAL);
  const waveRef = useRef<number>(1);
  const shakeRef = useRef<number>(0);
  const activeSkillsRef = useRef<ActiveSkill[]>([]);
  const xpRef = useRef<number>(0);
  const levelRef = useRef<number>(1);
  const nextLevelXpRef = useRef<number>(XP_BASE);
  const modifiersRef = useRef<PlayerModifiers>({
    damageMult: 2.8, fireRateMult: 1, speedMult: 1, maxLifeAdd: 0, multishotChance: 0, primaryWeapon: 'blaster'
  });
  
  const [status, setStatus] = useState<GameStatus>(GameStatus.MENU);
  const [score, setScore] = useState(0);
  const [briefing, setBriefing] = useState<string>("");
  const [loadingBriefing, setLoadingBriefing] = useState(false);
  const [aimStyle, setAimStyle] = useState<AimStyle>('crosshair');
  const [levelUpOptions, setLevelUpOptions] = useState<Upgrade[]>([]);
  const [currentXp, setCurrentXp] = useState(0);
  const [maxXp, setMaxXp] = useState(XP_BASE);
  const [currentLevel, setCurrentLevel] = useState(1);
  const [showConfig, setShowConfig] = useState(false);
  const [chatValue, setChatValue] = useState("");
  const [chatLogs, setChatLogs] = useState<{msg: string, type: 'info'|'warn'|'err'|'cmd'}[]>([]);
  const [selectedShipId, setSelectedShipId] = useState('scout');
  const [credits, setCredits] = useState(0);

  useEffect(() => {
    const savedCredits = localStorage.getItem('neon_credits');
    if (savedCredits) setCredits(parseInt(savedCredits));
  }, []);

  useEffect(() => {
    if (status === GameStatus.CHAT) {
      setTimeout(() => chatInputRef.current?.focus(), 50);
    }
  }, [status]);

  const addChatLog = (msg: string, type: 'info'|'warn'|'err'|'cmd' = 'info') => {
    setChatLogs(prev => [...prev.slice(-12), { msg, type }]);
  };

  const processCommand = (raw: string) => {
    const input = raw.trim().toLowerCase();
    addChatLog(`> ${raw}`, 'cmd');

    switch (input) {
      case 'ajuda':
        addChatLog("CHEATS DISPONÍVEIS:", "info");
        CHEAT_MANUAL.forEach(c => addChatLog(`${c.cmd}: ${c.desc}`, "info"));
        break;
      case 'tiro rapido':
        debugModeRef.current.fastFire = !debugModeRef.current.fastFire;
        modifiersRef.current.fireRateMult = debugModeRef.current.fastFire ? 0.15 : 1.0;
        addChatLog(`Cheat Tiro Rápido: ${debugModeRef.current.fastFire ? 'ON' : 'OFF'}`, "warn");
        break;
      case 'imortal':
        debugModeRef.current.invincible = !debugModeRef.current.invincible;
        addChatLog(`Cheat Imortal: ${debugModeRef.current.invincible ? 'ATIVO' : 'DESLIGADO'}`, "warn");
        break;
      case 'super velocidade':
        debugModeRef.current.superSpeed = !debugModeRef.current.superSpeed;
        modifiersRef.current.speedMult = debugModeRef.current.superSpeed ? 3.0 : 1.0;
        addChatLog(`Cheat Velocidade: ${debugModeRef.current.superSpeed ? 'SOBRECARGA' : 'NORMAL'}`, "warn");
        break;
      case 'dano infinito':
        debugModeRef.current.hitkill = !debugModeRef.current.hitkill;
        addChatLog(`Cheat Dano: ${debugModeRef.current.hitkill ? 'LETAL' : 'PADRÃO'}`, "warn");
        break;
      case 'matar todos':
        entitiesRef.current.forEach(e => { if (e.type.includes('enemy')) e.life = 0; });
        addChatLog("Setor limpo.", "warn");
        break;
      case 'proximo nivel':
        xpRef.current = nextLevelXpRef.current;
        checkLevelUp();
        addChatLog("Nível forçado.", "info");
        break;
      case 'piloto automatico':
        debugModeRef.current.autopilot = !debugModeRef.current.autopilot;
        addChatLog(`IA de Combate: ${debugModeRef.current.autopilot ? 'ONLINE' : 'OFFLINE'}`, "warn");
        break;
      case 'desativar tudo':
        debugModeRef.current.invincible = false;
        debugModeRef.current.fastFire = false;
        debugModeRef.current.hitkill = false;
        debugModeRef.current.superSpeed = false;
        debugModeRef.current.autopilot = false;
        modifiersRef.current.fireRateMult = 1.0;
        modifiersRef.current.speedMult = 1.0;
        addChatLog("Todos os cheats foram desativados.", "err");
        break;
      case 'limpar chat':
        setChatLogs([]);
        break;
      default:
        addChatLog(`Erro: Comando "${input}" desconhecido.`, "err");
    }
  };

  const spawnPlayer = () => {
    if (!canvasRef.current) return;
    const { width, height } = canvasRef.current;
    const selectedShip = SHIPS.find(s => s.id === selectedShipId) || SHIPS[0];
    
    entitiesRef.current = [];
    particlesRef.current = [];
    floatingTextsRef.current = [];
    scoreRef.current = 0; setScore(0);
    waveRef.current = 1; spawnRateRef.current = SPAWN_RATE_INITIAL;
    gameStartTimeRef.current = Date.now();
    activeSkillsRef.current = [{ ...SKILL_DEFINITIONS['shotgun'], lastUsed: 0 } as ActiveSkill];
    
    modifiersRef.current = { 
      damageMult: 3.2, 
      fireRateMult: 1, 
      speedMult: 1, 
      maxLifeAdd: 0, 
      multishotChance: 0, 
      primaryWeapon: 'blaster' 
    };
    
    xpRef.current = 0; levelRef.current = 1; nextLevelXpRef.current = XP_BASE;
    setCurrentXp(0); setMaxXp(XP_BASE); setCurrentLevel(1);
    
    entitiesRef.current.push({
      id: 'player', pos: { x: width / 2, y: height / 2 }, vel: { x: 0, y: 0 }, radius: 15, color: selectedShip.color,
      life: selectedShip.stats.maxLife, maxLife: selectedShip.stats.maxLife, angle: 0, type: 'player', trail: [], hitTimer: 0
    });
    cameraRef.current = { x: 0, y: 0 };
  };

  const createParticles = (pos: Vector, color: string, count: number) => {
    for (let i = 0; i < count; i++) {
      particlesRef.current.push({
        id: `p_${Math.random()}`,
        pos: { ...pos },
        vel: { x: (Math.random() - 0.5) * 10, y: (Math.random() - 0.5) * 10 },
        life: 1.0,
        decay: Math.random() * 0.05 + 0.02,
        color,
        size: Math.random() * 3 + 1
      });
    }
  };

  const spawnEnemy = () => {
    const player = entitiesRef.current.find(e => e.type === 'player');
    if (!player) return;
    const angle = Math.random() * PI2;
    const ex = player.pos.x + Math.cos(angle) * 800;
    const ey = player.pos.y + Math.sin(angle) * 800;
    
    const canShoot = levelRef.current >= 2;
    const isShooter = canShoot && Math.random() > 0.6;
    
    const hpMult = 1 + (levelRef.current * 0.2);
    entitiesRef.current.push({
      id: `enemy_${Date.now()}_${Math.random()}`, pos: { x: ex, y: ey }, vel: { x: 0, y: 0 }, 
      radius: isShooter ? 16 : 14, color: isShooter ? '#ff2a6d' : '#4ade80',
      life: (isShooter ? 60 : 100) * hpMult, maxLife: (isShooter ? 60 : 100) * hpMult, angle: 0, 
      type: isShooter ? 'enemy_shooter' : 'enemy_chaser', scoreValue: 150 * levelRef.current, trail: [], hitTimer: 0,
      aiState: { mode: 'chasing', timer: 0, shotsFired: 0 }
    });
  };

  const addFloatingText = (pos: Vector, text: string, color: string = '#ffff00') => {
    floatingTextsRef.current.push({ id: `ft_${Math.random()}`, pos: { ...pos }, text, life: 1.0, color });
  };

  const spawnBullet = (pos: Vector, angle: number, isPlayer: boolean, damage: number) => {
    entitiesRef.current.push({
      id: `b_${Date.now()}`, pos: { ...pos },
      vel: { x: Math.cos(angle) * BULLET_SPEED * (isPlayer ? 1.2 : 0.6), y: Math.sin(angle) * BULLET_SPEED * (isPlayer ? 1.2 : 0.6) },
      radius: 6, color: isPlayer ? '#ffff00' : '#ff4444',
      life: PLAYER_BULLET_LIFETIME, maxLife: PLAYER_BULLET_LIFETIME, angle,
      type: isPlayer ? 'bullet_player' : 'bullet_enemy', damage, trail: []
    });
  };

  const checkLevelUp = () => {
    if (xpRef.current >= nextLevelXpRef.current) {
      xpRef.current -= nextLevelXpRef.current; 
      levelRef.current++;
      waveRef.current = levelRef.current; 
      nextLevelXpRef.current = Math.floor(nextLevelXpRef.current * XP_GROWTH);
      setCurrentXp(xpRef.current); setMaxXp(nextLevelXpRef.current); setCurrentLevel(levelRef.current);
      const pool = [...UPGRADES_POOL].sort(() => 0.5 - Math.random());
      setLevelUpOptions(pool.slice(0, 3)); 
      setStatus(GameStatus.LEVEL_UP);
      return true;
    }
    return false;
  };

  const getNearestEnemy = (pos: Vector) => {
    let nearest: Entity | null = null;
    let minDist = Infinity;
    for (const e of entitiesRef.current) {
      if (e.type.includes('enemy') && e.life > 0) {
        const d = dist(pos, e.pos);
        if (d < minDist) { minDist = d; nearest = e; }
      }
    }
    return nearest;
  };

  const update = (dt: number) => {
    if (!canvasRef.current || status !== GameStatus.PLAYING) return;
    
    const { width, height } = canvasRef.current;
    const now = performance.now();
    
    if (now - lastSpawnTime.current > spawnRateRef.current) {
      spawnEnemy(); lastSpawnTime.current = now; 
      spawnRateRef.current = Math.max(SPAWN_RATE_MIN, spawnRateRef.current - 15);
    }
    
    const player = entitiesRef.current.find(e => e.type === 'player'); 
    const mods = modifiersRef.current;

    if (player) {
      cameraRef.current.x += (player.pos.x - width / 2 - cameraRef.current.x) * 0.15;
      cameraRef.current.y += (player.pos.y - height / 2 - cameraRef.current.y) * 0.15;
      mouseWorldRef.current.x = mouseScreenRef.current.x + cameraRef.current.x;
      mouseWorldRef.current.y = mouseScreenRef.current.y + cameraRef.current.y;

      if (debugModeRef.current.autopilot) {
        const target = getNearestEnemy(player.pos);
        if (target) {
           const a = Math.atan2(target.pos.y - player.pos.y, target.pos.x - player.pos.x);
           player.angle = a;
           if (dist(player.pos, target.pos) > 200) { player.vel.x += Math.cos(a) * 0.7; player.vel.y += Math.sin(a) * 0.7; }
           mouseButtonsRef.current.left = true;
        }
      } else {
        const dir = { x: 0, y: 0 };
        if (keysRef.current['w']) dir.y -= 1; if (keysRef.current['s']) dir.y += 1;
        if (keysRef.current['a']) dir.x -= 1; if (keysRef.current['d']) dir.x += 1;
        player.vel.x += dir.x * 0.6 * mods.speedMult; player.vel.y += dir.y * 0.6 * mods.speedMult;
        player.angle = Math.atan2(mouseWorldRef.current.y - player.pos.y, mouseWorldRef.current.x - player.pos.x);
      }

      if (mouseButtonsRef.current.left && now - lastShotTime.current > 180 * mods.fireRateMult) {
          lastShotTime.current = now; 
          spawnBullet({x: player.pos.x + Math.cos(player.angle)*30, y: player.pos.y + Math.sin(player.angle)*30}, player.angle, true, 35 * mods.damageMult);
      }
      if (hpBarRef.current) hpBarRef.current.style.width = `${Math.max(0, (player.life / (player.maxLife + mods.maxLifeAdd)) * 100)}%`;
    }

    floatingTextsRef.current.forEach(ft => { ft.pos.y -= 1.8; ft.life -= 0.02; });
    floatingTextsRef.current = floatingTextsRef.current.filter(ft => ft.life > 0);

    entitiesRef.current.forEach(e => {
      e.pos.x += e.vel.x; e.pos.y += e.vel.y; e.vel.x *= FRICTION; e.vel.y *= FRICTION;
      if (e.hitTimer && e.hitTimer > 0) e.hitTimer -= dt;
      
      if (e.type.includes('bullet')) { 
          e.life -= dt; 
          if (e.life <= 0) e.life = 0;
      }
      
      if (player && e.type.includes('enemy')) {
          const ang = Math.atan2(player.pos.y - e.pos.y, player.pos.x - e.pos.x);
          e.angle = ang;
          const chasePower = e.type === 'enemy_shooter' ? 0.25 : 0.5;
          e.vel.x += Math.cos(ang) * chasePower; e.vel.y += Math.sin(ang) * chasePower;

          const d = dist(e.pos, player.pos);
          const minDist = e.radius + player.radius;
          if (d < minDist) {
             const overlap = (minDist - d);
             e.pos.x -= Math.cos(ang) * overlap;
             e.pos.y -= Math.sin(ang) * overlap;
             if (!debugModeRef.current.invincible) {
                player.life -= 0.8;
                player.hitTimer = HIT_FLASH_DURATION;
                if (player.life <= 0) handleGameOver();
             }
          }

          if (e.type === 'enemy_shooter' && now - (e.aiState!.timer || 0) > 1800) {
            spawnBullet(e.pos, ang, false, 15); e.aiState!.timer = now + Math.random() * 1000;
          }
      }
    });

    for (let i = entitiesRef.current.length - 1; i >= 0; i--) {
      const a = entitiesRef.current[i]; if (a.life <= 0) continue;
      for (let j = entitiesRef.current.length - 1; j >= 0; j--) {
        const b = entitiesRef.current[j]; if (i === j || b.life <= 0) continue;
        
        if (a.type === 'bullet_player' && b.type.includes('enemy') && dist(a.pos, b.pos) < a.radius + b.radius) {
            const dmg = debugModeRef.current.hitkill ? 999999 : (a.damage || 35);
            b.life -= dmg; 
            b.hitTimer = HIT_FLASH_DURATION;
            a.life = 0;
            
            const ang = Math.atan2(b.pos.y - a.pos.y, b.pos.x - a.pos.x);
            b.vel.x += Math.cos(ang) * 12;
            b.vel.y += Math.sin(ang) * 12;

            addFloatingText(b.pos, `${Math.round(dmg)}`);
            if (b.life <= 0) {
                scoreRef.current += (b.scoreValue || 100); setScore(scoreRef.current);
                xpRef.current += 50; setCurrentXp(xpRef.current); checkLevelUp();
                createParticles(b.pos, b.color, 12);
                shakeRef.current = 5;
            } 
        }
        if (a.type === 'bullet_enemy' && b.type === 'player' && dist(a.pos, b.pos) < a.radius + b.radius) {
            if (!debugModeRef.current.invincible) { 
              b.life -= 15; 
              b.hitTimer = HIT_FLASH_DURATION;
              const ang = Math.atan2(b.pos.y - a.pos.y, b.pos.x - a.pos.x);
              b.vel.x += Math.cos(ang) * 15;
              b.vel.y += Math.sin(ang) * 15;
              shakeRef.current = 15;
              if(b.life <= 0) handleGameOver(); 
            }
            a.life = 0;
            createParticles(a.pos, '#ff0000', 5);
        }
      }
    }
    entitiesRef.current = entitiesRef.current.filter(e => e.life > 0);
    particlesRef.current.forEach(p => {
      p.pos.x += p.vel.x; p.pos.y += p.vel.y; p.life -= p.decay;
    });
    particlesRef.current = particlesRef.current.filter(p => p.life > 0);
  };

  const draw = () => {
    if (!canvasRef.current) return; const ctx = canvasRef.current.getContext('2d'); if (!ctx) return;
    const { width, height } = canvasRef.current;
    if (shakeRef.current > 0) shakeRef.current *= 0.9;
    ctx.save();
    ctx.translate((Math.random()-0.5)*shakeRef.current, (Math.random()-0.5)*shakeRef.current);
    ctx.fillStyle = '#050505'; ctx.fillRect(0, 0, width, height);
    
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.08)'; ctx.lineWidth = 1;
    const gs = 100; const ox = -cameraRef.current.x % gs; const oy = -cameraRef.current.y % gs;
    ctx.beginPath();
    for(let x = ox - gs; x < width + gs; x += gs) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
    for(let y = oy - gs; y < height + gs; y += gs) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
    ctx.stroke();

    ctx.save(); ctx.translate(-cameraRef.current.x, -cameraRef.current.y);
    
    particlesRef.current.forEach(p => {
      ctx.save(); ctx.globalAlpha = p.life; ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.pos.x, p.pos.y, p.size, 0, PI2); ctx.fill();
      ctx.restore();
    });

    entitiesRef.current.forEach(e => {
      ctx.save(); ctx.translate(e.pos.x, e.pos.y);
      if (e.type.includes('enemy')) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.1)'; ctx.fillRect(-20, -40, 40, 6);
          ctx.fillStyle = '#00ff00'; ctx.fillRect(-20, -40, 40 * (e.life/e.maxLife), 6);
      }
      ctx.rotate(e.angle);
      const isHit = e.hitTimer && e.hitTimer > 0;
      ctx.fillStyle = isHit ? '#fff' : e.color;
      if (e.type === 'player' || e.type.includes('enemy')) {
         ctx.shadowBlur = isHit ? 25 : 12; ctx.shadowColor = isHit ? '#fff' : e.color;
         if (isHit) ctx.scale(1.2, 1.2);
         ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-16, 20); ctx.lineTo(-8, 0); ctx.lineTo(-16, -20); ctx.closePath(); ctx.fill();
      } else {
         ctx.beginPath(); ctx.arc(0,0,e.radius,0,PI2); ctx.fill();
      }
      ctx.restore();
    });
    
    floatingTextsRef.current.forEach(ft => {
      ctx.save(); ctx.globalAlpha = ft.life; ctx.fillStyle = ft.color; ctx.font = 'black 20px monospace';
      ctx.textAlign = 'center'; ctx.fillText(ft.text, ft.pos.x, ft.pos.y); ctx.restore();
    });
    ctx.restore(); ctx.restore();
    if (status === GameStatus.PLAYING) drawCursor(ctx, mouseScreenRef.current.x, mouseScreenRef.current.y, aimStyle);
  };

  const loop = (time: number) => { 
    const dt = time - lastTimeRef.current; lastTimeRef.current = time; 
    update(dt); draw(); requestRef.current = requestAnimationFrame(loop); 
  };

  useEffect(() => {
    const handleResize = () => { if (canvasRef.current) { canvasRef.current.width = window.innerWidth; canvasRef.current.height = window.innerHeight; } };
    window.addEventListener('resize', handleResize); handleResize();
    const onKeyDown = (e: KeyboardEvent) => {
        const key = e.key.toLowerCase();
        if (status === GameStatus.CHAT) {
          if (e.key === 'Enter') { if (chatValue.trim()) processCommand(chatValue); setChatValue(""); setStatus(GameStatus.PLAYING); lastTimeRef.current = performance.now(); }
          else if (e.key === 'Escape') { setChatValue(""); setStatus(GameStatus.PLAYING); lastTimeRef.current = performance.now(); }
          return;
        }
        keysRef.current[key] = true;
        if (e.key === 'Escape' && (status === GameStatus.PLAYING || status === GameStatus.PAUSED)) {
            if (status === GameStatus.PLAYING) { setStatus(GameStatus.PAUSED); setShowConfig(false); }
            else { setStatus(GameStatus.PLAYING); lastTimeRef.current = performance.now(); }
        }
        if (key === 't' && status === GameStatus.PLAYING) { setStatus(GameStatus.CHAT); e.preventDefault(); }
    };
    const onKeyUp = (e: KeyboardEvent) => keysRef.current[e.key.toLowerCase()] = false;
    const onMouseDown = (e: MouseEvent) => { if(status === GameStatus.PLAYING) { if(e.button===0) mouseButtonsRef.current.left=true; if(e.button===2) mouseButtonsRef.current.right=true; } };
    const onMouseUp = (e: MouseEvent) => { if(e.button===0) mouseButtonsRef.current.left=false; if(e.button===2) mouseButtonsRef.current.right=false; };
    window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousedown', onMouseDown); window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', (e) => { mouseScreenRef.current = { x: e.clientX, y: e.clientY }; });
    window.addEventListener('contextmenu', e => e.preventDefault());
    lastTimeRef.current = performance.now(); requestRef.current = requestAnimationFrame(loop);
    return () => {
       window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp);
       window.removeEventListener('mousedown', onMouseDown); window.removeEventListener('mouseup', onMouseUp);
       if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [status, chatValue]);

  const handleGameOver = async () => {
    setStatus(GameStatus.GAME_OVER);
    setLoadingBriefing(true);
    // Add credits based on score
    const earned = Math.floor(scoreRef.current / 100);
    const newTotal = credits + earned;
    setCredits(newTotal);
    localStorage.setItem('neon_credits', newTotal.toString());

    const msg = await generateBriefing(scoreRef.current, levelRef.current, (Date.now() - gameStartTimeRef.current)/1000);
    setBriefing(msg);
    setLoadingBriefing(false);
  };

  const drawCursor = (ctx: CanvasRenderingContext2D, x: number, y: number, style: AimStyle) => {
    ctx.save(); ctx.strokeStyle = '#00e5ff'; ctx.lineWidth = 2; ctx.translate(x, y);
    ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(18, 0); ctx.moveTo(0, -18); ctx.lineTo(0, 18); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 10, 0, PI2); ctx.stroke(); ctx.restore();
  };

  const applyUpgrade = (upgrade: Upgrade) => {
    if (upgrade.id === 'life_up') {
        const player = entitiesRef.current.find(e => e.type === 'player');
        if (player) {
            const heal = (player.maxLife + modifiersRef.current.maxLifeAdd) * 0.2;
            player.life = Math.min(player.life + heal, player.maxLife + modifiersRef.current.maxLifeAdd);
            addFloatingText(player.pos, `+${Math.round(heal)} HP`, '#00ff00');
        }
    } else {
        upgrade.apply(modifiersRef.current);
    }
    setStatus(GameStatus.PLAYING);
    lastTimeRef.current = performance.now();
  };

  return (
    <div className={`relative w-full h-screen bg-black overflow-hidden select-none ${status === GameStatus.PLAYING ? 'cursor-none' : ''}`}>
      <canvas ref={canvasRef} className="absolute inset-0 z-0" />
      
      {/* HUD TOPO: XP E ONDA */}
      {(status === GameStatus.PLAYING || status === GameStatus.CHAT || status === GameStatus.PAUSED) && (
        <div className="absolute top-0 left-0 w-full p-6 z-10 pointer-events-none flex flex-col items-center">
            <div className="w-full max-w-2xl flex items-center gap-6">
                <div className="text-yellow-400 font-black font-mono text-3xl drop-shadow-lg italic">LVL {currentLevel}</div>
                <div className="flex-1 h-4 bg-gray-900/60 rounded-full border border-gray-800 overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-yellow-600 to-yellow-200 transition-all duration-300" style={{ width: `${(currentXp / maxXp) * 100}%` }}></div>
                </div>
                <div className="text-cyan-400 font-black font-mono text-2xl whitespace-nowrap drop-shadow-lg">ONDA {waveRef.current}</div>
            </div>
            <div className="mt-2 text-4xl font-mono text-white font-bold drop-shadow-[0_0_12px_white]">{score.toString().padStart(8, '0')}</div>
        </div>
      )}

      {/* HUD BASE: VIDA E STATUS */}
      {(status === GameStatus.PLAYING || status === GameStatus.CHAT || status === GameStatus.PAUSED) && (
        <div className="absolute bottom-0 left-0 w-full p-12 z-10 pointer-events-none flex justify-between items-end">
            <div className="flex flex-col gap-4">
                <div className="flex items-center gap-5">
                    <div className="p-4 bg-red-950/40 border-2 border-red-500 rounded-xl"><Heart className="w-10 h-10 text-red-500 fill-red-500" /></div>
                    <div className="w-96 h-12 bg-gray-950/90 rounded-xl border-2 border-gray-800 overflow-hidden p-1.5 shadow-2xl">
                        <div ref={hpBarRef} className="h-full bg-gradient-to-r from-red-800 to-red-400 shadow-[0_0_25px_rgba(220,38,38,0.6)] transition-all duration-300 rounded-lg" style={{ width: '100%' }}></div>
                    </div>
                </div>
            </div>

            <div className="flex flex-col items-end gap-5">
                <div className="flex gap-5">
                    {activeSkillsRef.current.map((sk, i) => (
                        <div key={i} className="w-18 h-18 bg-gray-950 border-2 border-cyan-500 flex items-center justify-center rounded-2xl shadow-[0_0_40px_rgba(0,229,255,0.3)]">
                            <sk.icon className="w-10 h-10 text-cyan-400" />
                        </div>
                    ))}
                    {debugModeRef.current.autopilot && (
                      <div className="w-18 h-18 bg-purple-950/50 border-2 border-purple-400 flex items-center justify-center rounded-2xl animate-pulse">
                        <Navigation className="w-10 h-10 text-white" />
                      </div>
                    )}
                    {debugModeRef.current.invincible && (
                      <div className="w-18 h-18 bg-yellow-950/50 border-2 border-yellow-400 flex items-center justify-center rounded-2xl">
                        <ShieldCheck className="w-10 h-10 text-yellow-400" />
                      </div>
                    )}
                </div>
                <div className="text-cyan-500/50 font-mono text-sm uppercase tracking-[0.4em] italic">Press T for Terminal</div>
            </div>
        </div>
      )}

      {/* CONSOLE DE COMANDO */}
      {status === GameStatus.CHAT && (
        <div className="absolute inset-0 z-[60] flex flex-col items-center justify-center bg-black/80 backdrop-blur-xl pointer-events-auto">
          <div className="w-full max-w-4xl flex flex-col bg-gray-950 border-4 border-cyan-600 rounded-[32px] shadow-[0_0_120px_rgba(0,229,255,0.5)] overflow-hidden">
            <div className="p-6 bg-cyan-900/40 border-b border-cyan-600/50 flex justify-between items-center">
                <div className="flex items-center gap-4 text-cyan-300 font-black uppercase tracking-[0.4em] text-2xl italic"><Terminal className="w-8 h-8" /> Terminal de Comando</div>
                <div className="px-5 py-2 bg-red-600 text-white text-xs font-black rounded-lg animate-pulse shadow-lg">SIMULATION_FREEZE</div>
            </div>
            <div className="p-10 flex flex-col gap-4 max-h-[550px] overflow-y-auto font-mono text-lg">
              <div className="mb-8 p-6 bg-gray-900/80 border-2 border-gray-800 rounded-2xl">
                <div className="flex items-center gap-4 text-yellow-400 font-black mb-6 uppercase text-sm tracking-[0.3em] border-b border-yellow-400/20 pb-4"><Info className="w-6 h-6" /> Arquivos de Depuração</div>
                <div className="grid grid-cols-2 gap-x-12 gap-y-4">
                    {CHEAT_MANUAL.map((c, i) => <div key={i} className="text-sm group flex justify-between border-b border-gray-800 pb-1"><span className="text-cyan-400 font-bold group-hover:text-cyan-200 transition-colors">{c.cmd}</span> <span className="text-gray-500">{c.desc}</span></div>)}
                </div>
              </div>
              {chatLogs.map((log, i) => (
                <div key={i} className={`py-2 border-l-8 pl-6 ${log.type === 'info' ? 'text-cyan-300 border-cyan-600' : log.type === 'warn' ? 'text-yellow-400 border-yellow-500 italic' : log.type === 'err' ? 'text-red-400 border-red-500 font-black' : 'text-white border-gray-600'}`}>
                  {log.msg}
                </div>
              ))}
            </div>
            <div className="flex items-center px-10 py-8 bg-gray-900/95 border-t-2 border-cyan-600/50">
              <ChevronRight className="w-10 h-10 text-cyan-500 mr-5" />
              <input ref={chatInputRef} type="text" value={chatValue} onChange={(e) => setChatValue(e.target.value)} placeholder="Aguardando input tático..." className="flex-1 bg-transparent border-none outline-none text-cyan-100 font-mono text-3xl placeholder:text-gray-800" />
            </div>
          </div>
          <p className="mt-10 text-lg text-gray-500 font-mono tracking-[0.6em] uppercase animate-pulse">ENTER: Aplicar Código | ESC: Fechar Terminal</p>
        </div>
      )}

      {/* MENU PRINCIPAL */}
      {status === GameStatus.MENU && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/95 backdrop-blur-3xl pointer-events-auto cursor-default">
          <div className="max-w-4xl w-full p-20 border-4 border-cyan-500/20 bg-gray-950/50 rounded-[80px] text-center shadow-[0_0_200px_rgba(0,229,255,0.2)]">
            <h1 className="text-8xl font-black text-white mb-20 tracking-[0.2em] uppercase italic bg-gradient-to-b from-white via-cyan-400 to-cyan-900 bg-clip-text text-transparent drop-shadow-2xl">Neon Arrow</h1>
            
            <div className="flex flex-col gap-6 max-w-sm mx-auto">
              <button onClick={() => { spawnPlayer(); lastTimeRef.current = performance.now(); setStatus(GameStatus.PLAYING); }} className="group px-12 py-6 bg-cyan-500 hover:bg-cyan-400 text-black font-black text-3xl uppercase tracking-[0.3em] transition-all rounded-[32px] shadow-2xl shadow-cyan-500/30 hover:scale-105 active:scale-95 flex items-center justify-center gap-4">
                <Play className="w-8 h-8 fill-current" /> Iniciar
              </button>
              
              <button onClick={() => setStatus(GameStatus.SHIP_SELECT)} className="group px-12 py-5 border-4 border-gray-800 hover:border-cyan-500 text-gray-300 hover:text-cyan-400 font-black text-xl uppercase tracking-widest transition-all rounded-[28px] flex items-center justify-center gap-4">
                <Users className="w-6 h-6" /> Personagem
              </button>
              
              <button onClick={() => setStatus(GameStatus.SHOP)} className="group px-12 py-5 border-4 border-gray-800 hover:border-yellow-500 text-gray-300 hover:text-yellow-400 font-black text-xl uppercase tracking-widest transition-all rounded-[28px] flex items-center justify-center gap-4">
                <ShoppingBag className="w-6 h-6" /> Loja
              </button>
              
              <button onClick={() => setShowConfig(true)} className="group px-12 py-5 border-4 border-gray-800 hover:border-gray-400 text-gray-300 hover:text-white font-black text-xl uppercase tracking-widest transition-all rounded-[28px] flex items-center justify-center gap-4">
                <Settings className="w-6 h-6" /> Configurações
              </button>
            </div>
            
            <div className="mt-12 text-cyan-500/40 font-mono text-xs uppercase tracking-[0.4em]">Créditos: {credits}</div>
          </div>
        </div>
      )}

      {/* SELEÇÃO DE NAVE */}
      {status === GameStatus.SHIP_SELECT && (
        <div className="absolute inset-0 z-[60] flex items-center justify-center bg-black/90 backdrop-blur-3xl pointer-events-auto">
          <div className="max-w-6xl w-full p-12">
            <div className="flex justify-between items-center mb-16">
              <h2 className="text-6xl font-black text-white uppercase tracking-widest italic">Hangar</h2>
              <button onClick={() => setStatus(GameStatus.MENU)} className="text-gray-500 hover:text-white"><X className="w-12 h-12"/></button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {SHIPS.map(ship => (
                <button 
                  key={ship.id}
                  onClick={() => { setSelectedShipId(ship.id); setStatus(GameStatus.MENU); }}
                  className={`p-10 border-4 rounded-[40px] transition-all flex flex-col items-center group relative overflow-hidden ${selectedShipId === ship.id ? 'border-cyan-500 bg-cyan-500/10' : 'border-gray-800 bg-gray-900/40 hover:border-gray-500'}`}
                >
                  <div className="absolute top-4 right-4 text-xs font-mono text-gray-500">#{ship.id.toUpperCase()}</div>
                  <div className={`w-24 h-24 mb-8 flex items-center justify-center rounded-full bg-black border-2 border-gray-800 group-hover:scale-110 transition-transform`}>
                    <Rocket className="w-12 h-12" style={{ color: ship.color }} />
                  </div>
                  <h3 className="text-2xl font-black text-white mb-4 uppercase tracking-tighter">{ship.name}</h3>
                  <p className="text-gray-500 text-sm text-center mb-8 h-12 leading-relaxed">{ship.description}</p>
                  
                  <div className="w-full space-y-3 mb-8">
                    <div className="flex justify-between text-[10px] text-gray-400 font-black uppercase"><span>Vida</span><span>{ship.stats.maxLife}</span></div>
                    <div className="w-full h-1.5 bg-gray-800 rounded-full overflow-hidden"><div className="h-full bg-red-500" style={{ width: `${(ship.stats.maxLife/200)*100}%` }}></div></div>
                    <div className="flex justify-between text-[10px] text-gray-400 font-black uppercase"><span>Velocidade</span><span>{ship.stats.speed}</span></div>
                    <div className="w-full h-1.5 bg-gray-800 rounded-full overflow-hidden"><div className="h-full bg-blue-500" style={{ width: `${(ship.stats.speed/0.6)*100}%` }}></div></div>
                  </div>
                  
                  {selectedShipId === ship.id ? (
                    <div className="mt-auto px-6 py-2 bg-cyan-500 text-black font-black text-xs uppercase rounded-full">Selecionado</div>
                  ) : (
                    <div className="mt-auto px-6 py-2 border border-gray-700 text-gray-500 font-black text-xs uppercase rounded-full group-hover:text-white group-hover:border-white">Escolher</div>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* LOJA (STUB) */}
      {status === GameStatus.SHOP && (
        <div className="absolute inset-0 z-[60] flex items-center justify-center bg-black/90 backdrop-blur-3xl pointer-events-auto">
          <div className="max-w-4xl w-full p-20 border-4 border-yellow-500/20 bg-gray-950 rounded-[60px] text-center">
            <ShoppingBag className="w-24 h-24 text-yellow-500 mx-auto mb-10" />
            <h2 className="text-6xl font-black text-white mb-8 tracking-widest uppercase italic">Mercado Neon</h2>
            <p className="text-gray-500 font-mono text-lg mb-16 uppercase tracking-widest">Acesso restrito em versões Alpha</p>
            <div className="p-10 border-2 border-dashed border-gray-800 rounded-3xl text-gray-700 mb-12 italic">
              Novas naves, skins e armas permanentes em breve...
            </div>
            <button onClick={() => setStatus(GameStatus.MENU)} className="px-12 py-5 bg-yellow-600 text-white font-black rounded-2xl uppercase tracking-widest hover:bg-yellow-500">Voltar</button>
          </div>
        </div>
      )}

      {/* EVOLUÇÃO / LEVEL UP */}
      {status === GameStatus.LEVEL_UP && (
        <div className="absolute inset-0 z-[70] flex items-center justify-center bg-black/90 backdrop-blur-2xl pointer-events-auto">
          <div className="w-full max-w-6xl p-12">
            <div className="text-center mb-20">
              <h2 className="text-8xl font-black text-yellow-400 uppercase tracking-[0.3em] italic mb-6 drop-shadow-[0_0_40px_rgba(250,204,21,0.6)] animate-bounce">Evolução!</h2>
              <p className="text-cyan-400 font-mono tracking-[0.6em] uppercase text-xl italic">Upgrade de Hardware // ONDA {waveRef.current}</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
              {levelUpOptions.map((upgrade) => (
                <button
                  key={upgrade.id}
                  onClick={() => applyUpgrade(upgrade)}
                  className="flex flex-col items-center p-14 bg-gray-950 border-4 border-gray-800 rounded-[60px] hover:border-cyan-400 hover:scale-110 transition-all group shadow-[0_0_60px_rgba(0,0,0,0.8)] relative overflow-hidden"
                >
                  <div className="absolute inset-0 bg-gradient-to-b from-cyan-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                  <upgrade.icon className="w-20 h-20 text-white group-hover:text-cyan-400 mb-10 transition-all group-hover:rotate-12" />
                  <h3 className="text-3xl font-black mb-6 uppercase text-white tracking-tighter group-hover:text-cyan-300">{upgrade.name}</h3>
                  <p className="text-gray-500 text-lg text-center leading-relaxed font-mono italic">{upgrade.description}</p>
                  <div className={`mt-6 text-[10px] font-black uppercase px-4 py-1 rounded-full border border-gray-800 group-hover:border-cyan-500 transition-colors ${upgrade.rarity === 'legendary' ? 'text-orange-400' : upgrade.rarity === 'rare' ? 'text-cyan-400' : 'text-gray-500'}`}>
                    {upgrade.rarity}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CONFIGURAÇÕES / PAUSE OVERLAY */}
      {showConfig && (
        <div className="absolute inset-0 z-[80] flex items-center justify-center bg-black/80 backdrop-blur-2xl pointer-events-auto">
           <div className="p-16 border-4 border-cyan-500 bg-gray-950 rounded-[50px] w-full max-w-lg text-center shadow-[0_0_120px_rgba(0,229,255,0.4)]">
              <div className="flex justify-between items-center mb-12">
                <h2 className="text-5xl font-black text-cyan-400 uppercase tracking-widest italic">Ajustes</h2>
                <button onClick={() => setShowConfig(false)} className="text-gray-500 hover:text-white transition-colors"><X className="w-12 h-12"/></button>
              </div>
              <div className="flex flex-col gap-10 text-left">
                <div className="p-8 border-2 border-gray-800 rounded-3xl bg-gray-900/50 shadow-inner">
                  <p className="text-xs font-black text-gray-400 mb-6 tracking-[0.3em] uppercase text-center">Calibragem de Mira</p>
                  <div className="flex gap-5 justify-center">
                    {['crosshair', 'circle', 'dot'].map(s => (
                      <button key={s} onClick={() => setAimStyle(s as AimStyle)} className={`px-8 py-4 text-sm border-4 rounded-2xl font-black transition-all ${aimStyle === s ? 'border-cyan-400 text-cyan-400 bg-cyan-400/20 shadow-lg' : 'border-gray-800 text-gray-600 hover:border-gray-500'}`}>{s.toUpperCase()}</button>
                    ))}
                  </div>
                </div>
              </div>
              <button onClick={() => setShowConfig(false)} className="mt-14 w-full py-6 bg-cyan-600 text-white font-black rounded-2xl uppercase tracking-[0.3em] text-xl hover:bg-cyan-500 shadow-xl shadow-cyan-600/30">Aplicar Calibração</button>
           </div>
        </div>
      )}

      {/* MENU DE PAUSA (DURING PLAY) */}
      {status === GameStatus.PAUSED && !showConfig && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xl pointer-events-auto">
           <div className="p-16 border-4 border-cyan-500 bg-gray-950 rounded-[50px] w-full max-w-lg text-center shadow-[0_0_120px_rgba(0,229,255,0.4)]">
              <h2 className="text-6xl font-black text-white mb-14 tracking-[0.4em] uppercase italic drop-shadow-lg">Pausa</h2>
              <div className="flex flex-col gap-8">
                <button onClick={() => { setStatus(GameStatus.PLAYING); lastTimeRef.current = performance.now(); }} className="px-12 py-6 bg-cyan-500 text-black font-black uppercase tracking-widest text-2xl hover:bg-cyan-400 transition-all rounded-[24px] flex items-center justify-center gap-5 shadow-2xl"><Play className="w-9 h-9 fill-current"/> Retomar</button>
                <button onClick={() => setShowConfig(true)} className="px-12 py-6 border-4 border-gray-700 text-gray-300 hover:border-cyan-500 hover:text-cyan-400 font-black uppercase tracking-widest text-xl transition-all rounded-[24px] flex items-center justify-center gap-5"><Settings className="w-8 h-8"/> Opções</button>
                <button onClick={() => { spawnPlayer(); lastTimeRef.current = performance.now(); setStatus(GameStatus.PLAYING); }} className="px-12 py-6 border-4 border-yellow-800/50 text-yellow-500 hover:bg-yellow-900/10 font-black uppercase tracking-widest text-xl transition-all rounded-[24px] flex items-center justify-center gap-5"><RotateCcw className="w-8 h-8"/> Reboot</button>
                <button onClick={() => setStatus(GameStatus.MENU)} className="px-12 py-6 border-4 border-red-800/50 text-red-500 hover:bg-red-900/10 font-black uppercase tracking-widest text-xl transition-all rounded-[24px] flex items-center justify-center gap-5"><Home className="w-8 h-8"/> Menu</button>
              </div>
           </div>
        </div>
      )}
      
      {/* GAME OVER */}
      {status === GameStatus.GAME_OVER && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-red-950/60 backdrop-blur-3xl pointer-events-auto cursor-default">
          <div className="max-w-2xl w-full p-20 border-4 border-red-600 bg-gray-950 rounded-[64px] text-center shadow-[0_0_150px_rgba(239,68,68,0.5)]">
            <h2 className="text-7xl font-black text-red-600 mb-8 tracking-[0.3em] uppercase italic drop-shadow-[0_0_20px_rgba(0,0,0,1)]">Abatido</h2>
            <div className="flex justify-center gap-10 mb-10">
                <div className="text-center">
                    <p className="text-gray-500 text-xs uppercase tracking-widest mb-1">Score</p>
                    <p className="text-white text-4xl font-mono font-black">{score}</p>
                </div>
                <div className="text-center">
                    <p className="text-gray-500 text-xs uppercase tracking-widest mb-1">Onda</p>
                    <p className="text-white text-4xl font-mono font-black">{waveRef.current}</p>
                </div>
            </div>
            <div className="mb-14 p-8 bg-red-900/10 rounded-3xl border-2 border-red-600/20 shadow-inner">
                {loadingBriefing ? (
                    <div className="flex flex-col items-center gap-4">
                        <div className="w-10 h-10 border-4 border-red-600 border-t-transparent rounded-full animate-spin"></div>
                        <p className="text-xs text-red-500 font-mono animate-pulse uppercase">Recuperando Caixa Preta...</p>
                    </div>
                ) : (
                    <p className="text-gray-300 text-lg italic leading-relaxed font-serif">"{briefing}"</p>
                )}
            </div>
            <button onClick={() => { spawnPlayer(); lastTimeRef.current = performance.now(); setStatus(GameStatus.PLAYING); }} className="flex items-center justify-center gap-6 w-full px-12 py-8 bg-white text-black font-black tracking-[0.4em] uppercase text-2xl transition-all rounded-[32px] hover:bg-gray-200 shadow-2xl hover:scale-105 active:scale-95"><RotateCcw className="w-10 h-10" /> Rebuild</button>
            <button onClick={() => setStatus(GameStatus.MENU)} className="mt-10 text-gray-600 text-lg hover:text-white transition-colors uppercase tracking-[0.5em] font-black">Sair</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Game;
