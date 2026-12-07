// Kickoff Kings — input: keyboard (WASD / arrows) and mouse, read as one state.
// The game never reads the pointer anywhere else.

export function createInput(canvas) {
  const state = {
    up: false,
    down: false,
    left: false,
    right: false,
    sprint: false,
    shootHeld: false,
    shootPressed: false, // consumed by the game loop each frame
    passPressed: false, // consumed by the game loop each frame
    mouseX: 0,
    mouseY: 0,
    mouseSeen: false,
    anyKeyPressed: false, // consumed by the menu screens
  };

  const KEYMAP = {
    KeyW: 'up',
    ArrowUp: 'up',
    KeyS: 'down',
    ArrowDown: 'down',
    KeyA: 'left',
    ArrowLeft: 'left',
    KeyD: 'right',
    ArrowRight: 'right',
    ShiftLeft: 'sprint',
    ShiftRight: 'sprint',
    Space: 'shootHeld',
  };

  function canvasPoint(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((clientX - r.left) / r.width) * canvas.width,
      y: ((clientY - r.top) / r.height) * canvas.height,
    };
  }

  window.addEventListener('keydown', (e) => {
    const field = KEYMAP[e.code];
    if (field) {
      state[field] = true;
      if (e.code === 'Space') {
        if (!e.repeat) state.shootPressed = true;
        e.preventDefault();
      }
    }
    if (e.code === 'KeyX') state.passPressed = true;
    if (!e.repeat) state.anyKeyPressed = true;
  });

  window.addEventListener('keyup', (e) => {
    const field = KEYMAP[e.code];
    if (field) state[field] = false;
  });

  window.addEventListener('blur', () => {
    state.up = state.down = state.left = state.right = false;
    state.sprint = false;
    state.shootHeld = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    const p = canvasPoint(e.clientX, e.clientY);
    state.mouseX = p.x;
    state.mouseY = p.y;
    state.mouseSeen = true;
  });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    const p = canvasPoint(e.clientX, e.clientY);
    state.mouseX = p.x;
    state.mouseY = p.y;
    state.mouseSeen = true;
    state.passPressed = true;
  });

  // Keep the page from scrolling or selecting while the game has focus.
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  /** The movement vector from the held keys, normalised. */
  state.moveVector = () => {
    let x = (state.right ? 1 : 0) - (state.left ? 1 : 0);
    let y = (state.down ? 1 : 0) - (state.up ? 1 : 0);
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return { x, y };
  };

  /** Clear the one-frame presses after the game loop has read them. */
  state.endFrame = () => {
    state.shootPressed = false;
    state.passPressed = false;
    state.anyKeyPressed = false;
  };

  return state;
}
