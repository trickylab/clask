use std::collections::HashMap;

use laravel::model::model;
use laravel::time::Timestamp;
use serde::Serialize;

#[model]
pub struct Reaction {
    pub id: u64,
    pub message_id: u64,
    pub user_id: u64,
    pub emoji: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[derive(Clone, Serialize, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ReactionView {
    pub emoji: String,
    pub user_ids: Vec<u64>,
}

impl Reaction {
    pub const ALLOWED: [&str; 12] = ["👍", "👎", "❤️", "😂", "🎉", "😮", "😢", "🙏", "👀", "🔥", "🚀", "✅"];

    // Idempotent: a double click or a second tab must not error or duplicate.
    pub async fn add(message_id: u64, user_id: u64, emoji: &str) -> laravel::Result<()> {
        laravel::db::query!(
            "INSERT INTO reactions (message_id, user_id, emoji, created_at, updated_at) \
             VALUES ({message_id}, {user_id}, {emoji}, NOW(), NOW()) \
             ON CONFLICT (message_id, user_id, emoji) DO NOTHING"
        )
        .statement()
        .await?;

        Ok(())
    }

    pub async fn remove(message_id: u64, user_id: u64, emoji: &str) -> laravel::Result<()> {
        laravel::db::query!(
            "DELETE FROM reactions WHERE message_id = {message_id} AND user_id = {user_id} AND emoji = {emoji}"
        )
        .statement()
        .await?;

        Ok(())
    }

    // Emoji in the order first used, people in the order they reacted.
    pub async fn grouped(message_ids: &[u64]) -> laravel::Result<HashMap<u64, Vec<ReactionView>>> {
        let mut grouped: HashMap<u64, Vec<ReactionView>> = HashMap::new();
        if message_ids.is_empty() {
            return Ok(grouped);
        }

        let rows = Reaction::query()
            .filter(Reaction::message_id.is_in(message_ids.to_vec()))
            .order_by(Reaction::id)
            .get()
            .await?;

        for row in rows {
            let views = grouped.entry(row.message_id).or_default();
            match views.iter_mut().find(|view| view.emoji == row.emoji) {
                Some(view) => view.user_ids.push(row.user_id),
                None => views.push(ReactionView {
                    emoji: row.emoji,
                    user_ids: vec![row.user_id],
                }),
            }
        }

        Ok(grouped)
    }

    pub async fn of(message_id: u64) -> laravel::Result<Vec<ReactionView>> {
        Ok(Self::grouped(&[message_id])
            .await?
            .remove(&message_id)
            .unwrap_or_default())
    }
}
