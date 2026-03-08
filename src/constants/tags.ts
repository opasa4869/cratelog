export interface TagCategory {
  name: string;
  tags: string[];
}

export const INSTRUMENT_CATEGORIES: TagCategory[] = [
  { name: "drums", tags: ["kicks", "snares", "hats", "open hat", "closed hat", "claps", "toms", "cymbals", "breaks", "fills", "acoustic", "808"] },
  { name: "vocals", tags: ["female vocals", "male vocals", "vocal fx", "spoken word", "vocoder", "vocal phrases", "screams", "vocal shouts", "whisper vocals", "dialogue"] },
  { name: "percussion", tags: ["shakers", "conga", "grooves", "tambourine", "bongos", "cowbells", "woodblock", "bells", "djembe", "timbales", "vibraphone"] },
  { name: "synth", tags: ["bass", "leads", "pads", "arp", "stabs", "chords", "plucks", "analog", "fx", "synth melody"] },
  { name: "brass and woodwinds", tags: ["saxophone", "trumpet", "trombone", "flute", "ensemble", "synth", "riffs", "stabs", "pads", "harmonica", "chords"] },
  { name: "keys", tags: ["piano", "electric piano", "wurlitzer", "organ", "synth", "clavinet", "chords", "keys melody", "stabs", "classical"] },
  { name: "guitar", tags: ["electric", "acoustic", "clean", "distorted", "synth", "chords", "leads", "guitar melody", "riffs", "rhythm"] },
  { name: "bass", tags: ["synth", "sub", "analog", "acoustic", "electric", "acid", "saw", "distorted", "wobble", "pulse"] },
  { name: "fx", tags: ["noise", "risers", "downers", "sweeps", "impacts", "atmospheres", "textures", "reverse", "field recordings", "fx vocals"] },
  { name: "strings", tags: ["violin", "cello", "viola", "bass", "ensemble", "orchestral", "synth", "pads", "staccato", "strings melody", "chords"] },
];

export const GENRE_CATEGORIES: TagCategory[] = [
  { name: "hip hop", tags: ["hip hop", "trap", "r&b", "pluggnb", "rage", "drill", "uk drill", "lo-fi hip hop", "boom bap", "brazilian funk", "soul", "neo soul", "future soul", "reggaeton", "dancehall", "jersey club", "moombahton", "future bass", "glitch hop"] },
  { name: "house", tags: ["techno", "house", "tech house", "deep house", "nu disco", "afro house", "amapiano", "disco", "electro", "minimal techno", "dub techno", "hard techno", "uk garage", "speed garage", "rave", "melodic techno", "french house", "acid house", "bass house", "progressive house", "melodic house", "big room house", "hardstyle"] },
  { name: "dance", tags: ["pop", "edm", "indie pop", "afropop & afrobeats", "hyperpop", "synth-pop", "k-pop", "bedroom pop", "dream pop", "drift phonk", "trap edm", "trance", "psytrance", "eurodance", "future house", "fidget house", "tropical house"] },
  { name: "live sounds", tags: ["rock", "indie rock", "indie dance", "jazz", "blues", "gospel", "heavy metal", "funk", "dub", "reggae", "afrobeat", "folk", "country", "classical", "shoegaze", "emo", "punk", "post-punk", "bossa nova", "cumbia", "salsa", "flamenco", "samba"] },
  { name: "bass music", tags: ["drum and bass", "jungle", "jump up dnb", "drumstep", "breakbeat", "dubstep", "tearout dubstep", "grime", "leftfield bass"] },
  { name: "electronic", tags: ["downtempo", "ambient", "synthwave", "chillout", "indie electronic", "chillwave", "idm", "experimental", "industrial", "chiptune", "trip hop", "footwork"] },
  { name: "global", tags: ["african", "asian", "brazilian", "caribbean", "indian", "latin american", "middle eastern", "south asian"] },
  { name: "fx", tags: ["cinematic", "game audio", "songstarter"] },
];

export const DESCRIPTOR_CATEGORIES: TagCategory[] = [
  { name: "sound character", tags: ["dry", "wet", "organic", "layered", "pitched", "live sound"] },
  { name: "vocal style", tags: ["acapella", "adlib", "harmony"] },
  { name: "sample style", tags: ["chops", "phrases"] },
  { name: "era", tags: ["70s", "80s", "90s"] },
];

export const ambiguousTags = new Set([
  "bass", "synth", "leads", "pads", "stabs", "chords",
  "ensemble", "riffs", "fx", "acoustic", "electric",
  "distorted", "analog", "classical",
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

/** Map of singular/plural variants → canonical tag form */
const TAG_ALIASES: Record<string, string> = {
  // singular → plural
  kick: "kicks", snare: "snares", hat: "hats", clap: "claps",
  tom: "toms", cymbal: "cymbals", cowbell: "cowbells", shaker: "shakers",
  bongo: "bongos", bell: "bells", timbale: "timbales",
  lead: "leads", pad: "pads", stab: "stabs", chord: "chords",
  pluck: "plucks", riff: "riffs",
  riser: "risers", downer: "downers", sweep: "sweeps",
  impact: "impacts", atmosphere: "atmospheres", texture: "textures",
  chop: "chops", phrase: "phrases", groove: "grooves", fill: "fills",
  break: "breaks", string: "strings",
  // plural → singular (where canonical is singular)
  noises: "noise",
};

/** Normalize a tag to its canonical form (lowercase + alias resolution) */
export function normalizeTag(tag: string): string {
  const lower = tag.toLowerCase();
  return TAG_ALIASES[lower] ?? lower;
}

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
