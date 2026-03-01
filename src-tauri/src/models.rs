use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Sample {
    pub id: i64,
    pub path: String,
    pub name: String,
    pub extension: String,
    pub size: i64,
    pub bpm: Option<f64>,
    pub key_note: Option<String>,
    pub sample_type: Option<String>,
    pub is_favorite: bool,
    pub play_count: i64,
    pub waveform_peaks: Option<String>,
    pub duration: Option<f64>,
    pub tags: Vec<Tag>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Tag {
    pub id: i64,
    pub category: String,
    pub value: String,
    pub is_auto: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ParsedTags {
    pub bpm: Option<f64>,
    pub key_note: Option<String>,
    pub sample_type: Option<String>,
    pub instruments: Vec<String>,
    pub genres: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SampleFilters {
    pub search: Option<String>,
    pub bpm_min: Option<f64>,
    pub bpm_max: Option<f64>,
    pub keys: Option<Vec<String>>,
    pub sample_types: Option<Vec<String>>,
    pub instruments: Option<Vec<String>>,
    pub genres: Option<Vec<String>>,
    pub favorites_only: Option<bool>,
    pub sort_by: Option<String>,
    pub sort_order: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct TagCount {
    pub category: String,
    pub value: String,
    pub count: i64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ScanProgress {
    pub total: usize,
    pub processed: usize,
    pub current_file: String,
}
