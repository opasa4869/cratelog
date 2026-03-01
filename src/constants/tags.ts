export interface TagCategory {
  name: string;
  tags: string[];
}

export const INSTRUMENT_CATEGORIES: TagCategory[] = [
  { name: "Drums", tags: ["Kicks", "Snares", "Hats", "Open Hat", "Closed Hat", "Claps", "Toms", "Cymbals", "Breaks", "Fills", "Acoustic", "808"] },
  { name: "Vocals", tags: ["Female Vocals", "Male Vocals", "Vocal FX", "Spoken Word", "Vocoder", "Vocal Phrases", "Screams", "Vocal Shouts", "Whisper Vocals", "Dialogue"] },
  { name: "Percussion", tags: ["Shakers", "Conga", "Grooves", "Tambourine", "Bongos", "Cowbells", "Woodblock", "Bells", "Djembe", "Timbales", "Vibraphone"] },
  { name: "Synth", tags: ["Bass", "Leads", "Pads", "Arp", "Stabs", "Chords", "Plucks", "Analog", "FX", "Synth Melody"] },
  { name: "Brass and Woodwinds", tags: ["Saxophone", "Trumpet", "Trombone", "Flute", "Ensemble", "Synth", "Riffs", "Stabs", "Pads", "Harmonica", "Chords"] },
  { name: "Keys", tags: ["Piano", "Electric Piano", "Wurlitzer", "Organ", "Synth", "Clavinet", "Chords", "Keys Melody", "Stabs", "Classical"] },
  { name: "Guitar", tags: ["Electric", "Acoustic", "Clean", "Distorted", "Synth", "Chords", "Leads", "Guitar Melody", "Riffs", "Rhythm"] },
  { name: "Bass", tags: ["Synth", "Sub", "Analog", "Acoustic", "Electric", "Acid", "Saw", "Distorted", "Wobble", "Pulse"] },
  { name: "FX", tags: ["Noise", "Risers", "Downers", "Sweeps", "Impacts", "Atmospheres", "Textures", "Reverse", "Field Recordings", "FX Vocals"] },
  { name: "Strings", tags: ["Violin", "Cello", "Viola", "Bass", "Ensemble", "Orchestral", "Synth", "Pads", "Staccato", "Strings Melody", "Chords"] },
];

export const GENRE_CATEGORIES: TagCategory[] = [
  { name: "Hip Hop", tags: ["Hip Hop", "Trap", "R&B", "Pluggnb", "Rage", "Drill", "UK Drill", "Lo-Fi Hip Hop", "Boom Bap", "Brazilian Funk", "Soul", "Neo Soul", "Future Soul", "Reggaeton", "Dancehall", "Jersey Club", "Moombahton", "Future Bass", "Glitch Hop"] },
  { name: "House", tags: ["Techno", "House", "Tech House", "Deep House", "Nu Disco", "Afro House", "Amapiano", "Disco", "Electro", "Minimal Techno", "Dub Techno", "Hard Techno", "UK Garage", "Speed Garage", "Rave", "Melodic Techno", "French House", "Acid House", "Bass House", "Progressive House", "Melodic House", "Big Room House", "Hardstyle"] },
  { name: "Dance", tags: ["Pop", "EDM", "Indie Pop", "Afropop & Afrobeats", "Hyperpop", "Synth-Pop", "K-Pop", "Bedroom Pop", "Dream Pop", "Drift Phonk", "Trap EDM", "Trance", "Psytrance", "Eurodance", "Future House", "Fidget House", "Tropical House"] },
  { name: "Live Sounds", tags: ["Rock", "Indie Rock", "Indie Dance", "Jazz", "Blues", "Gospel", "Heavy Metal", "Funk", "Dub", "Reggae", "Afrobeat", "Folk", "Country", "Classical", "Shoegaze", "Emo", "Punk", "Post-Punk", "Bossa Nova", "Cumbia", "Salsa", "Flamenco", "Samba"] },
  { name: "Bass Music", tags: ["Drum and Bass", "Jungle", "Jump Up DnB", "Drumstep", "Breakbeat", "Dubstep", "Tearout Dubstep", "Grime", "Leftfield Bass"] },
  { name: "Electronic", tags: ["Downtempo", "Ambient", "Synthwave", "Chillout", "Indie Electronic", "Chillwave", "IDM", "Experimental", "Industrial", "Chiptune", "Trip Hop", "Footwork"] },
  { name: "Global", tags: ["African", "Asian", "Brazilian", "Caribbean", "Indian", "Latin American", "Middle Eastern", "South Asian"] },
  { name: "FX", tags: ["Cinematic", "Game Audio", "Songstarter"] },
];

export const ambiguousTags = new Set([
  "Bass", "Synth", "Leads", "Pads", "Stabs", "Chords",
  "Ensemble", "Riffs", "FX", "Acoustic", "Electric",
  "Distorted", "Analog", "Classical",
]);

function buildTagToParentMap(categories: TagCategory[]): Map<string, string> {
  const tagCategories = new Map<string, string[]>();
  for (const cat of categories) {
    for (const tag of cat.tags) {
      const existing = tagCategories.get(tag) || [];
      existing.push(cat.name);
      tagCategories.set(tag, existing);
    }
  }
  const result = new Map<string, string>();
  for (const [tag, parents] of tagCategories) {
    if (parents.length === 1) {
      result.set(tag, parents[0]);
    }
  }
  return result;
}

export const instrumentTagParents = buildTagToParentMap(INSTRUMENT_CATEGORIES);
export const genreTagParents = buildTagToParentMap(GENRE_CATEGORIES);

const LOOP_KEYWORDS = ['breaks', 'fills', 'grooves', 'arp', 'bpm'];
const ONESHOT_KEYWORDS = ['fx'];

/** Infer sample type from filename and duration. Returns null if manual decision needed. */
export function inferSampleType(
  filename: string,
  duration: number | null,
): 'oneshot' | 'loop' | null {
  // 1. Duration-based inference (highest priority)
  if (duration != null) {
    if (duration <= 3) return 'oneshot';
    if (duration >= 10) return 'loop';
  }

  // 2. Filename keyword fallback
  const lower = filename.toLowerCase();
  if (LOOP_KEYWORDS.some((kw) => lower.includes(kw))) return 'loop';
  if (ONESHOT_KEYWORDS.some((kw) => lower.includes(kw))) return 'oneshot';

  // 3. 3-10s or no duration info → manual
  return null;
}
