use std::collections::HashMap;

use laravel::model::model;
use laravel::storage;
use laravel::time::Timestamp;
use laravel::validation::invalid;
use serde::Serialize;

#[model]
pub struct Attachment {
    pub id: u64,
    pub channel_id: u64,
    pub user_id: u64,
    pub message_id: Option<u64>,
    pub path: String,
    pub name: String,
    pub content_type: String,
    pub size: u64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[derive(Clone, Serialize, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AttachmentView {
    pub id: u64,
    pub name: String,
    pub size: u64,
    pub content_type: String,
    pub is_image: bool,
}

impl Attachment {
    pub const MAX_PER_MESSAGE: usize = 10;
    pub const MAX_KILOBYTES: u64 = 10_240;
    pub const MAX_UNSENT: u64 = 20;
    pub const UNKNOWN_TYPE: &str = "application/octet-stream";
    // Only these are shown inline, and only because their bytes said so at upload. A browser can run anything else.
    const INLINE: [&str; 4] = ["image/png", "image/jpeg", "image/gif", "image/webp"];

    pub fn is_image(&self) -> bool {
        Self::INLINE.contains(&self.content_type.as_str())
    }

    pub fn view(&self) -> AttachmentView {
        AttachmentView {
            id: self.id,
            name: self.name.clone(),
            size: self.size,
            content_type: self.content_type.clone(),
            is_image: self.is_image(),
        }
    }

    // A name only ever shown back to people: no control or bidi-override characters (`gnp.exe` must not read as
    // `exe.png`), bounded length, never used as a path.
    pub fn clean_name(raw: &str) -> String {
        let bidi = |c: char| matches!(c, '\u{202A}'..='\u{202E}' | '\u{2066}'..='\u{2069}' | '\u{200E}' | '\u{200F}');
        let name: String = raw.chars().filter(|c| !c.is_control() && !bidi(*c)).take(200).collect();
        let name = name.trim();

        if name.is_empty() {
            "file".to_owned()
        } else {
            name.to_owned()
        }
    }

    // Every id must be this user's own upload for this channel and not yet on a message.
    pub async fn ensure_attachable(ids: &[u64], user_id: u64, channel_id: u64) -> laravel::Result<()> {
        if ids.is_empty() {
            return Ok(());
        }

        let found = Attachment::query()
            .filter(
                Attachment::id.is_in(ids.to_vec())
                    & Attachment::user_id.eq(user_id)
                    & Attachment::channel_id.eq(channel_id)
                    & Attachment::message_id.is_null(),
            )
            .get()
            .await?;
        if found.len() != ids.len() {
            invalid!(attachment_ids => "One of the files is no longer available. Attach it again.");
        }

        Ok(())
    }

    // Run inside the transaction that creates the message. Two sends racing for the same file both pass the check;
    // the loser updates nothing here and fails, so its message rolls back instead of posting without the file.
    pub async fn attach(ids: &[u64], message_id: u64) -> laravel::Result<()> {
        if ids.is_empty() {
            return Ok(());
        }

        let done = laravel::db::query!(
            "UPDATE attachments SET message_id = {message_id}, updated_at = NOW() \
             WHERE id IN ({...ids}) AND message_id IS NULL"
        )
        .statement()
        .await?;
        if done.rows_affected() != ids.len() as u64 {
            invalid!(attachment_ids => "One of the files is no longer available. Attach it again.");
        }

        Ok(())
    }

    pub async fn unsent_count(user_id: u64) -> laravel::Result<u64> {
        Attachment::query()
            .filter(Attachment::user_id.eq(user_id) & Attachment::message_id.is_null())
            .count()
            .await
    }

    // Uploads nobody sent within a day. Run on every upload so no scheduler is needed; the table stays small.
    pub async fn purge_stale() -> laravel::Result<()> {
        let rows = laravel::db::query!(
            "DELETE FROM attachments WHERE message_id IS NULL AND created_at < NOW() - INTERVAL '1 day' RETURNING path"
        )
        .select()
        .await?;

        for row in rows {
            if let Err(error) = storage::delete(&row.try_get::<String>("path")?).await {
                tracing::warn!(%error, "stale upload not deleted");
            }
        }

        Ok(())
    }

    pub async fn grouped(message_ids: &[u64]) -> laravel::Result<HashMap<u64, Vec<AttachmentView>>> {
        let mut grouped: HashMap<u64, Vec<AttachmentView>> = HashMap::new();
        if message_ids.is_empty() {
            return Ok(grouped);
        }

        let rows = Attachment::query()
            .filter(Attachment::message_id.is_in(message_ids.to_vec()))
            .order_by(Attachment::id)
            .get()
            .await?;
        for row in rows {
            if let Some(message_id) = row.message_id {
                grouped.entry(message_id).or_default().push(row.view());
            }
        }

        Ok(grouped)
    }
}
