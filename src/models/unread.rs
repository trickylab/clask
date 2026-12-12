use std::collections::BTreeMap;

use laravel::db;
use serde::Serialize;

use crate::models::User;

#[derive(Serialize, Default, Clone, Copy)]
pub struct Unread {
    pub count: u64,
    pub mentions: u64,
}

impl Unread {
    // One row per joined channel that has something unread. `count` skips my own messages and thread replies (the
    // timeline shows roots only); a mention, replies included, is the exact `<@id>` token, so `<@12>` never matches 1.
    pub async fn for_user(user: &User) -> laravel::Result<BTreeMap<u64, Unread>> {
        let user_id = user.id;
        let token = format!("%<@{user_id}>%");

        let rows = db::query!(
            "SELECT m.channel_id AS channel_id, \
                    COUNT(*) FILTER (WHERE m.user_id <> {user_id} AND m.parent_id IS NULL) AS count, \
                    COUNT(*) FILTER (WHERE m.user_id <> {user_id} AND m.body LIKE {token}) AS mentions \
             FROM channel_members cm \
             JOIN messages m ON m.channel_id = cm.channel_id \
             WHERE cm.user_id = {user_id} AND m.deleted_at IS NULL \
               AND m.id > COALESCE(cm.last_read_message_id, 0) \
             GROUP BY m.channel_id"
        )
        .select()
        .await?;

        let mut unread = BTreeMap::new();
        for row in rows {
            let count: i64 = row.try_get("count")?;
            let mentions: i64 = row.try_get("mentions")?;
            if count > 0 || mentions > 0 {
                unread.insert(
                    row.try_get::<i64>("channel_id")? as u64,
                    Unread {
                        count: count as u64,
                        mentions: mentions as u64,
                    },
                );
            }
        }

        Ok(unread)
    }
}
