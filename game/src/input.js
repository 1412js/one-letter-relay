// Keyboard and on-screen button input. The keyboard is the board: A-Z types a letter, Backspace
// deletes one, Enter plays the word, H asks for a hint and R restarts the round. Buttons in the
// rendered screens carry data-action attributes and are delegated here, so the renderer never has
// to know about callbacks. main.js decides what each action means on the current screen.

const LETTER = /^[a-z]$/i;

/**
 * Wire input to the callbacks supplied by main.js.
 * handlers: { onLetter(letter), onDelete(), onEnter(), onHint(), onRestart(), isCommand(letter) }
 *
 * Every a-z key types, including H and R: RUNT must be reachable from RENT. Shift+H and Shift+R
 * always run the hint and restart commands. A plain H or R also runs its command when main.js
 * says that letter cannot begin a legal next word (see isCommand). Returns a cleanup function.
 */
export function createInput(root, handlers) {
  function onKeyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const key = event.key;
    if (key === 'Enter') {
      event.preventDefault();
      handlers.onEnter();
      return;
    }
    if (key === 'Backspace') {
      event.preventDefault();
      handlers.onDelete();
      return;
    }
    if (key === 'h' || key === 'H' || key === 'r' || key === 'R') {
      event.preventDefault();
      if (event.repeat) return;
      const letter = key.toLowerCase();
      if (event.shiftKey || handlers.isCommand(letter)) {
        if (letter === 'h') handlers.onHint();
        else handlers.onRestart();
      } else {
        handlers.onLetter(letter);
      }
      return;
    }
    if (LETTER.test(key)) {
      event.preventDefault();
      if (!event.repeat) handlers.onLetter(key.toLowerCase());
    }
  }

  function onClick(event) {
    const target = event.target instanceof Element ? event.target.closest('[data-action]') : null;
    if (!target || !root.contains(target)) return;

    switch (target.dataset.action) {
      case 'start':
      case 'next':
      case 'again':
        handlers.onEnter();
        break;
      case 'hint':
        handlers.onHint();
        break;
      case 'restart':
        handlers.onRestart();
        break;
      default:
        break;
    }
  }

  window.addEventListener('keydown', onKeyDown);
  root.addEventListener('click', onClick);

  return function destroy() {
    window.removeEventListener('keydown', onKeyDown);
    root.removeEventListener('click', onClick);
  };
}
