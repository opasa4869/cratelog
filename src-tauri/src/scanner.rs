use std::path::Path;
use std::fs::File;
use walkdir::WalkDir;
use symphonia::core::formats::FormatOptions;
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;
use crate::models::{Sample, Tag};
use crate::tag_parser::{parse_filename, parse_path_components};

const AUDIO_EXTENSIONS: &[&str] = &["wav", "mp3", "aiff", "aif", "flac", "ogg", "m4a"];

/// Quickly walk the directory tree and return all audio file paths (no metadata reading).
pub fn find_audio_files(dir_path: &str) -> Vec<std::path::PathBuf> {
    WalkDir::new(dir_path)
        .follow_links(true)
        .into_iter()
        .filter_map(|e| e.ok())
        .filter(|e| {
            if !e.path().is_file() {
                return false;
            }
            let ext = e.path().extension()
                .and_then(|ex| ex.to_str())
                .unwrap_or("")
                .to_lowercase();
            AUDIO_EXTENSIONS.contains(&ext.as_str())
        })
        .map(|e| e.into_path())
        .collect()
}

/// Process a single audio file and return a Sample.
pub fn process_file(path: &Path) -> Result<Sample, String> {
    process_audio_file(path)
}


const AMBIGUOUS_INSTRUMENT_TAGS: &[&str] = &[
    "Bass", "Synth", "Lead", "Pad", "Stab", "FX",
];

fn get_instrument_parent(tag: &str) -> Option<&'static str> {
    if AMBIGUOUS_INSTRUMENT_TAGS.contains(&tag) {
        return None;
    }
    match tag {
        "Kick" | "Snare" | "Hi-Hat" | "Clap" | "Rimshot"
        | "Cymbal" | "Crash" | "Ride" | "Tom" | "808" => Some("Drums"),

        "Percussion" | "Clave" | "Cowbell" | "Shaker"
        | "Tambourine" | "Bongo" | "Conga" => Some("Percussion"),

        "Arp" | "Pluck" | "Sub Bass" => Some("Synth"),

        "Keys" | "Piano" | "Electric Piano" | "Organ"
        | "Wurlitzer" | "Rhodes" => Some("Keys"),

        "Guitar" => Some("Guitar"),

        "Strings" | "Violin" | "Cello" | "Viola" => Some("Strings"),

        "Brass" | "Horn" | "Trumpet" | "Saxophone" | "Flute" => Some("Brass and Woodwinds"),

        "Choir" | "Chant" => Some("Vocals"),

        "Riser" | "Impact" | "Atmosphere" | "Texture" | "Foley" => Some("FX"),

        _ => None,
    }
}

fn get_genre_parent(tag: &str) -> Option<&'static str> {
    match tag {
        "Trap" | "R&B" | "Soul" | "Drill" | "Future Bass" => Some("Hip Hop"),
        "Techno" | "UK Garage" | "Garage" => Some("House"),
        "Pop" | "EDM" | "Trance" | "Phonk" => Some("Dance"),
        "Rock" | "Jazz" | "Funk" | "Reggae" | "Metal" | "Afrobeat" => Some("Live Sounds"),
        "Drum & Bass" | "Dubstep" => Some("Bass Music"),
        "Ambient" | "Lo-Fi" => Some("Electronic"),
        "Latin" => Some("Global"),
        "Cinematic" => Some("FX"),
        _ => None,
    }
}

fn get_audio_duration(path: &Path) -> Option<f64> {
    let file = File::open(path).ok()?;
    let mss = MediaSourceStream::new(Box::new(file), Default::default());

    let mut hint = Hint::new();
    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
        hint.with_extension(ext);
    }

    let probed = symphonia::default::get_probe()
        .format(&hint, mss, &FormatOptions::default(), &MetadataOptions::default())
        .ok()?;

    let reader = probed.format;

    // Try to get duration from the default track's codec params
    let track = reader.default_track()?;
    let time_base = track.codec_params.time_base?;
    let n_frames = track.codec_params.n_frames?;

    let duration = time_base.calc_time(n_frames);
    Some(duration.seconds as f64 + duration.frac)
}

fn infer_type_from_duration(duration: Option<f64>) -> Option<String> {
    let dur = duration?;
    if dur <= 3.0 {
        Some("oneshot".to_string())
    } else if dur >= 10.0 {
        Some("loop".to_string())
    } else {
        None
    }
}

fn process_audio_file(path: &Path) -> Result<Sample, String> {
    let path_str = path.to_str()
        .ok_or_else(|| "Invalid path encoding".to_string())?
        .to_string();

    let name = path.file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("")
        .to_string();

    let extension = path.extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();

    let size = path.metadata()
        .map(|m| m.len() as i64)
        .unwrap_or(0);

    // Parse tags from filename
    let parsed = parse_filename(&name);

    // Parse tags from directory path components
    let path_parsed = parse_path_components(&path_str);

    // Get audio duration
    let duration = get_audio_duration(path);

    // Merge: filename tags take priority, path tags fill in gaps, then duration-based inference
    let sample_type = parsed.sample_type
        .or(path_parsed.sample_type)
        .or_else(|| infer_type_from_duration(duration));

    let mut all_instruments = parsed.instruments.clone();
    for tag in &path_parsed.instruments {
        if !all_instruments.contains(tag) {
            all_instruments.push(tag.clone());
        }
    }

    let mut all_genres = parsed.genres.clone();
    for tag in &path_parsed.genres {
        if !all_genres.contains(tag) {
            all_genres.push(tag.clone());
        }
    }

    // Build tags list
    let mut tags: Vec<Tag> = Vec::new();

    let mut added_instrument_parents = std::collections::HashSet::new();
    for instrument in &all_instruments {
        tags.push(Tag {
            id: 0,
            category: "instrument".to_string(),
            value: instrument.clone(),
            is_auto: true,
        });
        if let Some(parent) = get_instrument_parent(instrument) {
            if added_instrument_parents.insert(parent) {
                tags.push(Tag {
                    id: 0,
                    category: "instrument".to_string(),
                    value: parent.to_string(),
                    is_auto: true,
                });
            }
        }
    }

    let mut added_genre_parents = std::collections::HashSet::new();
    for genre in &all_genres {
        tags.push(Tag {
            id: 0,
            category: "genre".to_string(),
            value: genre.clone(),
            is_auto: true,
        });
        if let Some(parent) = get_genre_parent(genre) {
            if added_genre_parents.insert(parent) {
                tags.push(Tag {
                    id: 0,
                    category: "genre".to_string(),
                    value: parent.to_string(),
                    is_auto: true,
                });
            }
        }
    }

    Ok(Sample {
        id: 0,
        path: path_str,
        name,
        extension,
        size,
        bpm: parsed.bpm,
        key_note: parsed.key_note,
        sample_type,
        is_favorite: false,
        play_count: 0,
        waveform_peaks: None,
        duration,
        tags,
    })
}
