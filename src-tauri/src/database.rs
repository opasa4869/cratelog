use rusqlite::{Connection, Result, params};
use std::path::PathBuf;
use crate::models::{Sample, Tag, SampleFilters, TagCount};

pub fn get_db_path(app_data_dir: &PathBuf) -> PathBuf {
    app_data_dir.join("samplevault.db")
}

pub fn init_db(conn: &Connection) -> Result<()> {
    conn.execute_batch("
        PRAGMA journal_mode=WAL;
        PRAGMA foreign_keys=ON;

        CREATE TABLE IF NOT EXISTS samples (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            path TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            extension TEXT NOT NULL DEFAULT '',
            size INTEGER NOT NULL DEFAULT 0,
            bpm REAL,
            key_note TEXT,
            sample_type TEXT,
            is_favorite INTEGER NOT NULL DEFAULT 0,
            play_count INTEGER NOT NULL DEFAULT 0,
            waveform_peaks TEXT,
            duration REAL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS tags (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sample_id INTEGER NOT NULL REFERENCES samples(id) ON DELETE CASCADE,
            category TEXT NOT NULL,
            value TEXT NOT NULL,
            is_auto INTEGER NOT NULL DEFAULT 1
        );

        CREATE INDEX IF NOT EXISTS idx_samples_bpm ON samples(bpm);
        CREATE INDEX IF NOT EXISTS idx_samples_key ON samples(key_note);
        CREATE INDEX IF NOT EXISTS idx_samples_type ON samples(sample_type);
        CREATE INDEX IF NOT EXISTS idx_tags_sample ON tags(sample_id);
        CREATE INDEX IF NOT EXISTS idx_tags_cat_val ON tags(category, value);
    ")?;

    // Migration: add duration column if missing
    let has_duration: bool = conn.prepare("SELECT duration FROM samples LIMIT 0").is_ok();
    if !has_duration {
        conn.execute_batch("ALTER TABLE samples ADD COLUMN duration REAL;")?;
    }

    // Migration: add unique constraint on tags and remove existing duplicates
    let has_unique: bool = conn
        .prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name='idx_tags_unique'")
        .and_then(|mut s| s.query_row([], |_| Ok(true)))
        .unwrap_or(false);
    if !has_unique {
        conn.execute_batch("
            DELETE FROM tags WHERE id NOT IN (
                SELECT MIN(id) FROM tags GROUP BY sample_id, category, value, is_auto
            );
            CREATE UNIQUE INDEX idx_tags_unique ON tags(sample_id, category, value, is_auto);
        ")?;
    }

    // Migration: lowercase all tag values and normalize singular/plural
    conn.execute_batch("
        UPDATE tags SET value = LOWER(value) WHERE value != LOWER(value);
    ")?;
    // Normalize singular → plural aliases
    let aliases: &[(&str, &str)] = &[
        ("kick", "kicks"), ("snare", "snares"), ("hat", "hats"), ("hi-hat", "hats"),
        ("clap", "claps"), ("tom", "toms"), ("cymbal", "cymbals"),
        ("cowbell", "cowbells"), ("shaker", "shakers"), ("bongo", "bongos"),
        ("bell", "bells"), ("timbale", "timbales"),
        ("lead", "leads"), ("pad", "pads"), ("stab", "stabs"), ("chord", "chords"),
        ("pluck", "plucks"), ("riff", "riffs"),
        ("riser", "risers"), ("downer", "downers"), ("sweep", "sweeps"),
        ("impact", "impacts"), ("atmosphere", "atmospheres"), ("texture", "textures"),
        ("chop", "chops"), ("phrase", "phrases"), ("groove", "grooves"),
        ("fill", "fills"), ("break", "breaks"), ("string", "strings"),
        ("sub bass", "sub"),
    ];
    for (from, to) in aliases {
        conn.execute(
            "UPDATE tags SET value = ?1 WHERE value = ?2",
            params![to, from],
        )?;
    }

    Ok(())
}

pub fn upsert_sample(conn: &Connection, sample: &Sample) -> Result<i64> {
    conn.execute(
        "INSERT INTO samples (path, name, extension, size, bpm, key_note, sample_type, duration)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
         ON CONFLICT(path) DO UPDATE SET
           name = excluded.name,
           extension = excluded.extension,
           size = excluded.size,
           bpm = COALESCE(excluded.bpm, bpm),
           key_note = COALESCE(excluded.key_note, key_note),
           sample_type = COALESCE(excluded.sample_type, sample_type),
           duration = COALESCE(excluded.duration, duration)",
        params![
            sample.path,
            sample.name,
            sample.extension,
            sample.size,
            sample.bpm,
            sample.key_note,
            sample.sample_type,
            sample.duration,
        ],
    )?;

    let id = conn.query_row(
        "SELECT id FROM samples WHERE path = ?1",
        params![sample.path],
        |row| row.get(0),
    )?;

    // Replace auto-extracted tags: remove old auto tags, then re-insert
    conn.execute(
        "DELETE FROM tags WHERE sample_id = ?1 AND is_auto = 1",
        params![id],
    )?;
    for tag in &sample.tags {
        conn.execute(
            "INSERT OR IGNORE INTO tags (sample_id, category, value, is_auto)
             VALUES (?1, ?2, ?3, ?4)",
            params![id, tag.category, tag.value, tag.is_auto as i64],
        )?;
    }

    Ok(id)
}

pub fn get_samples(conn: &Connection, filters: &SampleFilters) -> Result<Vec<Sample>> {
    let mut conditions: Vec<String> = Vec::new();
    let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();

    if let Some(ref search) = filters.search {
        if !search.is_empty() {
            conditions.push("(s.name LIKE ?1)".to_string());
            params_vec.push(Box::new(format!("%{}%", search)));
        }
    }

    if let Some(bpm_min) = filters.bpm_min {
        conditions.push(format!("s.bpm >= ?{}", params_vec.len() + 1));
        params_vec.push(Box::new(bpm_min));
    }

    if let Some(bpm_max) = filters.bpm_max {
        conditions.push(format!("s.bpm <= ?{}", params_vec.len() + 1));
        params_vec.push(Box::new(bpm_max));
    }

    if let Some(ref keys) = filters.keys {
        if !keys.is_empty() {
            let placeholders: Vec<String> = keys.iter().enumerate()
                .map(|(i, _)| format!("?{}", params_vec.len() + i + 1))
                .collect();
            conditions.push(format!("s.key_note IN ({})", placeholders.join(",")));
            for k in keys {
                params_vec.push(Box::new(k.clone()));
            }
        }
    }

    if let Some(ref types) = filters.sample_types {
        if !types.is_empty() {
            let placeholders: Vec<String> = types.iter().enumerate()
                .map(|(i, _)| format!("?{}", params_vec.len() + i + 1))
                .collect();
            conditions.push(format!("s.sample_type IN ({})", placeholders.join(",")));
            for t in types {
                params_vec.push(Box::new(t.clone()));
            }
        }
    }

    if let Some(true) = filters.favorites_only {
        conditions.push("s.is_favorite = 1".to_string());
    }

    // For instruments/genres, use EXISTS subquery
    if let Some(ref instruments) = filters.instruments {
        if !instruments.is_empty() {
            let placeholders: Vec<String> = instruments.iter().enumerate()
                .map(|(i, _)| format!("?{}", params_vec.len() + i + 1))
                .collect();
            conditions.push(format!(
                "EXISTS (SELECT 1 FROM tags t WHERE t.sample_id = s.id AND t.category = 'instrument' AND t.value IN ({}))",
                placeholders.join(",")
            ));
            for inst in instruments {
                params_vec.push(Box::new(inst.clone()));
            }
        }
    }

    if let Some(ref genres) = filters.genres {
        if !genres.is_empty() {
            let placeholders: Vec<String> = genres.iter().enumerate()
                .map(|(i, _)| format!("?{}", params_vec.len() + i + 1))
                .collect();
            conditions.push(format!(
                "EXISTS (SELECT 1 FROM tags t WHERE t.sample_id = s.id AND t.category = 'genre' AND t.value IN ({}))",
                placeholders.join(",")
            ));
            for g in genres {
                params_vec.push(Box::new(g.clone()));
            }
        }
    }

    let where_clause = if conditions.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", conditions.join(" AND "))
    };

    let sort_column = match filters.sort_by.as_deref() {
        Some("bpm") => "s.bpm",
        Some("key_note") => "s.key_note",
        Some("sample_type") => "s.sample_type",
        Some("size") => "s.size",
        _ => "s.name",
    };

    let sort_dir = match filters.sort_order.as_deref() {
        Some("desc") => "DESC",
        _ => "ASC",
    };

    let sql = format!(
        "SELECT s.id, s.path, s.name, s.extension, s.size, s.bpm, s.key_note, s.sample_type, s.is_favorite, s.play_count, s.waveform_peaks, s.duration
         FROM samples s
         {}
         ORDER BY {} IS NULL, {} {}
         LIMIT 5000",
        where_clause, sort_column, sort_column, sort_dir
    );

    let params_refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|p| p.as_ref()).collect();

    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params_refs.as_slice(), |row| {
        Ok(Sample {
            id: row.get(0)?,
            path: row.get(1)?,
            name: row.get(2)?,
            extension: row.get(3)?,
            size: row.get(4)?,
            bpm: row.get(5)?,
            key_note: row.get(6)?,
            sample_type: row.get(7)?,
            is_favorite: row.get::<_, i64>(8)? != 0,
            play_count: row.get(9)?,
            waveform_peaks: row.get(10)?,
            duration: row.get(11)?,
            tags: vec![],
        })
    })?;

    let mut samples: Vec<Sample> = rows.filter_map(|r| r.ok()).collect();

    // Attach tags for each sample
    for sample in &mut samples {
        sample.tags = get_tags_for_sample(conn, sample.id)?;
    }

    Ok(samples)
}

pub fn get_tags_for_sample(conn: &Connection, sample_id: i64) -> Result<Vec<Tag>> {
    let mut stmt = conn.prepare(
        "SELECT id, category, value, is_auto FROM tags WHERE sample_id = ?1"
    )?;
    let tags = stmt.query_map(params![sample_id], |row| {
        Ok(Tag {
            id: row.get(0)?,
            category: row.get(1)?,
            value: row.get(2)?,
            is_auto: row.get::<_, i64>(3)? != 0,
        })
    })?.filter_map(|r| r.ok()).collect();
    Ok(tags)
}

pub fn get_tag_counts(conn: &Connection) -> Result<Vec<TagCount>> {
    let mut stmt = conn.prepare(
        "SELECT t.category, t.value, COUNT(DISTINCT t.sample_id) as cnt
         FROM tags t
         GROUP BY t.category, t.value
         ORDER BY t.category, cnt DESC"
    )?;
    let counts = stmt.query_map([], |row| {
        Ok(TagCount {
            category: row.get(0)?,
            value: row.get(1)?,
            count: row.get(2)?,
        })
    })?.filter_map(|r| r.ok()).collect();
    Ok(counts)
}

pub fn get_key_counts(conn: &Connection) -> Result<Vec<TagCount>> {
    let mut stmt = conn.prepare(
        "SELECT 'key' as category, key_note as value, COUNT(*) as cnt
         FROM samples WHERE key_note IS NOT NULL
         GROUP BY key_note ORDER BY cnt DESC"
    )?;
    let counts = stmt.query_map([], |row| {
        Ok(TagCount {
            category: row.get(0)?,
            value: row.get(1)?,
            count: row.get(2)?,
        })
    })?.filter_map(|r| r.ok()).collect();
    Ok(counts)
}

pub fn toggle_favorite(conn: &Connection, sample_id: i64) -> Result<bool> {
    conn.execute(
        "UPDATE samples SET is_favorite = CASE WHEN is_favorite = 0 THEN 1 ELSE 0 END WHERE id = ?1",
        params![sample_id],
    )?;
    let is_fav: i64 = conn.query_row(
        "SELECT is_favorite FROM samples WHERE id = ?1",
        params![sample_id],
        |row| row.get(0),
    )?;
    Ok(is_fav != 0)
}

pub fn increment_play_count(conn: &Connection, sample_id: i64) -> Result<()> {
    conn.execute(
        "UPDATE samples SET play_count = play_count + 1 WHERE id = ?1",
        params![sample_id],
    )?;
    Ok(())
}

pub fn update_waveform_cache(conn: &Connection, sample_id: i64, peaks: &str, duration: Option<f64>) -> Result<()> {
    conn.execute(
        "UPDATE samples SET waveform_peaks = ?1, duration = COALESCE(?3, duration) WHERE id = ?2",
        params![peaks, sample_id, duration],
    )?;
    Ok(())
}

pub fn update_sample_tags(conn: &Connection, sample_id: i64, tags: Vec<(String, String)>) -> Result<()> {
    // Remove existing manual tags
    conn.execute(
        "DELETE FROM tags WHERE sample_id = ?1 AND is_auto = 0",
        params![sample_id],
    )?;
    // Insert new manual tags
    for (category, value) in tags {
        conn.execute(
            "INSERT OR IGNORE INTO tags (sample_id, category, value, is_auto) VALUES (?1, ?2, ?3, 0)",
            params![sample_id, category, value],
        )?;
    }
    Ok(())
}


pub fn update_sample_type(conn: &Connection, sample_id: i64, sample_type: Option<String>) -> Result<()> {
    conn.execute(
        "UPDATE samples SET sample_type = ?1 WHERE id = ?2",
        params![sample_type, sample_id],
    )?;
    Ok(())
}

pub fn get_total_count(conn: &Connection) -> Result<i64> {
    conn.query_row("SELECT COUNT(*) FROM samples", [], |row| row.get(0))
}

pub fn delete_sample(conn: &Connection, sample_id: i64) -> Result<()> {
    conn.execute("DELETE FROM samples WHERE id = ?1", params![sample_id])?;
    Ok(())
}

pub fn delete_samples_by_ids(conn: &Connection, ids: &[i64]) -> Result<usize> {
    if ids.is_empty() {
        return Ok(0);
    }
    let placeholders: Vec<String> = ids.iter().enumerate()
        .map(|(i, _)| format!("?{}", i + 1))
        .collect();
    let sql = format!("DELETE FROM samples WHERE id IN ({})", placeholders.join(","));
    let params: Vec<Box<dyn rusqlite::ToSql>> = ids.iter()
        .map(|id| Box::new(*id) as Box<dyn rusqlite::ToSql>)
        .collect();
    let params_refs: Vec<&dyn rusqlite::ToSql> = params.iter().map(|p| p.as_ref()).collect();
    let deleted = conn.execute(&sql, params_refs.as_slice())?;
    Ok(deleted)
}

pub fn delete_all_samples(conn: &Connection) -> Result<usize> {
    let deleted = conn.execute("DELETE FROM samples", [])?;
    Ok(deleted)
}

pub fn get_all_sample_paths(conn: &Connection) -> Result<Vec<(i64, String)>> {
    let mut stmt = conn.prepare("SELECT id, path FROM samples")?;
    let rows = stmt.query_map([], |row| {
        Ok((row.get(0)?, row.get(1)?))
    })?.filter_map(|r| r.ok()).collect();
    Ok(rows)
}
