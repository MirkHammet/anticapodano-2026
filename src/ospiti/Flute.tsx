/** Flute di spumante, disegnato da noi. */
export function Flute({ pieno }: { pieno: boolean }) {
  return (
    <svg className="fi-flute" viewBox="16 4 68 206" role="img" aria-label={pieno ? 'Flute pieno' : 'Flute vuoto'}>
      <polygon points="71.0,14 71.0,21 71.0,28 70.9,35 70.8,42 70.6,49 70.2,56 69.8,63 69.2,70 68.4,77 67.5,84 66.4,91 65.1,98 63.7,105 62.0,112 60.1,119 58.0,126 54,137 46,137 42.0,126 39.9,119 38.0,112 36.3,105 34.9,98 33.6,91 32.5,84 31.6,77 30.8,70 30.2,63 29.8,56 29.4,49 29.2,42 29.1,35 29.0,28 29.0,21 29.0,14" fill="#e4f4fb"/>
      {pieno && (
        <g>
          <polygon points="68.0,30 67.8,42 67.3,55 66.4,68 65.0,80 63.2,92 60.7,105 57.5,118 53.7,130 46.3,130 42.5,118 39.3,105 36.8,92 35.0,80 33.6,68 32.7,55 32.2,42 32.0,30" fill="#f0b428"/>
          <polygon points="32.0,30 42.7,30 47,128 45,128" fill="#ffe08a"/>
          <circle cx="44" cy="118" r="1.6" fill="#fffbe0" stroke="#c88408" strokeWidth=".7"/>
          <circle cx="52" cy="104" r="2" fill="#fffbe0" stroke="#c88408" strokeWidth=".7"/>
          <circle cx="47" cy="92" r="1.5" fill="#fffbe0" stroke="#c88408" strokeWidth=".7"/>
          <circle cx="56" cy="84" r="2.2" fill="#fffbe0" stroke="#c88408" strokeWidth=".7"/>
          <circle cx="43" cy="74" r="1.8" fill="#fffbe0" stroke="#c88408" strokeWidth=".7"/>
          <circle cx="52" cy="66" r="2.4" fill="#fffbe0" stroke="#c88408" strokeWidth=".7"/>
          <circle cx="60" cy="58" r="1.7" fill="#fffbe0" stroke="#c88408" strokeWidth=".7"/>
          <circle cx="46" cy="52" r="2.3" fill="#fffbe0" stroke="#c88408" strokeWidth=".7"/>
          <circle cx="55" cy="44" r="2.6" fill="#fffbe0" stroke="#c88408" strokeWidth=".7"/>
          <circle cx="40" cy="42" r="1.8" fill="#fffbe0" stroke="#c88408" strokeWidth=".7"/>
          <path d="M32.0 30q3-7 8-4q4-6 10-2q5-5 10 0q6-3 7.9 6z" fill="#fff" stroke="#d8c080" strokeWidth="1"/>
        </g>
      )}
      <polygon points="71.0,14 71.0,21 71.0,28 70.9,35 70.8,42 70.6,49 70.2,56 69.8,63 69.2,70 68.4,77 67.5,84 66.4,91 65.1,98 63.7,105 62.0,112 60.1,119 58.0,126 54,137 46,137 42.0,126 39.9,119 38.0,112 36.3,105 34.9,98 33.6,91 32.5,84 31.6,77 30.8,70 30.2,63 29.8,56 29.4,49 29.2,42 29.1,35 29.0,28 29.0,21 29.0,14" fill="none" stroke="#203040" strokeWidth="3" strokeLinejoin="round"/>
      <path d="M35 24q-1 50 6 82" stroke="#fff" strokeWidth="4" fill="none" opacity=".9"/>
      <path d="M47 137h6l1.500 48q12 2 18 9q2 6-22 6t-22-6q6-7 18-9z" fill="#d4ecf6" stroke="#203040" strokeWidth="3" strokeLinejoin="round"/>
      <path d="M36 195q14 4 28 0" stroke="#fff" strokeWidth="2.500" fill="none"/>
    </svg>
  )
}
