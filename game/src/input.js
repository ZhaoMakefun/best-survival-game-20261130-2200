// Keyboard and mouse input for Emberfall Hollow. One object owns every
// listener; the game loop reads it and consumes clicks once per frame.
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    // Codes pressed since the last frame, consumed once each: a quick tap
    // is never lost between animation frames.
    justPressed: new Set(),
    mouse: { x: 0, y: 0, down: false, clicked: false, clickX: 0, clickY: 0 },
    anyKey: false,
  };

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    input.keys.add(event.code);
    input.justPressed.add(event.code);
    input.anyKey = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.mouse.down = false;
  });

  function track(event) {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = event.clientX - rect.left;
    input.mouse.y = event.clientY - rect.top;
  }
  canvas.addEventListener('mousemove', track);
  canvas.addEventListener('mousedown', (event) => {
    track(event);
    input.mouse.down = true;
    input.mouse.clicked = true;
    input.mouse.clickX = input.mouse.x;
    input.mouse.clickY = input.mouse.y;
  });
  window.addEventListener('mouseup', () => {
    input.mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  input.pressed = (code) => input.keys.has(code);
  // True once per physical key press; the press is consumed here.
  input.consumePress = (code) => {
    if (!input.justPressed.has(code)) return false;
    input.justPressed.delete(code);
    return true;
  };
  input.moveVector = () => {
    let x = 0;
    let y = 0;
    if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) x -= 1;
    if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) x += 1;
    if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) y -= 1;
    if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      const len = Math.hypot(x, y);
      x /= len;
      y /= len;
    }
    return { x, y };
  };
  // A click is consumed once, by whoever handles it first this frame.
  input.takeClick = () => {
    if (!input.mouse.clicked) return null;
    input.mouse.clicked = false;
    return { x: input.mouse.clickX, y: input.mouse.clickY };
  };
  input.clearClick = () => {
    input.mouse.clicked = false;
  };
  input.endFrame = () => {
    input.anyKey = false;
    // Drop presses nothing consumed this frame, so a stale code can never
    // fire later. A keydown can only dispatch between frames, never
    // mid-update, so nothing is lost by clearing here.
    input.justPressed.clear();
  };
  return input;
}
