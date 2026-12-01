export const THEMES = {
  neon: { name: 'Neon Arcade', c: ['#0e0c26', '#ff3ea5', '#29e7ff'] },
  vapor: { name: 'Vaporwave', c: ['#2b1055', '#ff71ce', '#01cdfe'] },
  terminal: { name: 'Hacker Terminal', c: ['#020a02', '#33ff66', '#a6ff00'] },
  y2k: { name: 'Y2K Chrome', c: ['#dfe9f3', '#3a7bd5', '#00a6c0'] },
  pixel: { name: 'Cozy Pixel', c: ['#2d1b2e', '#f77f00', '#fcbf49'] },
  midnight: { name: 'Midnight Glass', c: ['#020617', '#818cf8', '#38bdf8'] },
  candy: { name: 'Candy Pop', c: ['#ffe0f0', '#ff4fa3', '#7c4dff'] },
  blueprint: { name: 'Blueprint', c: ['#0b3d91', '#ffffff', '#9fd3ff'] },
  lava: { name: 'Lava Core', c: ['#1a0000', '#ff4500', '#ffb347'] },
  forest: { name: 'Mossy Forest', c: ['#0f2417', '#7bd389', '#e8d36b'] },
};
export const LAYOUTS = {
  classic: { name: 'Classic', desc: 'Sidebar + content, the way MySpace intended' },
  zine: { name: 'Zine', desc: 'One bold centered column' },
  arcade: { name: 'Arcade Cabinet', desc: 'Neon frame, pixel headings' },
  minimal: { name: 'Minimal', desc: 'Quiet, clean, no boxes' },
};
export function ThemePicker({ value, onChange }) {
  return (
    <div class="theme-swatch">
      {Object.entries(THEMES).map(([k, t]) => (
        <button type="button" key={k} class={value === k ? 'on' : ''} onClick={() => onChange(k)}>
          <div class="sw" style={{ background: t.c[0] }}><i style={{ background: t.c[1] }} /><i style={{ background: t.c[2] }} /></div>
          <span>{t.name}</span>
        </button>
      ))}
    </div>
  );
}
export function LayoutPicker({ value, onChange }) {
  return (
    <div class="source-picker">
      {Object.entries(LAYOUTS).map(([k, l]) => (
        <button type="button" key={k} class={value === k ? 'on' : ''} onClick={() => onChange(k)}><b>{l.name}</b><small>{l.desc}</small></button>
      ))}
    </div>
  );
}
