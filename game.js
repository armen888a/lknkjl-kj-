// Match-3 RPG — Neon Arena
(() => {
  'use strict';

  // ============================================================
  //  CONSTANTS
  // ============================================================
  const GRID = 8;
  const CELL = 70; // canvas is 560 / 8 = 70
  const PAD = 6;
  const COLORS = 5;
  const T = { RED: 0, GREEN: 1, YELLOW: 2, BLUE: 3, PURPLE: 4 };
  const COLOR_NAMES = ['red', 'green', 'yellow', 'blue', 'purple'];
  const COLOR_HEX = {
    0: { core: '#ff3a5e', glow: 'rgba(255, 58, 94, 0.65)',  edge: '#ffd0d6' }, // red
    1: { core: '#39ff88', glow: 'rgba(57, 255, 136, 0.65)', edge: '#d6ffe5' }, // green
    2: { core: '#ffe14a', glow: 'rgba(255, 225, 74, 0.65)', edge: '#fff7c8' }, // yellow
    3: { core: '#00f5ff', glow: 'rgba(0, 245, 255, 0.65)',  edge: '#d0fbff' }, // blue (cyan)
    4: { core: '#a259ff', glow: 'rgba(162, 89, 255, 0.65)', edge: '#e6d6ff' }, // purple
  };

  const WAVES = [
    { name: 'SLIME',   avatar: '🟢', hp: 40,  atk: 6,  cd: 5.5 },
    { name: 'GOBLIN',  avatar: '👺', hp: 65,  atk: 9,  cd: 5.0 },
    { name: 'WRAITH',  avatar: '👻', hp: 90,  atk: 12, cd: 4.5 },
    { name: 'GOLEM',   avatar: '🗿', hp: 130, atk: 16, cd: 4.0 },
    { name: 'DRAGON',  avatar: '🐉', hp: 200, atk: 22, cd: 3.5 },
  ];

  const HERO_MAX_HP = 100;

  const SWAP_MS = 160;
  const FALL_MS = 220;
  const POP_MS = 220;

  // ============================================================
  //  STATE
  // ============================================================
  const state = {
    screen: 'menu', // 'menu' | 'play' | 'over' | 'win'
    board: null,    // GRID x GRID, type or -1
    hero: { hp: HERO_MAX_HP, maxHp: HERO_MAX_HP, shield: 0 },
    enemy: null,
    waveIdx: 0,
    score: 0,
    selected: null, // {x, y}
    busy: false,
    anim: null,     // active animation descriptor
    lastT: 0,
  };

  // ============================================================
  //  DOM REFS
  // ============================================================
  const $ = (id) => document.getElementById(id);
  const canvas = $('board');
  const ctx = canvas.getContext('2d');
  const floatersEl = $('floaters');

  const els = {
    heroHp: $('heroHp'),
    heroMaxHp: $('heroMaxHp'),
    heroHpFill: $('heroHpFill'),
    shieldBadge: $('shieldBadge'),
    shieldVal: $('shieldVal'),
    enemyHp: $('enemyHp'),
    enemyMaxHp: $('enemyMaxHp'),
    enemyHpFill: $('enemyHpFill'),
    enemyName: $('enemyName'),
    enemyAvatar: $('enemyAvatar'),
    enemyCd: $('enemyCd'),
    enemyAtk: $('enemyAtk'),
    waveVal: $('waveVal'),
    scoreVal: $('scoreVal'),
    menu: $('menu'),
    gameover: $('gameover'),
    victory: $('victory'),
    goStats: $('goStats'),
    winStats: $('winStats'),
  };

  // ============================================================
  //  UTILITIES
  // ============================================================
  const rnd = (n) => Math.floor(Math.random() * n);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

  function setOverlay(name) {
    [els.menu, els.gameover, els.victory].forEach((el) => el.classList.add('hidden'));
    if (name === 'menu')     els.menu.classList.remove('hidden');
    if (name === 'over')     els.gameover.classList.remove('hidden');
    if (name === 'win')      els.victory.classList.remove('hidden');
  }

  // ============================================================
  //  BOARD LOGIC
  // ============================================================
  function generateBoard() {
    const b = Array.from({ length: GRID }, () => new Array(GRID).fill(-1));
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        let t;
        let tries = 0;
        do {
          t = rnd(COLORS);
          tries++;
        } while (tries < 20 && wouldStartMatch(b, x, y, t));
        b[y][x] = t;
      }
    }
    return b;
  }

  function wouldStartMatch(b, x, y, t) {
    if (x >= 2 && b[y][x - 1] === t && b[y][x - 2] === t) return true;
    if (y >= 2 && b[y - 1][x] === t && b[y - 2][x] === t) return true;
    return false;
  }

  function findMatches(b) {
    const marks = Array.from({ length: GRID }, () => new Array(GRID).fill(false));
    const groups = [];

    // Horizontal runs
    for (let y = 0; y < GRID; y++) {
      let runStart = 0;
      for (let x = 1; x <= GRID; x++) {
        if (x < GRID && b[y][x] === b[y][runStart] && b[y][x] !== -1) continue;
        const len = x - runStart;
        if (len >= 3 && b[y][runStart] !== -1) {
          const cells = [];
          for (let k = runStart; k < x; k++) {
            cells.push({ x: k, y });
            marks[y][k] = true;
          }
          groups.push({ type: b[y][runStart], size: len, cells, dir: 'h' });
        }
        runStart = x;
      }
    }
    // Vertical runs
    for (let x = 0; x < GRID; x++) {
      let runStart = 0;
      for (let y = 1; y <= GRID; y++) {
        if (y < GRID && b[y][x] === b[runStart][x] && b[y][x] !== -1) continue;
        const len = y - runStart;
        if (len >= 3 && b[runStart][x] !== -1) {
          const cells = [];
          for (let k = runStart; k < y; k++) {
            cells.push({ x, y: k });
            marks[k][x] = true;
          }
          groups.push({ type: b[runStart][x], size: len, cells, dir: 'v' });
        }
        runStart = y;
      }
    }

    return { groups, marks };
  }

  function hasAnyPossibleMove(b) {
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        // try swap right
        if (x + 1 < GRID) {
          [b[y][x], b[y][x + 1]] = [b[y][x + 1], b[y][x]];
          const ok = findMatches(b).groups.length > 0;
          [b[y][x], b[y][x + 1]] = [b[y][x + 1], b[y][x]];
          if (ok) return true;
        }
        // try swap down
        if (y + 1 < GRID) {
          [b[y][x], b[y + 1][x]] = [b[y + 1][x], b[y][x]];
          const ok = findMatches(b).groups.length > 0;
          [b[y][x], b[y + 1][x]] = [b[y + 1][x], b[y][x]];
          if (ok) return true;
        }
      }
    }
    return false;
  }

  function reshuffle(b) {
    const flat = [];
    for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) flat.push(b[y][x]);
    let attempts = 0;
    do {
      // Fisher-Yates
      for (let i = flat.length - 1; i > 0; i--) {
        const j = rnd(i + 1);
        [flat[i], flat[j]] = [flat[j], flat[i]];
      }
      for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) b[y][x] = flat[y * GRID + x];
      attempts++;
    } while (
      attempts < 30 &&
      (findMatches(b).groups.length > 0 || !hasAnyPossibleMove(b))
    );
  }

  // ============================================================
  //  COMBAT EFFECTS
  // ============================================================
  function applyMatchEffect(group, cascade) {
    const sizeBonus = group.size >= 5 ? 2.0 : group.size >= 4 ? 1.5 : 1.0;
    const cascadeMult = cascade; // 1, 2, 3...
    const baseUnits = group.size; // 3, 4, 5...
    const power = baseUnits * sizeBonus * cascadeMult;

    // Anchor floater position: average of cells (in canvas px → CSS %)
    const cx = group.cells.reduce((s, c) => s + c.x, 0) / group.cells.length;
    const cy = group.cells.reduce((s, c) => s + c.y, 0) / group.cells.length;
    const px = ((cx + 0.5) * CELL) / canvas.width * 100;
    const py = ((cy + 0.5) * CELL) / canvas.height * 100;

    const isCrit = group.size >= 4;

    switch (group.type) {
      case T.RED: {
        const dmg = Math.round(power * 4);
        state.enemy.hp = Math.max(0, state.enemy.hp - dmg);
        spawnFloater(`-${dmg}`, px, py, isCrit ? 'crit' : 'dmg');
        break;
      }
      case T.GREEN: {
        const heal = Math.round(power * 3);
        const before = state.hero.hp;
        state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp + heal);
        const real = state.hero.hp - before;
        if (real > 0) spawnFloater(`+${real}`, px, py, 'heal');
        break;
      }
      case T.YELLOW: {
        const sh = Math.round(power * 3);
        state.hero.shield += sh;
        spawnFloater(`🛡+${sh}`, px, py, 'shd');
        break;
      }
      case T.BLUE: {
        // mana → adds to score as "mana orbs"
        const m = Math.round(power * 2);
        state.score += m;
        spawnFloater(`+${m}`, px, py, 'mana');
        break;
      }
      case T.PURPLE: {
        const s = Math.round(power * 5);
        state.score += s;
        spawnFloater(`+${s}`, px, py, 'scr');
        break;
      }
    }

    // Match >=4 → parry: reset enemy CD
    if (group.size >= 4) {
      state.enemy.cd = state.enemy.cdMax;
    }
  }

  function spawnFloater(text, xPct, yPct, cls) {
    const f = document.createElement('div');
    f.className = `floater ${cls}`;
    f.textContent = text;
    f.style.left = `${xPct}%`;
    f.style.top = `${yPct}%`;
    floatersEl.appendChild(f);
    setTimeout(() => f.remove(), 1200);
  }

  // ============================================================
  //  ANIMATION HELPERS
  // ============================================================
  // Cell screen position
  function cellPx(x, y) {
    return { px: x * CELL, py: y * CELL };
  }

  // ============================================================
  //  RENDER
  // ============================================================
  function drawGem(cx, cy, type, alpha = 1, scale = 1) {
    if (type < 0 || type == null) return;
    const c = COLOR_HEX[type];
    const r = (CELL / 2 - PAD) * scale;

    ctx.save();
    ctx.globalAlpha = alpha;

    // outer glow
    const grad = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.4);
    grad.addColorStop(0, c.glow);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.4, 0, Math.PI * 2);
    ctx.fill();

    // core
    const coreGrad = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.1, cx, cy, r);
    coreGrad.addColorStop(0, '#ffffff');
    coreGrad.addColorStop(0.18, c.edge);
    coreGrad.addColorStop(0.55, c.core);
    coreGrad.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // ring
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // shine spot
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(cx - r * 0.38, cy - r * 0.42, r * 0.18, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawGrid() {
    ctx.save();
    ctx.strokeStyle = 'rgba(120, 130, 220, 0.10)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID; i++) {
      ctx.beginPath();
      ctx.moveTo(i * CELL, 0);
      ctx.lineTo(i * CELL, GRID * CELL);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * CELL);
      ctx.lineTo(GRID * CELL, i * CELL);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSelection() {
    if (!state.selected) return;
    const { x, y } = state.selected;
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 245, 255, 0.9)';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#00f5ff';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.roundRect(x * CELL + 3, y * CELL + 3, CELL - 6, CELL - 6, 12);
    ctx.stroke();
    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawGrid();

    const anim = state.anim;
    // Determine which cells to suppress (because they're being drawn by anim)
    const skip = new Set();
    if (anim && anim.type === 'swap') {
      skip.add(`${anim.a.x},${anim.a.y}`);
      skip.add(`${anim.b.x},${anim.b.y}`);
    }
    if (anim && anim.type === 'pop') {
      for (const c of anim.cells) skip.add(`${c.x},${c.y}`);
    }
    if (anim && anim.type === 'fall') {
      for (const m of anim.moves) skip.add(`${m.toX},${m.toY}`);
    }

    // Draw static board
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        if (skip.has(`${x},${y}`)) continue;
        const t = state.board[y][x];
        if (t < 0) continue;
        drawGem(x * CELL + CELL / 2, y * CELL + CELL / 2, t);
      }
    }

    // Animated layer
    if (anim) {
      const k = clamp(anim.t / anim.duration, 0, 1);
      const e = easeOutCubic(k);

      if (anim.type === 'swap') {
        const a = anim.a, b = anim.b;
        const ax = a.x * CELL + CELL / 2 + (b.x - a.x) * CELL * e;
        const ay = a.y * CELL + CELL / 2 + (b.y - a.y) * CELL * e;
        const bx = b.x * CELL + CELL / 2 + (a.x - b.x) * CELL * e;
        const by = b.y * CELL + CELL / 2 + (a.y - b.y) * CELL * e;
        drawGem(ax, ay, anim.typeA);
        drawGem(bx, by, anim.typeB);
      }

      if (anim.type === 'pop') {
        const scale = 1 + e * 0.3;
        const alpha = 1 - e;
        for (const c of anim.cells) {
          drawGem(c.x * CELL + CELL / 2, c.y * CELL + CELL / 2, c.type, alpha, scale);
        }
      }

      if (anim.type === 'fall') {
        for (const m of anim.moves) {
          const px = m.toX * CELL + CELL / 2;
          const py0 = m.fromY * CELL + CELL / 2;
          const py1 = m.toY * CELL + CELL / 2;
          const py = py0 + (py1 - py0) * e;
          drawGem(px, py, m.type);
        }
      }
    }

    drawSelection();
  }

  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  function updateHUD() {
    els.heroHp.textContent = state.hero.hp;
    els.heroMaxHp.textContent = state.hero.maxHp;
    els.heroHpFill.style.width = `${(state.hero.hp / state.hero.maxHp) * 100}%`;
    els.shieldVal.textContent = state.hero.shield;
    els.shieldBadge.classList.toggle('empty', state.hero.shield <= 0);

    if (state.enemy) {
      els.enemyHp.textContent = state.enemy.hp;
      els.enemyMaxHp.textContent = state.enemy.maxHp;
      els.enemyHpFill.style.width = `${(state.enemy.hp / state.enemy.maxHp) * 100}%`;
      els.enemyName.textContent = state.enemy.name;
      els.enemyAvatar.textContent = state.enemy.avatar;
      els.enemyCd.textContent = state.enemy.cd.toFixed(1);
      els.enemyAtk.textContent = state.enemy.atk;
    }

    els.waveVal.textContent = state.waveIdx + 1;
    els.scoreVal.textContent = state.score;
  }

  // ============================================================
  //  GAME FLOW
  // ============================================================
  function startGame() {
    state.hero = { hp: HERO_MAX_HP, maxHp: HERO_MAX_HP, shield: 0 };
    state.waveIdx = 0;
    state.score = 0;
    state.selected = null;
    state.busy = false;
    spawnEnemy(0);
    state.board = generateBoard();
    state.screen = 'play';
    setOverlay(null);
    updateHUD();
  }

  function spawnEnemy(idx) {
    const w = WAVES[idx];
    state.enemy = {
      name: w.name,
      avatar: w.avatar,
      hp: w.hp,
      maxHp: w.hp,
      atk: w.atk,
      cd: w.cd,
      cdMax: w.cd,
    };
  }

  async function onEnemyDefeated() {
    state.busy = true;
    state.waveIdx++;
    if (state.waveIdx >= WAVES.length) {
      state.screen = 'win';
      els.winStats.innerHTML =
        `Score: <strong>${state.score}</strong><br>` +
        `HP left: <strong>${state.hero.hp}</strong><br>` +
        `All waves defeated!`;
      setOverlay('win');
      state.busy = false;
      return;
    }
    spawnEnemy(state.waveIdx);
    updateHUD();
    // brief pause then resume
    await sleep(450);
    state.busy = false;
  }

  function gameOver() {
    state.screen = 'over';
    els.goStats.innerHTML =
      `Wave reached: <strong>${state.waveIdx + 1}</strong><br>` +
      `Score: <strong>${state.score}</strong>`;
    setOverlay('over');
  }

  function returnToMenu() {
    state.screen = 'menu';
    state.selected = null;
    setOverlay('menu');
  }

  // ============================================================
  //  ANIMATIONS (promises)
  // ============================================================
  function animate(desc, duration) {
    return new Promise((resolve) => {
      desc.t = 0;
      desc.duration = duration;
      desc.onDone = resolve;
      state.anim = desc;
    });
  }

  function tickAnim(dt) {
    const a = state.anim;
    if (!a) return;
    a.t += dt;
    if (a.t >= a.duration) {
      const done = a.onDone;
      state.anim = null;
      done && done();
    }
  }

  async function animateSwap(a, b) {
    const typeA = state.board[a.y][a.x];
    const typeB = state.board[b.y][b.x];
    await animate({ type: 'swap', a, b, typeA, typeB }, SWAP_MS);
    // commit
    state.board[a.y][a.x] = typeB;
    state.board[b.y][b.x] = typeA;
  }

  async function animatePop(cellsWithType) {
    await animate({ type: 'pop', cells: cellsWithType }, POP_MS);
  }

  async function animateFall(moves, newTopsByCol) {
    // moves: existing cells moving down — list of {fromY, toX, toY, type}
    // newTopsByCol: per-column array of types to spawn from above (negative rows)
    const allMoves = [...moves];
    // generate top-spawn cells: each new gem starts at fromY = -k-1, falls to its target
    for (const col of Object.keys(newTopsByCol)) {
      const x = +col;
      const types = newTopsByCol[col]; // top of array = lands first
      for (let i = 0; i < types.length; i++) {
        const toY = i; // lands at row i (topmost slots, in order)
        const fromY = -(types.length - i);
        allMoves.push({ fromY, toX: x, toY, type: types[i] });
      }
    }
    await animate({ type: 'fall', moves: allMoves }, FALL_MS);
  }

  // ============================================================
  //  CASCADE / MATCH RESOLUTION
  // ============================================================
  async function processCascades() {
    let cascade = 1;
    while (true) {
      const { groups } = findMatches(state.board);
      if (groups.length === 0) break;

      // Collect unique popped cells with type info
      const popped = [];
      const seen = new Set();
      for (const g of groups) {
        applyMatchEffect(g, cascade);
        for (const c of g.cells) {
          const key = `${c.x},${c.y}`;
          if (!seen.has(key)) {
            seen.add(key);
            popped.push({ x: c.x, y: c.y, type: state.board[c.y][c.x] });
          }
        }
      }

      // pop animation
      await animatePop(popped);

      // mark popped cells empty
      for (const c of popped) state.board[c.y][c.x] = -1;

      updateHUD();

      // check loss/win mid-cascade
      if (state.enemy.hp <= 0) {
        await sleep(150);
        await onEnemyDefeated();
        if (state.screen !== 'play') return;
      }
      if (state.hero.hp <= 0) {
        gameOver();
        return;
      }

      // gravity: collapse columns
      const moves = [];
      const newTops = {};
      for (let x = 0; x < GRID; x++) {
        // collect remaining gems from bottom up
        const stack = [];
        for (let y = GRID - 1; y >= 0; y--) {
          if (state.board[y][x] >= 0) stack.push({ y, type: state.board[y][x] });
        }
        // place them at bottom
        const newCol = new Array(GRID).fill(-1);
        for (let i = 0; i < stack.length; i++) {
          const targetY = GRID - 1 - i;
          newCol[targetY] = stack[i].type;
          if (stack[i].y !== targetY) {
            moves.push({ fromY: stack[i].y, toX: x, toY: targetY, type: stack[i].type });
          }
        }
        // generate new gems for the empty top slots
        const emptyTop = GRID - stack.length;
        if (emptyTop > 0) {
          newTops[x] = [];
          for (let i = 0; i < emptyTop; i++) {
            const t = rnd(COLORS);
            newCol[i] = t;
            newTops[x].push(t);
          }
        }
        // apply column
        for (let y = 0; y < GRID; y++) state.board[y][x] = newCol[y];
      }

      // Clear cells that are being animated (we will re-draw via anim layer)
      // We need to keep the data in board, but the renderer will skip animated ones.
      // We need to remember pre-anim positions for moves and new gems.
      // To make this work: temporarily blank the destination cells while anim plays,
      // then restore.
      const blanked = [];
      for (const m of moves) {
        blanked.push({ x: m.toX, y: m.toY, type: state.board[m.toY][m.toX] });
        state.board[m.toY][m.toX] = -1;
      }
      for (const x of Object.keys(newTops)) {
        const ix = +x;
        for (let i = 0; i < newTops[ix].length; i++) {
          const y = i;
          blanked.push({ x: ix, y, type: state.board[y][ix] });
          state.board[y][ix] = -1;
        }
      }

      await animateFall(moves, newTops);

      // restore
      for (const b of blanked) state.board[b.y][b.x] = b.type;

      cascade++;
    }

    // deadlock check
    if (!hasAnyPossibleMove(state.board)) {
      reshuffle(state.board);
    }
  }

  // ============================================================
  //  INPUT
  // ============================================================
  function canvasToCell(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const sx = (clientX - rect.left) * (canvas.width / rect.width);
    const sy = (clientY - rect.top) * (canvas.height / rect.height);
    const x = Math.floor(sx / CELL);
    const y = Math.floor(sy / CELL);
    if (x < 0 || y < 0 || x >= GRID || y >= GRID) return null;
    return { x, y };
  }

  async function attemptSwap(a, b) {
    if (state.busy) return;
    const adj = (Math.abs(a.x - b.x) + Math.abs(a.y - b.y)) === 1;
    if (!adj) {
      state.selected = b; // re-select
      return;
    }

    state.busy = true;
    state.selected = null;

    await animateSwap(a, b);

    const { groups } = findMatches(state.board);
    if (groups.length === 0) {
      // revert
      await animateSwap(a, b);
      state.busy = false;
      return;
    }

    await processCascades();

    state.busy = false;
  }

  function onCanvasClick(ev) {
    if (state.screen !== 'play' || state.busy) return;
    const cell = canvasToCell(ev.clientX, ev.clientY);
    if (!cell) return;

    if (!state.selected) {
      state.selected = cell;
      return;
    }
    if (state.selected.x === cell.x && state.selected.y === cell.y) {
      state.selected = null;
      return;
    }
    const a = state.selected;
    const b = cell;
    attemptSwap(a, b);
  }

  // Touch support: tap-tap (handled by click); also support drag-swap
  let touchStart = null;
  function onPointerDown(ev) {
    if (state.screen !== 'play' || state.busy) return;
    const cell = canvasToCell(ev.clientX, ev.clientY);
    if (!cell) return;
    touchStart = { ...cell, sx: ev.clientX, sy: ev.clientY };
  }
  function onPointerUp(ev) {
    if (state.screen !== 'play' || state.busy || !touchStart) { touchStart = null; return; }
    const cell = canvasToCell(ev.clientX, ev.clientY);
    const dx = ev.clientX - touchStart.sx;
    const dy = ev.clientY - touchStart.sy;
    const dist = Math.hypot(dx, dy);
    if (cell && dist > 16) {
      // drag swap
      const a = { x: touchStart.x, y: touchStart.y };
      let b;
      if (Math.abs(dx) > Math.abs(dy)) {
        b = { x: a.x + Math.sign(dx), y: a.y };
      } else {
        b = { x: a.x, y: a.y + Math.sign(dy) };
      }
      if (b.x >= 0 && b.x < GRID && b.y >= 0 && b.y < GRID) {
        state.selected = a;
        attemptSwap(a, b);
        touchStart = null;
        return;
      }
    }
    touchStart = null;
    // otherwise let click handler do tap-to-select
  }

  // ============================================================
  //  ENEMY TICK
  // ============================================================
  function tickEnemy(dt) {
    if (!state.enemy || state.busy) return;
    if (state.hero.hp <= 0 || state.enemy.hp <= 0) return;
    state.enemy.cd -= dt / 1000;
    if (state.enemy.cd <= 0) {
      // attack hero
      const raw = state.enemy.atk;
      let dmg = raw;
      if (state.hero.shield > 0) {
        const absorbed = Math.min(state.hero.shield, dmg);
        state.hero.shield -= absorbed;
        dmg -= absorbed;
        if (absorbed > 0) {
          spawnFloater(`🛡 ${absorbed} blocked`, 50, 50, 'shd');
        }
      }
      if (dmg > 0) {
        state.hero.hp = Math.max(0, state.hero.hp - dmg);
        spawnFloater(`-${dmg}`, 50, 50, 'dmg');
      }
      state.enemy.cd = state.enemy.cdMax;
      if (state.hero.hp <= 0) {
        gameOver();
      }
    }
  }

  // ============================================================
  //  MAIN LOOP
  // ============================================================
  function loop(now) {
    const dt = Math.min(50, now - state.lastT);
    state.lastT = now;

    if (state.screen === 'play') {
      tickAnim(dt);
      tickEnemy(dt);
      updateHUD();
      draw();
    } else if (state.board) {
      // still render board on overlays for context
      draw();
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawGrid();
    }

    requestAnimationFrame(loop);
  }

  // ============================================================
  //  EVENT WIRING
  // ============================================================
  function wireUI() {
    document.querySelectorAll('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const a = btn.dataset.action;
        if (a === 'start' || a === 'restart') startGame();
        if (a === 'menu') returnToMenu();
      });
    });

    canvas.addEventListener('click', onCanvasClick);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', () => { touchStart = null; });
  }

  // Polyfill for older browsers
  if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      this.beginPath();
      this.moveTo(x + rr, y);
      this.arcTo(x + w, y, x + w, y + h, rr);
      this.arcTo(x + w, y + h, x, y + h, rr);
      this.arcTo(x, y + h, x, y, rr);
      this.arcTo(x, y, x + w, y, rr);
      this.closePath();
      return this;
    };
  }

  // ============================================================
  //  INIT
  // ============================================================
  function init() {
    wireUI();
    setOverlay('menu');
    state.lastT = performance.now();
    requestAnimationFrame(loop);
  }

  init();
})();
