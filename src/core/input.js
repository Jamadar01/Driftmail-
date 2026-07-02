export class Input {
  constructor(domElement) {
    this.dom = domElement;
    this.keys = new Set();
    this.pressed = new Set();
    this.buttons = new Set();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheel = 0;
    this.dragging = false;
    this.locked = false;
    this.pressHandlers = new Map();
    this.lockHandlers = [];

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      this.pressed.add(e.code);
      const handlers = this.pressHandlers.get(e.code);
      if (handlers) handlers.forEach((fn) => fn());
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.buttons.clear();
    });

    domElement.addEventListener('mousedown', (e) => {
      this.buttons.add(e.button);
      // Drag-to-orbit only applies when the pointer isn't captured.
      if (!this.locked && (e.button === 0 || e.button === 2)) this.dragging = true;
    });
    window.addEventListener('mouseup', (e) => {
      this.buttons.delete(e.button);
      this.dragging = false;
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.locked && !this.dragging) return;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
    });
    domElement.addEventListener('contextmenu', (e) => e.preventDefault());
    domElement.addEventListener('wheel', (e) => {
      this.wheel += e.deltaY;
      e.preventDefault();
    }, { passive: false });

    // Click to capture the pointer for mouse-look; Esc releases it.
    domElement.addEventListener('click', () => {
      if (!this.locked) {
        try {
          domElement.requestPointerLock();
        } catch {
          // pointer lock unsupported — drag-orbit still works
        }
      }
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === domElement;
      this.buttons.clear();
      this.lockHandlers.forEach((fn) => fn(this.locked));
    });
  }

  isDown(code) {
    return this.keys.has(code);
  }

  mouseDown(button) {
    return this.buttons.has(button);
  }

  // True once per physical key press, then consumed.
  consumePress(code) {
    if (this.pressed.has(code)) {
      this.pressed.delete(code);
      return true;
    }
    return false;
  }

  onKeyPress(code, fn) {
    if (!this.pressHandlers.has(code)) this.pressHandlers.set(code, []);
    this.pressHandlers.get(code).push(fn);
  }

  onLockChange(fn) {
    this.lockHandlers.push(fn);
  }

  // WASD as {x, z} in camera-local terms: -z is forward.
  moveAxes() {
    const x = (this.isDown('KeyD') ? 1 : 0) - (this.isDown('KeyA') ? 1 : 0);
    const z = (this.isDown('KeyS') ? 1 : 0) - (this.isDown('KeyW') ? 1 : 0);
    return { x, z };
  }

  consumeMouseDelta() {
    const d = { x: this.mouseDX, y: this.mouseDY };
    this.mouseDX = 0;
    this.mouseDY = 0;
    return d;
  }

  consumeWheel() {
    const w = this.wheel;
    this.wheel = 0;
    return w;
  }

  // Call once at the end of each rendered frame.
  endFrame() {
    this.pressed.clear();
  }
}
