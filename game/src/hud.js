// Canvas HUD: broadcast scoreboard (end, hammer, score), stone tracker,
// power and curl meters while aiming, sweep meter while the stone runs,
// and the skip's callouts as a lower-third banner.

import { TEAMS, MATCH } from './config.js';

export class Hud {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.callout = '';
    this.calloutUntil = 0;
    this.resize();
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth; this.h = window.innerHeight;
    this.canvas.width = this.w * dpr; this.canvas.height = this.h * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  say(text, seconds = 2.6) {
    this.callout = text;
    this.calloutUntil = performance.now() / 1000 + seconds;
  }

  panel(x, y, w, h, r = 12) {
    const g = this.ctx;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fillStyle = 'rgba(7,16,32,0.78)';
    g.fill();
    g.strokeStyle = 'rgba(140,190,255,0.45)';
    g.lineWidth = 1;
    g.stroke();
  }

  draw(state) {
    const g = this.ctx, W = this.w, H = this.h;
    g.clearRect(0, 0, W, H);
    if (state.phase === 'title') return;
    this.scoreboard(state, W);
    this.tracker(state, W);
    if (state.phase === 'aim' || state.phase === 'charge') this.aimMeters(state, W, H);
    if (state.phase === 'travel' && state.thrownBy === 0) this.sweepMeter(state, W, H);
    this.banner(W, H);
    if (state.phase === 'aim') {
      g.fillStyle = 'rgba(220,236,255,0.85)';
      g.font = '600 14px "Segoe UI", Arial, sans-serif';
      g.textAlign = 'center';
      g.fillText('Move mouse to aim · A / D set curl · hold SPACE or mouse for weight, release to throw', W / 2, H - 18);
    }
  }

  scoreboard(state, W) {
    const g = this.ctx;
    const w = 430, x = (W - w) / 2, y = 14;
    this.panel(x, y, w, 64);
    g.textAlign = 'center';
    g.fillStyle = '#8fc3ff';
    g.font = '700 12px "Segoe UI", Arial, sans-serif';
    g.fillText(`END ${state.end} OF ${MATCH.ends}`, W / 2, y + 19);
    // Team blocks with hammer marker.
    TEAMS.forEach((team, i) => {
      const cx = x + (i === 0 ? 105 : w - 105);
      g.fillStyle = team.css;
      g.beginPath(); g.arc(cx - 58, y + 42, 9, 0, 7); g.fill();
      g.fillStyle = '#fff';
      g.font = '800 19px "Segoe UI", Arial, sans-serif';
      g.textAlign = 'left';
      g.fillText(team.name, cx - 42, y + 49);
      g.font = '800 30px "Segoe UI", Arial, sans-serif';
      g.textAlign = 'right';
      g.fillText(String(state.score[i]), cx + 78, y + 52);
      if (state.hammer === i) {
        g.fillStyle = '#ffd34d';
        g.font = '800 10px "Segoe UI", Arial, sans-serif';
        g.textAlign = 'center';
        g.fillText('HAMMER', cx + (i === 0 ? -58 : 58), y + 63);
      }
    });
    g.fillStyle = 'rgba(220,236,255,0.6)';
    g.font = '700 16px "Segoe UI", Arial, sans-serif';
    g.textAlign = 'center';
    g.fillText('—', W / 2, y + 49);
  }

  tracker(state, W) {
    const g = this.ctx;
    const w = 430, x = (W - w) / 2, y = 86;
    this.panel(x, y, w, 40, 10);
    TEAMS.forEach((team, i) => {
      const thrown = state.thrownCount[i];
      for (let s = 0; s < MATCH.stonesPerEnd; s++) {
        const cx = x + 18 + i * 268 + s * 19;
        g.beginPath(); g.arc(cx, y + 20, 7.5, 0, 7);
        if (s < thrown) { g.fillStyle = 'rgba(120,140,165,0.35)'; g.fill(); }
        else {
          g.fillStyle = team.css; g.fill();
          g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 1.4; g.stroke();
        }
      }
    });
    g.fillStyle = 'rgba(220,236,255,0.75)';
    g.font = '600 12px "Segoe UI", Arial, sans-serif';
    g.textAlign = 'center';
    const turn = state.phase === 'travel' || state.phase === 'aiThink'
      ? (state.thrownBy === 0 ? 'RUNNING' : 'GOLD THROWS')
      : (state.turn === 0 ? 'YOUR THROW' : 'GOLD THROWS');
    g.fillText(turn, W / 2, y + 24);
  }

  aimMeters(state, W, H) {
    const g = this.ctx;
    const w = 340, x = (W - w) / 2, y = H - 132;
    this.panel(x, y, w, 92);
    // Weight meter with labelled zones.
    g.fillStyle = '#c4d8f2';
    g.font = '700 12px "Segoe UI", Arial, sans-serif';
    g.textAlign = 'left';
    g.fillText('WEIGHT', x + 16, y + 22);
    const bx = x + 16, bw = w - 32, by = y + 28;
    const zones = [[0, 0.34, '#3d6ea5'], [0.34, 0.52, '#57b26a'], [0.52, 0.72, '#e9c46a'], [0.72, 1, '#d83a34']];
    for (const [a, b, color] of zones) {
      g.fillStyle = color;
      g.fillRect(bx + a * bw, by, (b - a) * bw, 12);
    }
    const p = state.power;
    g.fillStyle = '#fff';
    g.fillRect(bx + p * bw - 2, by - 4, 4, 20);
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.font = '600 11px "Segoe UI", Arial, sans-serif';
    g.fillText('GUARD', bx + 8, by + 26);
    g.fillText('DRAW', bx + bw * 0.4, by + 26);
    g.fillText('HIT', bx + bw * 0.8, by + 26);
    // Curl indicator.
    g.fillStyle = '#c4d8f2';
    g.font = '700 12px "Segoe UI", Arial, sans-serif';
    g.fillText('CURL', x + 16, y + 82);
    const cx = x + w / 2;
    g.strokeStyle = 'rgba(180,210,245,0.6)';
    g.beginPath(); g.moveTo(cx - 80, y + 78); g.lineTo(cx + 80, y + 78); g.stroke();
    g.fillStyle = '#ffd34d';
    g.beginPath(); g.arc(cx + state.curl * 80, y + 78, 7, 0, 7); g.fill();
    g.fillStyle = 'rgba(220,236,255,0.8)';
    g.font = '600 11px "Segoe UI", Arial, sans-serif';
    g.textAlign = 'right'; g.fillText('◀ in', cx - 88, y + 82);
    g.textAlign = 'left'; g.fillText('out ▶', cx + 88, y + 82);
  }

  sweepMeter(state, W, H) {
    const g = this.ctx;
    const w = 340, x = (W - w) / 2, y = H - 92;
    this.panel(x, y, w, 52);
    g.fillStyle = '#c4d8f2';
    g.font = '700 12px "Segoe UI", Arial, sans-serif';
    g.textAlign = 'left';
    g.fillText(state.sweeping > 0.15 ? 'SWEEPING! HURRY!' : 'HOLD SPACE / MOUSE TO SWEEP', x + 16, y + 21);
    const bx = x + 16, bw = w - 32;
    g.fillStyle = 'rgba(120,160,210,0.3)';
    g.fillRect(bx, y + 28, bw, 12);
    g.fillStyle = state.sweeping > 0.15 ? '#ffd34d' : '#57b26a';
    g.fillRect(bx, y + 28, bw * Math.min(1, state.sweeping), 12);
  }

  banner(W, H) {
    if (!this.callout || performance.now() / 1000 > this.calloutUntil) return;
    const g = this.ctx;
    g.font = '800 34px "Segoe UI", Arial, sans-serif';
    const w = g.measureText(this.callout).width + 64;
    const x = (W - w) / 2, y = H * 0.205;
    this.panel(x, y, w, 58, 14);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.fillText(this.callout, W / 2, y + 40);
  }
}
