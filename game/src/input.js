// Player input: mouse aim line, A/D curl, hold-and-release weight,
// hold-to-sweep while the stone runs, camera and pause keys.

export class Input {
  constructor(handlers) {
    this.handlers = handlers;
    this.mouseX = 0.5;          // 0..1 across the window
    this.holding = false;       // mouse or space currently held
    this.keys = new Set();
    this.lastMouseMove = 0;
    this.wiggle = 0;            // recent mouse travel, feeds sweeping

    window.addEventListener('mousemove', e => {
      const x = e.clientX / window.innerWidth;
      this.wiggle = Math.min(1, this.wiggle + Math.abs(x - this.mouseX) * 6);
      this.mouseX = x;
      this.lastMouseMove = performance.now();
    });
    window.addEventListener('mousedown', e => {
      if (e.target.closest('#card')) return;
      this.holding = true;
      handlers.onPress();
    });
    window.addEventListener('mouseup', () => {
      if (this.holding) handlers.onRelease();
      this.holding = false;
    });
    window.addEventListener('keydown', e => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') { e.preventDefault(); this.holding = true; handlers.onPress(); }
      if (e.code === 'KeyC') handlers.onCamera();
      if (e.code === 'KeyP' || e.code === 'Escape') handlers.onPause();
      if (e.code === 'KeyH') handlers.onHelp();
    });
    window.addEventListener('keyup', e => {
      this.keys.delete(e.code);
      if (e.code === 'Space') { this.holding = false; handlers.onRelease(); }
    });
  }

  // Aim angle in radians from straight down the sheet, from mouse position
  // plus fine adjustment with the arrow keys.
  aimAngle(fine) {
    return (this.mouseX - 0.5) * 0.16 + fine;
  }

  curlKeys(dt) {
    let d = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) d -= dt * 1.6;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) d += dt * 1.6;
    return d;
  }

  // Sweeping strength 0..1: holding counts most, mouse wiggle tops it up.
  sweepLevel(dt) {
    this.wiggle = Math.max(0, this.wiggle - dt * 1.8);
    return this.holding ? Math.min(1, 0.72 + this.wiggle * 0.5) : this.wiggle * 0.55;
  }
}
