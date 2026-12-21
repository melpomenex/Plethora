//! Filter a disposable snapshot only. Never edit the live database.
use serde_json::Value;
use sqlx::{Connection, SqliteConnection};
use std::path::Path;

fn sensitive(key: &str) -> bool {
    let normalized: String = key
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .map(|c| c.to_ascii_lowercase())
        .collect();
    [
        "account",
        "auth",
        "credential",
        "token",
        "secret",
        "password",
        "apikey",
        "privatekey",
        "session",
        "cookie",
        "sync",
        "billing",
        "entitlement",
        "managed",
    ]
    .iter()
    .any(|word| normalized.contains(word))
}

fn filter(value: &mut Value) {
    match value {
        Value::Object(fields) => {
            fields.retain(|key, _| !sensitive(key));
            fields.values_mut().for_each(filter);
        }
        Value::Array(items) => items.iter_mut().for_each(filter),
        _ => {}
    }
}

pub(super) fn settings(raw: &str) -> Result<String, serde_json::Error> {
    let mut value = serde_json::from_str(raw)?;
    filter(&mut value);
    serde_json::to_string(&value)
}

pub(super) async fn export(
    pool: &sqlx::SqlitePool,
    dest: &Path,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let scratch = tempfile::tempdir_in(dest.parent().ok_or("missing directory")?)?;
    let path = scratch.path().join("snapshot.sqlite");
    std::fs::File::create_new(&path)?;
    std::fs::File::create_new(dest)?;
    sqlx::query("VACUUM INTO ?")
        .bind(path.to_str().ok_or("invalid path")?)
        .execute(pool)
        .await?;
    let mut db = SqliteConnection::connect_with(
        &sqlx::sqlite::SqliteConnectOptions::new()
            .filename(&path)
            .foreign_keys(false),
    )
    .await?;
    let tables: Vec<String> =
        sqlx::query_scalar("SELECT name FROM sqlite_schema WHERE type='table'")
            .fetch_all(&mut db)
            .await?;
    for table in tables {
        let lower = table.to_ascii_lowercase();
        let quoted = format!("\"{}\"", table.replace('"', "\"\""));
        if [
            "sync_",
            "staging_",
            "managed_",
            "private_sync_",
            "auth_",
            "account_",
            "billing_",
            "entitlement",
            "credential",
            "oauth_",
        ]
        .iter()
        .any(|prefix| lower.starts_with(prefix))
        {
            sqlx::query(&format!("DROP TABLE {quoted}"))
                .execute(&mut db)
                .await?;
        } else if lower == "settings" {
            let rows: Vec<(String, String)> = sqlx::query_as("SELECT key,value FROM settings")
                .fetch_all(&mut db)
                .await?;
            for (key, raw) in rows {
                if sensitive(&key) {
                    sqlx::query("DELETE FROM settings WHERE key=?")
                        .bind(key)
                        .execute(&mut db)
                        .await?;
                } else if let Ok(clean) = settings(&raw) {
                    sqlx::query("UPDATE settings SET value=? WHERE key=?")
                        .bind(clean)
                        .bind(key)
                        .execute(&mut db)
                        .await?;
                }
            }
        }
    }
    sqlx::query("VACUUM INTO ?")
        .bind(dest.to_str().ok_or("invalid destination")?)
        .execute(&mut db)
        .await?;
    db.close().await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[tokio::test]
    async fn filters_only_the_copy() {
        let original = tempfile::tempdir().unwrap();
        let pool = sqlx::sqlite::SqlitePoolOptions::new()
            .max_connections(1)
            .connect_with(
                sqlx::sqlite::SqliteConnectOptions::new()
                    .filename(original.path().join("live.db"))
                    .create_if_missing(true),
            )
            .await
            .unwrap();
        sqlx::raw_sql(r#"CREATE TABLE sync_cache(payload TEXT);
            INSERT INTO sync_cache VALUES ('SENTINEL');
            CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT);
            INSERT INTO settings VALUES ('token','SENTINEL'),('ui','{"theme":"dark","connections":[{"apiKey":"SENTINEL"}]}');
            CREATE TABLE documents(id INTEGER PRIMARY KEY, position INTEGER);
            INSERT INTO documents VALUES(7,92);"#).execute(&pool).await.unwrap();
        let dir = tempfile::tempdir().unwrap();
        let copy = dir.path().join("backup.sqlite");
        export(&pool, &copy).await.unwrap();
        assert!(!std::fs::read(&copy)
            .unwrap()
            .windows(8)
            .any(|b| b == b"SENTINEL"));
        let mut db = SqliteConnection::connect_with(
            &sqlx::sqlite::SqliteConnectOptions::new().filename(copy),
        )
        .await
        .unwrap();
        assert_eq!(
            sqlx::query_scalar::<_, i64>("SELECT position FROM documents WHERE id=7")
                .fetch_one(&mut db)
                .await
                .unwrap(),
            92
        );
        assert!(
            sqlx::query_scalar::<_, String>("SELECT value FROM settings WHERE key='ui'")
                .fetch_one(&mut db)
                .await
                .unwrap()
                .contains("dark")
        );
        assert_eq!(
            sqlx::query_scalar::<_, String>("SELECT payload FROM sync_cache")
                .fetch_one(&pool)
                .await
                .unwrap(),
            "SENTINEL"
        );
    }
}
