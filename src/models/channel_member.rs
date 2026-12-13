use laravel::model::{BelongsTo, model};
use laravel::time::Timestamp;

use crate::models::{Message, User};

#[model]
pub struct ChannelMember {
    pub id: u64,
    pub channel_id: u64,
    pub user_id: u64,
    pub last_read_message_id: Option<u64>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub user: BelongsTo<User>,
}

impl ChannelMember {
    // Never moves backwards: a late request from a stale tab must not turn read messages unread.
    pub async fn mark_read(channel_id: u64, user_id: u64, message_id: u64) -> laravel::Result<()> {
        laravel::db::query!(
            "UPDATE channel_members SET last_read_message_id = {message_id} \
             WHERE channel_id = {channel_id} AND user_id = {user_id} \
             AND (last_read_message_id IS NULL OR last_read_message_id < {message_id})"
        )
        .statement()
        .await?;

        Ok(())
    }

    pub async fn mark_read_to_newest(channel_id: u64, user_id: u64) -> laravel::Result<()> {
        if let Some(newest) = Message::newest_id(channel_id).await? {
            Self::mark_read(channel_id, user_id, newest).await?;
        }

        Ok(())
    }
}
