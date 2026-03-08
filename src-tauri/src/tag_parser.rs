use once_cell::sync::Lazy;
use regex::Regex;
use crate::models::ParsedTags;

static LOOP_REGEX: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"(?i)\b(loops?|lps?|bpm)\b").unwrap()
});

static ONESHOT_REGEX: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"(?i)\b(oneshots?|one[_\- ]?shots?|shots?|1shots?)\b").unwrap()
});

static LOOP_FOLDER_REGEX: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"(?i)\b(phrases?|grooves?)\b").unwrap()
});

const INSTRUMENT_KEYWORDS: &[(&str, &str)] = &[
    // Drums / Percussion
    ("drum", "drums"), ("drums", "drums"),
    ("kick", "kicks"), ("kicks", "kicks"), ("bd", "kicks"), ("bass drum", "kicks"),
    ("snare", "snares"), ("snares", "snares"), ("sd", "snares"),
    ("hihat", "hats"), ("hi-hat", "hats"), ("hihats", "hats"), ("hi-hats", "hats"), ("hh", "hats"), ("hat", "hats"), ("hats", "hats"),
    ("clap", "claps"), ("claps", "claps"), ("clp", "claps"),
    ("rim", "rimshot"), ("rimshot", "rimshot"),
    ("cymbal", "cymbals"), ("cymbals", "cymbals"), ("cym", "cymbals"), ("crash", "crash"), ("ride", "ride"),
    ("tom", "toms"), ("toms", "toms"), ("perc", "percussion"), ("percussion", "percussion"),
    ("clave", "clave"), ("cowbell", "cowbells"), ("cowbells", "cowbells"), ("shaker", "shakers"), ("shakers", "shakers"),
    ("tambourine", "tambourine"), ("bongo", "bongos"), ("bongos", "bongos"), ("conga", "conga"),
    // Bass
    ("bass", "bass"), ("sub", "sub"), ("808", "808"),
    // Synth / Keys
    ("synth", "synth"), ("synths", "synth"), ("pad", "pads"), ("pads", "pads"), ("lead", "leads"), ("leads", "leads"), ("arp", "arp"),
    ("pluck", "plucks"), ("plucks", "plucks"), ("keys", "keys"), ("piano", "piano"), ("ep", "electric piano"),
    ("organ", "organ"), ("wurli", "wurlitzer"), ("rhodes", "rhodes"),
    ("stab", "stabs"), ("stabs", "stabs"),
    ("chord", "chords"), ("chords", "chords"),
    ("riff", "riffs"), ("riffs", "riffs"),
    // Guitar / Strings
    ("guitar", "guitar"), ("gtr", "guitar"), ("strings", "strings"), ("string", "strings"),
    ("violin", "violin"), ("cello", "cello"), ("viola", "viola"),
    // Brass / Wind
    ("brass", "brass"), ("horn", "horn"), ("trumpet", "trumpet"),
    ("sax", "saxophone"), ("flute", "flute"),
    // Vocal
    ("vocal", "vocals"), ("vocals", "vocals"), ("vox", "vocals"), ("choir", "choir"), ("chant", "chant"),
    // FX
    ("fx", "fx"), ("riser", "risers"), ("risers", "risers"), ("impact", "impacts"), ("impacts", "impacts"), ("foley", "foley"),
    ("atmosphere", "atmospheres"), ("atmospheres", "atmospheres"), ("atmo", "atmospheres"), ("texture", "textures"), ("textures", "textures"),
    ("noise", "noise"), ("sweep", "sweeps"), ("sweeps", "sweeps"),
];

const GENRE_KEYWORDS: &[(&str, &str)] = &[
    ("trap", "trap"),
    ("house", "house"),
    ("techno", "techno"),
    ("trance", "trance"),
    ("dubstep", "dubstep"),
    ("drum and bass", "drum & bass"), ("dnb", "drum & bass"), ("d&b", "drum & bass"),
    ("hip hop", "hip-hop"), ("hiphop", "hip-hop"), ("hip-hop", "hip-hop"),
    ("rnb", "r&b"), ("r&b", "r&b"),
    ("jazz", "jazz"),
    ("funk", "funk"),
    ("soul", "soul"),
    ("reggae", "reggae"),
    ("afrobeat", "afrobeat"), ("afro", "afrobeat"),
    ("latin", "latin"),
    ("pop", "pop"),
    ("rock", "rock"),
    ("metal", "metal"),
    ("ambient", "ambient"),
    ("cinematic", "cinematic"),
    ("lo-fi", "lo-fi"), ("lofi", "lo-fi"),
    ("future bass", "future bass"),
    ("garage", "garage"),
    ("uk garage", "uk garage"),
    ("drill", "drill"),
    ("phonk", "phonk"),
    ("edm", "edm"),
    ("dance", "dance"),
];

fn is_valid_musical_key(s: &str) -> bool {
    let s_lower = s.to_lowercase();
    let note_part: &str = if s_lower.len() >= 2 && (s_lower.chars().nth(1) == Some('#') || s_lower.chars().nth(1) == Some('b')) {
        &s_lower[..2]
    } else {
        &s_lower[..1]
    };

    let valid_notes = ["a", "b", "c", "d", "e", "f", "g",
                       "a#", "bb", "c#", "db", "d#", "eb", "f#", "gb", "g#", "ab"];
    valid_notes.contains(&note_part)
}

pub fn parse_filename(filename: &str) -> ParsedTags {
    // Remove extension
    let stem = std::path::Path::new(filename)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or(filename);

    let normalized = stem.replace(['_', '-', '.'], " ").to_lowercase();

    // Extract BPM
    let bpm = extract_bpm(stem);

    // Extract Key
    let key_note = extract_key(stem, &normalized);

    // Extract Type (loop/oneshot)
    // If no explicit type keyword found but BPM is present (40-220), treat as loop
    let sample_type = extract_type(&normalized).or_else(|| {
        if bpm.is_some() {
            Some("loop".to_string())
        } else {
            None
        }
    });

    // Extract Instruments
    let instruments = extract_keywords(&normalized, INSTRUMENT_KEYWORDS);

    // Extract Genres
    let genres = extract_keywords(&normalized, GENRE_KEYWORDS);

    ParsedTags {
        bpm,
        key_note,
        sample_type,
        instruments,
        genres,
    }
}

fn extract_bpm(input: &str) -> Option<f64> {
    // Pattern 1: explicit "bpm" suffix like "120bpm" or "bpm120"
    let bpm_explicit = Regex::new(r"(?i)(\d{2,3})\s*bpm|bpm\s*(\d{2,3})").unwrap();
    if let Some(caps) = bpm_explicit.captures(input) {
        let val_str = caps.get(1).or_else(|| caps.get(2)).map(|m| m.as_str())?;
        if let Ok(v) = val_str.parse::<f64>() {
            if v >= 50.0 && v <= 300.0 {
                return Some(v);
            }
        }
    }

    // Pattern 2: standalone 2-3 digit numbers that look like BPM (40-220 range)
    let num_regex = Regex::new(r"(?:^|[_\s\-])(\d{2,3})(?:[_\s\-]|$)").unwrap();
    for caps in num_regex.captures_iter(input) {
        if let Some(m) = caps.get(1) {
            if let Ok(v) = m.as_str().parse::<f64>() {
                if v >= 40.0 && v <= 220.0 {
                    return Some(v);
                }
            }
        }
    }

    None
}

fn extract_key(original: &str, normalized: &str) -> Option<String> {
    // Pattern 1: note+scale directly attached (Am, Dmin, C#maj, Bb, etc.)
    let re1 = Regex::new(r"(?i)(?:^|[_\s\-])([A-G][#b]?(?:m(?:in(?:or)?)?|maj(?:or)?))(?:[_\s\-]|$)").unwrap();
    for caps in re1.captures_iter(original) {
        if let Some(m) = caps.get(1) {
            let key_str = m.as_str();
            if is_valid_musical_key(key_str) {
                return Some(normalize_key(key_str));
            }
        }
    }

    // Pattern 2: note + separator + scale (e.g., D_Minor, D_MIN, Eb_Major)
    let re2 = Regex::new(r"(?i)(?:^|[_\s\-])([A-G][#b]?)[_\s\-]+(min(?:or)?|maj(?:or)?)(?:[_\s\-]|$)").unwrap();
    for caps in re2.captures_iter(original) {
        if let (Some(note), Some(scale)) = (caps.get(1), caps.get(2)) {
            let combined = format!("{}{}", note.as_str(), scale.as_str());
            return Some(normalize_key(&combined));
        }
    }

    // Pattern 3: text-based keys in normalized form (amin, dminor, etc.)
    let text_key_map = [
        ("amin", "Am"), ("bmin", "Bm"), ("cmin", "Cm"), ("dmin", "Dm"),
        ("emin", "Em"), ("fmin", "Fm"), ("gmin", "Gm"),
        ("amaj", "A"), ("bmaj", "B"), ("cmaj", "C"), ("dmaj", "D"),
        ("emaj", "E"), ("fmaj", "F"), ("gmaj", "G"),
        ("aminor", "Am"), ("bminor", "Bm"), ("cminor", "Cm"), ("dminor", "Dm"),
        ("eminor", "Em"), ("fminor", "Fm"), ("gminor", "Gm"),
    ];
    for (text, key) in &text_key_map {
        if normalized.contains(text) {
            return Some(key.to_string());
        }
    }

    // Pattern 4: single letter note fallback (e.g., _D_, _Am_)
    let re4 = Regex::new(r"(?i)(?:^|[_\s\-])([A-G][#b]?)(?:[_\s\-]|$)").unwrap();
    for caps in re4.captures_iter(original) {
        if let Some(m) = caps.get(1) {
            let key_str = m.as_str();
            if is_valid_musical_key(key_str) {
                return Some(normalize_key(key_str));
            }
        }
    }

    None
}

fn normalize_key(key: &str) -> String {
    let mut result = String::new();
    let chars: Vec<char> = key.chars().collect();

    if chars.is_empty() {
        return result;
    }

    // Capitalize the note name
    result.push(chars[0].to_uppercase().next().unwrap());

    let mut i = 1;
    while i < chars.len() {
        match chars[i] {
            '#' => { result.push('#'); i += 1; }
            'b' if i == 1 => { result.push('b'); i += 1; }
            _ => break,
        }
    }

    // Determine scale: minor or major
    let rest: String = chars[i..].iter().collect();
    let rest_lower = rest.to_lowercase();

    if rest_lower.starts_with('m') && !rest_lower.starts_with("maj") {
        result.push('m');
    }
    // If nothing or "maj", no suffix (major is default)

    result
}

fn extract_type(normalized: &str) -> Option<String> {
    if ONESHOT_REGEX.is_match(normalized) {
        return Some("oneshot".to_string());
    }
    if LOOP_REGEX.is_match(normalized) || LOOP_FOLDER_REGEX.is_match(normalized) {
        return Some("loop".to_string());
    }
    None
}

fn extract_keywords(normalized: &str, keywords: &[(&str, &str)]) -> Vec<String> {
    let mut found = Vec::new();
    for (keyword, display) in keywords {
        let pattern = format!(r"(?i)(?:^|[\s_\-]){}(?:[\s_\-]|$)", regex::escape(keyword));
        if let Ok(re) = Regex::new(&pattern) {
            if re.is_match(normalized) {
                let display_str = display.to_string();
                if !found.contains(&display_str) {
                    found.push(display_str);
                }
            }
        }
    }
    found
}

pub fn parse_path_components(file_path: &str) -> ParsedTags {
    let path = std::path::Path::new(file_path);

    let mut sample_type: Option<String> = None;
    let mut instruments: Vec<String> = Vec::new();
    let mut genres: Vec<String> = Vec::new();

    // Iterate over all ancestor directory components (skip the filename itself)
    if let Some(parent) = path.parent() {
        for component in parent.components() {
            let segment = match component {
                std::path::Component::Normal(s) => s.to_str().unwrap_or(""),
                _ => continue,
            };

            let normalized = segment.replace(['_', '-', '.'], " ").to_lowercase();

            // Extract sample type from folder name
            if sample_type.is_none() {
                sample_type = extract_type(&normalized);
            }

            // Extract instruments and genres from folder name
            for tag in extract_keywords(&normalized, INSTRUMENT_KEYWORDS) {
                if !instruments.contains(&tag) {
                    instruments.push(tag);
                }
            }
            for tag in extract_keywords(&normalized, GENRE_KEYWORDS) {
                if !genres.contains(&tag) {
                    genres.push(tag);
                }
            }
        }
    }

    ParsedTags {
        bpm: None,
        key_note: None,
        sample_type,
        instruments,
        genres,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_bpm_extraction() {
        let t = parse_filename("120bpm_Am_Kick_Loop.wav");
        assert_eq!(t.bpm, Some(120.0));

        let t = parse_filename("Bass_90_Gm_Loop.wav");
        assert_eq!(t.bpm, Some(90.0));

        let t = parse_filename("bpm140_Hat_Open.wav");
        assert_eq!(t.bpm, Some(140.0));
    }

    #[test]
    fn test_key_extraction() {
        let t = parse_filename("Kick_120_Am.wav");
        assert_eq!(t.key_note, Some("Am".to_string()));

        let t = parse_filename("Synth_C#m_Lead.wav");
        assert!(t.key_note.is_some());
    }

    #[test]
    fn test_type_extraction() {
        let t = parse_filename("Bass_Loop_90.wav");
        assert_eq!(t.sample_type, Some("loop".to_string()));

        let t = parse_filename("Kick_Oneshot_120.wav");
        assert_eq!(t.sample_type, Some("oneshot".to_string()));
    }

    #[test]
    fn test_type_extraction_plurals() {
        let t = parse_filename("Bass_Loops_90.wav");
        assert_eq!(t.sample_type, Some("loop".to_string()));

        let t = parse_filename("Kick_One_Shots.wav");
        assert_eq!(t.sample_type, Some("oneshot".to_string()));
    }

    #[test]
    fn test_type_extraction_phrases_grooves() {
        let t = parse_filename("Synth_Phrases_Am.wav");
        assert_eq!(t.sample_type, Some("loop".to_string()));

        let t = parse_filename("Drum_Grooves_120.wav");
        assert_eq!(t.sample_type, Some("loop".to_string()));
    }

    #[test]
    fn test_parse_path_components_type() {
        let t = parse_path_components("/samples/pack/one_shots/kick.wav");
        assert_eq!(t.sample_type, Some("oneshot".to_string()));

        let t = parse_path_components("/samples/pack/loops/bass.wav");
        assert_eq!(t.sample_type, Some("loop".to_string()));

        let t = parse_path_components("/samples/pack/phrases/synth.wav");
        assert_eq!(t.sample_type, Some("loop".to_string()));

        let t = parse_path_components("/samples/pack/grooves/drum.wav");
        assert_eq!(t.sample_type, Some("loop".to_string()));
    }

    #[test]
    fn test_parse_path_components_instruments_genres() {
        let t = parse_path_components("/samples/80s analog synths/audio/one_shots/lofi/phrases/sample.wav");
        assert!(t.instruments.contains(&"synth".to_string()));
        assert!(t.genres.contains(&"lo-fi".to_string()));
        assert_eq!(t.sample_type, Some("oneshot".to_string()));
    }

    #[test]
    fn test_bpm_implies_loop() {
        // BPM in filename without explicit loop keyword → loop
        let t = parse_filename("Synth_120_Am.wav");
        assert_eq!(t.sample_type, Some("loop".to_string()));

        // Lower BPM boundary (40)
        let t = parse_filename("Bass_40.wav");
        assert_eq!(t.sample_type, Some("loop".to_string()));

        // Explicit oneshot should NOT be overridden by BPM
        let t = parse_filename("Kick_120_Oneshot.wav");
        assert_eq!(t.sample_type, Some("oneshot".to_string()));

        // Number outside BPM range should not imply loop
        let t = parse_filename("Sample_999.wav");
        assert_eq!(t.sample_type, None);
    }

    #[test]
    fn test_drum_tag_from_filename() {
        let t = parse_filename("Drum_Loop_120.wav");
        assert!(t.instruments.contains(&"drums".to_string()), "should tag 'drums' when filename contains 'Drum'");

        let t = parse_filename("Drums_120_Am.wav");
        assert!(t.instruments.contains(&"drums".to_string()), "should tag 'drums' when filename contains 'Drums'");
    }

    #[test]
    fn test_key_with_separator() {
        // D_Minor → Dm
        let t = parse_filename("Sample_D_Minor_120.wav");
        assert_eq!(t.key_note, Some("Dm".to_string()), "D_Minor should be Dm");

        // D_MIN → Dm
        let t = parse_filename("Sample_D_MIN.wav");
        assert_eq!(t.key_note, Some("Dm".to_string()), "D_MIN should be Dm");

        // D_Maj → D
        let t = parse_filename("Sample_D_Maj.wav");
        assert_eq!(t.key_note, Some("D".to_string()), "D_Maj should be D");

        // Eb_Minor → Ebm
        let t = parse_filename("Sample_Eb_Minor.wav");
        assert_eq!(t.key_note, Some("Ebm".to_string()), "Eb_Minor should be Ebm");
    }

    #[test]
    fn test_parse_path_components_no_bpm_key() {
        let t = parse_path_components("/samples/120bpm/Am/kick.wav");
        assert_eq!(t.bpm, None);
        assert_eq!(t.key_note, None);
    }
}
