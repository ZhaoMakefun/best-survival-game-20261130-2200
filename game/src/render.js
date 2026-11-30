// All drawing for Emberfall Hollow: the world, its creatures, the night
// lighting, the weather and the HUD, all procedural canvas work.
import { clamp, lerp, dist } from './rng.js';
import { nodeSpent } from './world.js';
import { ITEMS, HOTBAR, RECIPES, recipeAvailable } from './craft.js';

let lightCanvas = null;
let lightCtx = null;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12, 16, 22, 0.72)';
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 214, 140, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function drawGame(ctx, state, w, h, time) {
  const p = state.player;
  const cam = {
    x: clamp(p.x - w / 2, 0, Math.max(0, state.world.width - w)),
    y: clamp(p.y - h / 2, 0, Math.max(0, state.world.height - h)),
  };
  if (state.world.width < w) cam.x = (state.world.width - w) / 2;
  if (state.world.height < h) cam.y = (state.world.height - h) / 2;
  state.cam = cam;

  drawGround(ctx, state, cam, w, h, time);
  drawPond(ctx, state, cam, time);
  drawFlowers(ctx, state, cam, time);

  // Depth sort: nodes, structures, wolves and the player by their y.
  const drawables = [];
  for (const node of state.world.nodes) drawables.push({ y: node.y, kind: 'node', node });
  for (const s of state.structures) drawables.push({ y: s.y, kind: 'structure', s });
  for (const wolf of state.wolves) drawables.push({ y: wolf.y, kind: 'wolf', wolf });
  drawables.push({ y: p.y, kind: 'player' });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) {
    if (d.kind === 'node') drawNode(ctx, state, cam, d.node, time);
    else if (d.kind === 'structure') drawStructure(ctx, state, cam, d.s, time);
    else if (d.kind === 'wolf') drawWolf(ctx, state, cam, d.wolf, time);
    else drawPlayer(ctx, state, cam, time);
  }

  drawLighting(ctx, state, cam, w, h, time);
  if (state.rain > 0.05) drawRain(ctx, state, w, h, time);
  drawPrompts(ctx, state, cam, w, h);
  drawHUD(ctx, state, w, h, time);
  if (state.craftOpen) drawCraftPanel(ctx, state, w, h);
  if (state.phase === 'title') drawTitle(ctx, w, h, time);
  if (state.phase === 'over') drawGameOver(ctx, state, w, h, time);
}

function drawGround(ctx, state, cam, w, h, time) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  const day = state.daylight;
  g.addColorStop(0, `rgb(${Math.round(lerp(34, 96, day))}, ${Math.round(lerp(48, 128, day))}, ${Math.round(lerp(30, 62, day))})`);
  g.addColorStop(1, `rgb(${Math.round(lerp(24, 78, day))}, ${Math.round(lerp(38, 108, day))}, ${Math.round(lerp(24, 50, day))})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  for (const patch of state.world.patches) {
    const x = patch.x - cam.x;
    const y = patch.y - cam.y;
    if (x < -160 || y < -160 || x > w + 160 || y > h + 160) continue;
    ctx.fillStyle = patch.shade > 0
      ? `rgba(140, 170, 80, ${0.05 + patch.shade / 220})`
      : `rgba(20, 40, 20, ${0.05 - patch.shade / 220})`;
    ctx.beginPath();
    ctx.ellipse(x, y, patch.r, patch.r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // World edge: a dark tree line hems the hollow in.
  ctx.strokeStyle = 'rgba(10, 22, 12, 0.9)';
  ctx.lineWidth = 26;
  ctx.strokeRect(-cam.x - 13, -cam.y - 13, state.world.width + 26, state.world.height + 26);
}

function drawPond(ctx, state, cam, time) {
  const pond = state.world.pond;
  const x = pond.x - cam.x;
  const y = pond.y - cam.y;
  const day = state.daylight;
  const g = ctx.createRadialGradient(x, y, 10, x, y, pond.r);
  g.addColorStop(0, `rgb(${Math.round(lerp(30, 70, day))}, ${Math.round(lerp(70, 120, day))}, ${Math.round(lerp(110, 150, day))})`);
  g.addColorStop(1, `rgb(${Math.round(lerp(20, 46, day))}, ${Math.round(lerp(50, 88, day))}, ${Math.round(lerp(80, 110, day))})`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y, pond.r, pond.r * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(200, 220, 190, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(x, y, pond.r - 8, (pond.r - 8) * 0.72, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Ripples.
  ctx.strokeStyle = 'rgba(220, 240, 255, 0.25)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 3; i++) {
    const rr = ((time * 14 + i * 55) % 150) + 12;
    ctx.beginPath();
    ctx.ellipse(x, y, rr, rr * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawFlowers(ctx, state, cam, time) {
  const colors = ['#e8a0b4', '#f2e6a0', '#c9a0e8', '#f0f0f0'];
  for (const f of state.world.flowers) {
    const x = f.x - cam.x;
    const y = f.y - cam.y;
    if (x < -10 || y < -10 || x > 1300 || y > 800) continue;
    const sway = Math.sin(time * 1.2 + f.phase) * 2;
    ctx.strokeStyle = '#3f6b2f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + sway, y - 7);
    ctx.stroke();
    ctx.fillStyle = colors[f.hue];
    ctx.beginPath();
    ctx.arc(x + sway, y - 9, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawNode(ctx, state, cam, node, time) {
  const x = node.x - cam.x;
  const y = node.y - cam.y;
  if (x < -90 || y < -120 || x > 1370 || y > 840) return;
  const sway = Math.sin(time * 1.4 + node.phase) * 2;
  if (nodeSpent(node)) {
    if (node.kind === 'tree') {
      ctx.fillStyle = '#6b4a26';
      ctx.beginPath();
      ctx.ellipse(x, y, 16, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a4713a';
      ctx.beginPath();
      ctx.ellipse(x, y - 2, 12, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  switch (node.kind) {
    case 'tree': {
      ctx.fillStyle = '#5d3d1e';
      ctx.fillRect(x - 5, y - 26, 10, 30);
      const greens = ['#2e5d2a', '#3a7031', '#47853a'];
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = greens[i];
        ctx.beginPath();
        ctx.arc(x + sway * (i + 1) * 0.4, y - 34 - i * 20, 26 - i * 5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'rock': {
      ctx.fillStyle = '#8b9096';
      ctx.beginPath();
      ctx.moveTo(x - 20, y + 6);
      ctx.lineTo(x - 14, y - 20);
      ctx.lineTo(x + 8, y - 24);
      ctx.lineTo(x + 22, y + 2);
      ctx.lineTo(x + 12, y + 10);
      ctx.lineTo(x - 12, y + 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#a8adb2';
      ctx.beginPath();
      ctx.moveTo(x - 14, y - 20);
      ctx.lineTo(x + 8, y - 24);
      ctx.lineTo(x + 2, y - 6);
      ctx.lineTo(x - 10, y - 4);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'bush': {
      ctx.fillStyle = '#2f6b2a';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(x - 12 + i * 12 + sway * 0.3, y - 6 - (i % 2) * 6, 12, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#d84a6b';
      for (let i = 0; i < 5; i++) {
        const bx = x - 14 + (i * 7) % 28;
        const by = y - 14 + (i * 5) % 12;
        ctx.beginPath();
        ctx.arc(bx, by, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'mushroom': {
      ctx.fillStyle = '#e8dcc8';
      ctx.fillRect(x - 3, y - 10, 6, 12);
      ctx.fillStyle = '#c65a3a';
      ctx.beginPath();
      ctx.arc(x, y - 10, 11, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#f0e6d0';
      ctx.beginPath();
      ctx.arc(x - 4, y - 14, 2, 0, Math.PI * 2);
      ctx.arc(x + 5, y - 12, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'flint': {
      ctx.fillStyle = '#4a4846';
      ctx.beginPath();
      ctx.moveTo(x - 10, y + 4);
      ctx.lineTo(x - 2, y - 14);
      ctx.lineTo(x + 6, y - 6);
      ctx.lineTo(x + 12, y + 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#7a7672';
      ctx.beginPath();
      ctx.moveTo(x - 2, y - 14);
      ctx.lineTo(x + 6, y - 6);
      ctx.lineTo(x, y - 2);
      ctx.closePath();
      ctx.fill();
      break;
    }
    default: break;
  }
  // Remaining hits as small pips above the node.
  if (node.hp < node.maxHp) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < node.maxHp; i++) {
      ctx.beginPath();
      ctx.arc(x - (node.maxHp - 1) * 5 + i * 10, y - 62, 3, 0, Math.PI * 2);
      ctx.fillStyle = i < node.hp ? '#ffd68c' : 'rgba(255,255,255,0.25)';
      ctx.fill();
    }
  }
}

function drawStructure(ctx, state, cam, s, time) {
  const x = s.x - cam.x;
  const y = s.y - cam.y;
  if (s.type === 'campfire') {
    // Stone ring.
    ctx.fillStyle = '#7d838a';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 14, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Logs.
    ctx.strokeStyle = '#6b4a26';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - 12, y + 4);
    ctx.lineTo(x + 12, y - 6);
    ctx.moveTo(x + 12, y + 4);
    ctx.lineTo(x - 12, y - 6);
    ctx.stroke();
    if (s.fuel > 0) {
      // Flame: three flickering tongues.
      const flick = Math.sin(time * 13) * 2 + Math.sin(time * 29 + 1) * 1.5;
      const flames = [
        { w: 16, h: 30, color: '#ff7a2a' },
        { w: 11, h: 22, color: '#ffb347' },
        { w: 6, h: 14, color: '#ffe9a0' },
      ];
      for (const f of flames) {
        ctx.fillStyle = f.color;
        ctx.beginPath();
        ctx.moveTo(x - f.w / 2, y - 2);
        ctx.quadraticCurveTo(x - f.w / 2, y - f.h + flick, x + flick * 0.4, y - f.h - 6 + flick);
        ctx.quadraticCurveTo(x + f.w / 2, y - f.h + flick, x + f.w / 2, y - 2);
        ctx.closePath();
        ctx.fill();
      }
      // Embers rising.
      ctx.fillStyle = 'rgba(255, 180, 80, 0.8)';
      for (let i = 0; i < 4; i++) {
        const ey = y - 10 - ((time * 26 + i * 23) % 46);
        const ex = x + Math.sin(time * 5 + i * 2) * 6;
        ctx.globalAlpha = 1 - (y - 10 - ey) / 46;
        ctx.fillRect(ex, ey, 2.5, 2.5);
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = 'rgba(40, 40, 40, 0.8)';
      ctx.beginPath();
      ctx.ellipse(x, y, 10, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (s.type === 'leanto') {
    // A-frame of logs with a hide roof.
    ctx.strokeStyle = '#6b4a26';
    ctx.lineWidth = 6;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 18 - 16, y + 10);
      ctx.lineTo(x + i * 18, y - 30);
      ctx.moveTo(x + i * 18 + 16, y + 10);
      ctx.lineTo(x + i * 18, y - 30);
      ctx.stroke();
    }
    ctx.fillStyle = '#8a6a3f';
    ctx.beginPath();
    ctx.moveTo(x - 30, y + 10);
    ctx.lineTo(x, y - 34);
    ctx.lineTo(x + 30, y + 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a5814f';
    ctx.beginPath();
    ctx.moveTo(x - 22, y + 8);
    ctx.lineTo(x, y - 26);
    ctx.lineTo(x + 22, y + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y + 12, 26, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWolf(ctx, state, cam, wolf, time) {
  const x = wolf.x - cam.x;
  const y = wolf.y - cam.y;
  const bob = Math.sin(wolf.walkPhase) * 2;
  const dir = Math.cos(wolf.facing) >= 0 ? 1 : -1;
  ctx.save();
  ctx.translate(x, y + bob * 0.3);
  if (wolf.flash > 0) ctx.filter = 'brightness(2)';
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 8 - bob * 0.3, 20, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body, head, ears, tail.
  ctx.fillStyle = '#2c2f3a';
  ctx.beginPath();
  ctx.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-dir * 24, -2, 9, 4, dir * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(dir * 20, -6, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(dir * 14, -12);
  ctx.lineTo(dir * 17, -20);
  ctx.lineTo(dir * 21, -12);
  ctx.closePath();
  ctx.fill();
  // Legs.
  ctx.strokeStyle = '#23252e';
  ctx.lineWidth = 4;
  for (const lx of [-12, -4, 6, 14]) {
    const swing = Math.sin(wolf.walkPhase + lx) * 3;
    ctx.beginPath();
    ctx.moveTo(lx, 6);
    ctx.lineTo(lx + swing, 12);
    ctx.stroke();
  }
  // Glowing eyes.
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(dir * 22, -8, 2.2, 0, Math.PI * 2);
  ctx.arc(dir * 17, -8, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Health bar when hurt.
  if (wolf.hp < wolf.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x - 18, y - 30, 36, 5);
    ctx.fillStyle = '#e0503c';
    ctx.fillRect(x - 17, y - 29, 34 * (wolf.hp / wolf.maxHp), 3);
  }
}

function drawPlayer(ctx, state, cam, time) {
  const p = state.player;
  const x = p.x - cam.x;
  const y = p.y - cam.y;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 3 : Math.sin(time * 2) * 1;
  ctx.save();
  ctx.translate(x, y - bob);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 10 + bob, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (p.hurtFlash > 0) ctx.filter = 'brightness(2.2) sepia(1) hue-rotate(-40deg)';
  if (p.healFlash > 0) ctx.filter = 'brightness(1.5) hue-rotate(60deg)';
  // Spear in hand, angled by facing.
  if (p.spearEquipped) {
    ctx.save();
    ctx.rotate(p.facing + (p.swing > 0 ? -1.4 * (p.swing / p.swingMax) : 0.5));
    ctx.strokeStyle = '#8a6a3f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(30, 0);
    ctx.stroke();
    ctx.fillStyle = '#c9ccd2';
    ctx.beginPath();
    ctx.moveTo(30, 0);
    ctx.lineTo(40, -4);
    ctx.lineTo(40, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Cloak.
  ctx.fillStyle = '#4a6741';
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.quadraticCurveTo(13, -14, 12, 8);
  ctx.lineTo(-12, 8);
  ctx.quadraticCurveTo(-13, -14, 0, -26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#5d7f52';
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.quadraticCurveTo(8, -16, 7, 4);
  ctx.lineTo(-7, 4);
  ctx.quadraticCurveTo(-8, -16, 0, -26);
  ctx.closePath();
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = '#3c5535';
  ctx.beginPath();
  ctx.arc(0, -24, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8c9a0';
  ctx.beginPath();
  ctx.arc(Math.cos(p.facing) * 3, -23, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2c2418';
  ctx.beginPath();
  ctx.arc(Math.cos(p.facing) * 5, -24, 2.2, 0, Math.PI * 2);
  ctx.fill();
  // Torch in the off hand.
  if (p.torchLit) {
    const tx = -Math.sin(p.facing) * 14;
    const ty = -Math.cos(p.facing) * 4 - 6;
    ctx.strokeStyle = '#6b4a26';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tx, ty + 6);
    ctx.lineTo(tx, ty - 6);
    ctx.stroke();
    const fl = Math.sin(time * 15) * 2;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(tx - 4, ty - 6);
    ctx.quadraticCurveTo(tx, ty - 18 + fl, tx + 4, ty - 6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Gather progress ring, above the survivor.
  if (p.gathering) {
    const gx = x;
    const gy = y - 44;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.arc(gx, gy, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd68c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(gx, gy, 13, -Math.PI / 2, -Math.PI / 2 + p.gatherProgress * Math.PI * 2);
    ctx.stroke();
  }
}

function drawLighting(ctx, state, cam, w, h, time) {
  const darkness = clamp((1 - state.daylight) * 0.72, 0, 0.72) + state.rain * 0.08;
  if (darkness <= 0.02) return;
  if (!lightCanvas || lightCanvas.width !== w || lightCanvas.height !== h) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = w;
    lightCanvas.height = h;
    lightCtx = lightCanvas.getContext('2d');
  }
  lightCtx.clearRect(0, 0, w, h);
  lightCtx.fillStyle = `rgba(6, 8, 26, ${darkness})`;
  lightCtx.fillRect(0, 0, w, h);
  lightCtx.globalCompositeOperation = 'destination-out';
  const holes = [];
  // Lantern glow around the player.
  holes.push({ x: state.player.x - cam.x, y: state.player.y - cam.y, r: 110, a: 0.55 });
  if (state.player.torchLit) {
    holes.push({ x: state.player.x - cam.x, y: state.player.y - cam.y, r: 190, a: 0.8 });
  }
  for (const s of state.structures) {
    if (s.type === 'campfire' && s.fuel > 0) {
      const flick = 150 + Math.sin(time * 11) * 12 + Math.sin(time * 23) * 6;
      holes.push({ x: s.x - cam.x, y: s.y - cam.y, r: flick, a: 0.92 });
    }
  }
  for (const hole of holes) {
    const g = lightCtx.createRadialGradient(hole.x, hole.y, 8, hole.x, hole.y, hole.r);
    g.addColorStop(0, `rgba(0,0,0,${hole.a})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lightCtx.fillStyle = g;
    lightCtx.beginPath();
    lightCtx.arc(hole.x, hole.y, hole.r, 0, Math.PI * 2);
    lightCtx.fill();
  }
  lightCtx.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightCanvas, 0, 0);
}

function drawRain(ctx, state, w, h, time) {
  const drops = Math.floor(state.rain * 90);
  ctx.strokeStyle = 'rgba(180, 200, 230, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < drops; i++) {
    const seed = i * 137.5;
    const x = ((seed * 7 + time * 420) % (w + 40)) - 20;
    const y = ((seed * 13 + time * 700) % (h + 40)) - 20;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 4, y + 14);
  }
  ctx.stroke();
}

function drawPrompts(ctx, state, cam, w, h) {
  const p = state.player;
  const lines = [];
  const near = state.nearestNode;
  if (near && state.phase === 'playing') {
    lines.push(`E — gather ${near.kind === 'tree' ? 'wood' : near.kind === 'rock' ? 'stone' : near.kind}`);
  }
  const fire = state.structures.find((s) => s.type === 'campfire' && dist(p.x, p.y, s.x, s.y) < 90);
  if (fire && state.phase === 'playing') {
    if (fire.fuel <= 0) lines.push('Campfire is out — E feeds it wood');
    else lines.push(`Campfire fuel ${Math.round(fire.fuel)} — E feeds it wood`);
  }
  if (lines.length === 0) return;
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const text = lines.join('   ·   ');
  const tw = ctx.measureText(text).width;
  const x = w / 2;
  const y = h - 108;
  panel(ctx, x - tw / 2 - 14, y - 22, tw + 28, 30);
  ctx.fillStyle = '#ffe9b0';
  ctx.fillText(text, x, y);
  ctx.textAlign = 'left';
}

function bar(ctx, x, y, w, h, frac, color, label, value) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x + 2, y + 2, Math.max(0, (w - 4) * clamp(frac, 0, 1)), h - 4, 4);
  ctx.fill();
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, x + 8, y + h / 2 + 4);
  ctx.textAlign = 'right';
  ctx.fillText(String(Math.round(value)), x + w - 8, y + h / 2 + 4);
  ctx.textAlign = 'left';
}

function drawHUD(ctx, state, w, h, time) {
  const p = state.player;
  ctx.textAlign = 'left';
  // Vital bars, top-left.
  panel(ctx, 14, 14, 250, 96);
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillStyle = '#ffd68c';
  ctx.fillText('EMBERFALL HOLLOW', 26, 32);
  bar(ctx, 26, 40, 226, 16, p.hp / p.maxHp, '#d84a4a', 'HEALTH', p.hp);
  bar(ctx, 26, 60, 226, 16, p.hunger / p.maxHunger, '#e08a3c', 'HUNGER', p.hunger);
  bar(ctx, 26, 80, 226, 16, p.warmth / p.maxWarmth, '#4a90d8', 'WARMTH', p.warmth);

  // Day and time dial, top-centre.
  const cx = w / 2;
  panel(ctx, cx - 110, 14, 220, 44);
  const names = ['Dawn', 'Morning', 'Noon', 'Afternoon', 'Dusk', 'Night', 'Deep Night', 'Night'];
  const idx = Math.floor(state.timeOfDay * 8) % 8;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillStyle = '#ffe9b0';
  ctx.textAlign = 'center';
  ctx.fillText(`DAY ${state.day} — ${names[idx]}`, cx, 32);
  ctx.textAlign = 'left';
  // Sun/moon arc: the body rides the upper semicircle, dawn to dusk.
  const arcX = cx - 88;
  const arcY = 44;
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(arcX, arcY, 10, Math.PI, 0);
  ctx.stroke();
  const bodyAngle = Math.PI - ((state.timeOfDay % 0.5) * 2) * Math.PI;
  const sx = arcX + Math.cos(bodyAngle) * 10;
  const sy = arcY - Math.sin(bodyAngle) * 10;
  ctx.fillStyle = state.daylight > 0.4 ? '#ffd94a' : '#dfe8ff';
  ctx.beginPath();
  ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Objective, top-right.
  const obj = state.daylight > 0.35
    ? 'Gather by day — wood, stone, food'
    : 'Night falls — stay by the fire';
  ctx.font = '600 13px system-ui, sans-serif';
  const ow = ctx.measureText(obj).width;
  panel(ctx, w - ow - 40, 14, ow + 26, 30);
  ctx.fillStyle = state.daylight > 0.35 ? '#cfe8b0' : '#ffb0a0';
  ctx.fillText(obj, w - ow - 27, 34);
  if (state.rain > 0.3) {
    ctx.fillStyle = '#a8c8e8';
    ctx.fillText('Rain — warmth drains faster', w - 210, 62);
  }

  // Messages, bottom-left.
  ctx.font = '500 14px system-ui, sans-serif';
  let my = h - 130;
  for (let i = state.messages.length - 1; i >= 0; i--) {
    const m = state.messages[i];
    const age = time - m.at;
    if (age > 6) continue;
    ctx.globalAlpha = clamp(1 - (age - 4) / 2, 0.15, 1);
    ctx.fillStyle = '#f0e8d0';
    ctx.fillText(m.text, 18, my);
    my -= 20;
  }
  ctx.globalAlpha = 1;

  drawHotbar(ctx, state, w, h);
}

function drawHotbar(ctx, state, w, h) {
  const slot = 52;
  const gap = 6;
  const total = HOTBAR.length * slot + (HOTBAR.length - 1) * gap;
  const x0 = (w - total) / 2;
  const y0 = h - slot - 20;
  state.hotbarRects = [];
  for (let i = 0; i < HOTBAR.length; i++) {
    const id = HOTBAR[i];
    const x = x0 + i * (slot + gap);
    const count = state.inv[id] || 0;
    const selected = state.selectedItem === id;
    ctx.fillStyle = selected ? 'rgba(255, 214, 140, 0.9)' : 'rgba(12, 16, 22, 0.75)';
    roundRect(ctx, x, y0, slot, slot, 8);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd68c' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = selected ? 2.5 : 1.5;
    ctx.stroke();
    // Item swatch.
    ctx.fillStyle = ITEMS[id].color;
    ctx.beginPath();
    ctx.arc(x + slot / 2, y0 + 20, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ITEMS[id].name.slice(0, 7), x + slot / 2, y0 + 40);
    if (count > 0) {
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(String(count), x + slot - 6, y0 + 16);
    }
    ctx.textAlign = 'left';
    if (i < 9) {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.font = '600 10px system-ui, sans-serif';
      ctx.fillText(String(i + 1), x + 5, y0 + 12);
    }
    state.hotbarRects.push({ id, x, y: y0, w: slot, h: slot });
  }
  // Hint line under the bar.
  ctx.font = '500 12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(240, 232, 208, 0.75)';
  ctx.textAlign = 'center';
  ctx.fillText('WASD move · E gather / feed fire · SPACE attack · C craft · F use selected · M mute', w / 2, h - 6);
  ctx.textAlign = 'left';
}

function drawCraftPanel(ctx, state, w, h) {
  const pw = 330;
  const ph = 34 + RECIPES.length * 52;
  const x = w - pw - 16;
  const y = 96;
  panel(ctx, x, y, pw, ph);
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillStyle = '#ffd68c';
  ctx.fillText('CRAFT  (C to close)', x + 16, y + 24);
  state.craftRects = [];
  RECIPES.forEach((recipe, i) => {
    const ry = y + 34 + i * 52;
    const ok = recipeAvailable(state, recipe);
    ctx.fillStyle = ok ? 'rgba(120, 180, 90, 0.18)' : 'rgba(255,255,255,0.05)';
    roundRect(ctx, x + 8, ry, pw - 16, 46, 6);
    ctx.fill();
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillStyle = ok ? '#e8f0d0' : '#9aa0a8';
    ctx.fillText(`${i + 1}. ${recipe.name}`, x + 18, ry + 18);
    const cost = Object.entries(recipe.cost)
      .map(([id, n]) => `${n} ${ITEMS[id].name}`)
      .join(' + ');
    ctx.font = '500 12px system-ui, sans-serif';
    ctx.fillStyle = ok ? '#cfe8b0' : '#7d838a';
    ctx.fillText(cost + (recipe.needsFire ? '  · needs campfire' : ''), x + 18, ry + 36);
    ctx.fillStyle = ok ? '#ffd68c' : '#5a6068';
    ctx.textAlign = 'right';
    ctx.fillText(ok ? 'CRAFT' : '—', x + pw - 18, ry + 18);
    ctx.textAlign = 'left';
    state.craftRects.push({ recipe, x: x + 8, y: ry, w: pw - 16, h: 46 });
  });
}

function drawTitle(ctx, w, h, time) {
  ctx.fillStyle = 'rgba(6, 10, 16, 0.72)';
  ctx.fillRect(0, 0, w, h);
  const pulse = 0.6 + Math.sin(time * 2.4) * 0.4;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb347';
  ctx.font = '700 58px Georgia, serif';
  ctx.fillText('EMBERFALL HOLLOW', w / 2, h / 2 - 110);
  ctx.fillStyle = '#f0e8d0';
  ctx.font = '400 20px Georgia, serif';
  ctx.fillText('A survival game — gather by day, endure the night.', w / 2, h / 2 - 70);
  ctx.font = '500 16px system-ui, sans-serif';
  ctx.fillStyle = '#cfe8b0';
  const lines = [
    'WASD / arrows — move      E — gather wood, stone, berries',
    'SPACE or click — swing your spear      C — craft a campfire, torch, shelter',
    'F — use the selected item      M — mute',
    'Wolves hunt after dark. Fire keeps them back. Hunger never sleeps.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, w / 2, h / 2 - 20 + i * 26));
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffd68c';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText('— CLICK TO BEGIN —', w / 2, h / 2 + 130);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

function drawGameOver(ctx, state, w, h, time) {
  ctx.fillStyle = 'rgba(10, 4, 6, 0.78)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e0503c';
  ctx.font = '700 48px Georgia, serif';
  ctx.fillText('THE HOLLOW KEEPS YOU', w / 2, h / 2 - 60);
  ctx.fillStyle = '#f0e8d0';
  ctx.font = '400 20px Georgia, serif';
  ctx.fillText(`You survived ${state.day - 1} ${state.day - 1 === 1 ? 'day' : 'days'} — the wolves feast tonight.`, w / 2, h / 2 - 16);
  ctx.font = '500 16px system-ui, sans-serif';
  ctx.fillStyle = '#cfe8b0';
  ctx.fillText('Press R to try again', w / 2, h / 2 + 30);
  ctx.textAlign = 'left';
}
