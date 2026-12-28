// 快捷鍵：存成 Tauri global-shortcut 認得的格式，例如 "Alt+Shift+B"
const DEFAULT_KEYS = {
  build: 'Alt+Shift+B', clear: 'Alt+Shift+C', settings: 'Alt+Shift+O',
  roll: '1', move: '2', tree: '3', decorate: '4', firework: '5', exit: 'Escape',
};
const IS_MAC = /Mac/.test(navigator.userAgent);

// 鍵盤事件 → "Ctrl+Shift+B"；只按修飾鍵時回傳 null
function comboOf(e) {
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return null;
  const parts = [];
  if (e.ctrlKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  if (e.metaKey) parts.push('Super');
  parts.push((e.code || e.key).replace(/^(Key|Digit)/, ''));
  return parts.join('+');
}

function prettyKey(k) {
  if (!k) return '未設定';
  const names = IS_MAC ? { Ctrl: '⌃', Alt: '⌥', Shift: '⇧', Super: '⌘', Escape: 'Esc' } : { Super: 'Win', Escape: 'Esc' };
  return k.split('+').map((p) => names[p] || p).join(IS_MAC ? '' : '+');
}
