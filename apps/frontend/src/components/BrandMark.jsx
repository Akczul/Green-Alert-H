import brandOriginal from '../assets/GreenAlert - logo principal.png';

// Encuadra el símbolo del original sin deformar ni reescalar el archivo de marca.
export default function BrandMark({ className = '', decorative = false }) {
  return (
    <svg
      className={className}
      viewBox="500 100 405 410"
      preserveAspectRatio="xMidYMid meet"
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : 'GreenAlert'}
      aria-hidden={decorative ? true : undefined}
      focusable="false"
    >
      <image href={brandOriginal} width="1408" height="768" />
    </svg>
  );
}
