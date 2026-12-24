/** Gradients that the Aero skin paints icons with (see `styles/aero/icons.css`). */
const GRADIENTS = {
  gold: ["#fff3b8", "#f7cf5a", "#e3a520"],
  paper: ["#ffffff", "#eef6fd", "#c3dcf2"],
  blue: ["#d4f0ff", "#5db8f0", "#1877c4"],
  green: ["#e2fbc8", "#7fd063", "#2f9440"],
  red: ["#ffd5cc", "#f27563", "#c23324"],
  steel: ["#ffffff", "#d3dfe8", "#93a9bc"],
};

export function AeroIconDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}>
      {Object.entries(GRADIENTS).map(([name, [light, mid, dark]]) => (
        <linearGradient key={name} id={`aero-${name}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={light} />
          <stop offset="0.5" stopColor={mid} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
      ))}
    </svg>
  );
}
