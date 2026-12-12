use laravel::auth::{Access, policy};
use laravel::model::{BelongsTo, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::Serialize;

use crate::models::{Channel, ChannelPolicy, User, WorkspaceMember};

#[model]
pub struct Message {
    pub id: u64,
    pub channel_id: u64,
    pub user_id: u64,
    pub body: String,
    pub edited_at: Option<Timestamp>,
    pub deleted_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub user: BelongsTo<User>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MessageView {
    pub id: u64,
    pub channel_id: u64,
    pub user_id: u64,
    pub user_name: String,
    pub body: String,
    pub edited_at: Option<Timestamp>,
    pub created_at: Timestamp,
}

impl Message {
    pub const PAGE_SIZE: u64 = 50;
    pub const MAX_PAGE_SIZE: u64 = 100;

    pub async fn page(channel_id: u64, before: Option<u64>, limit: u64) -> laravel::Result<Vec<Message>> {
        let limit = limit.clamp(1, Self::MAX_PAGE_SIZE);
        let mut query = Message::query()
            .with(Message::user)
            .filter(Message::channel_id.eq(channel_id) & Message::deleted_at.is_null());

        if let Some(before) = before {
            query = query.filter(Message::id.lt(before));
        }

        query.order_by(Message::id.desc()).limit(limit).get().await
    }

    pub async fn newest_id(channel_id: u64) -> laravel::Result<Option<u64>> {
        Message::query()
            .filter(Message::channel_id.eq(channel_id) & Message::deleted_at.is_null())
            .order_by(Message::id.desc())
            .first()
            .await
            .map(|message| message.map(|message| message.id))
    }

    pub fn view(&self, author: &User) -> MessageView {
        MessageView {
            id: self.id,
            channel_id: self.channel_id,
            user_id: self.user_id,
            user_name: author.name.clone(),
            body: self.body.clone(),
            edited_at: self.edited_at,
            created_at: self.created_at,
        }
    }
}

pub struct MessagePolicy;

#[policy]
impl MessagePolicy {
    pub async fn create(user: &User, channel: &Channel) -> laravel::Result<Access> {
        let allowed = user.can(ChannelPolicy::view, channel).await? && channel.has_member(user).await?;

        Ok(if allowed {
            Access::allow()
        } else {
            Access::deny("Join this channel to post in it.")
        })
    }

    pub fn update(user: &User, message: &Message) -> Access {
        if user.id == message.user_id {
            Access::allow()
        } else {
            Access::deny("You can only edit your own messages.")
        }
    }

    pub async fn delete(user: &User, message: &Message) -> laravel::Result<Access> {
        if user.id == message.user_id {
            return Ok(Access::allow());
        }

        let channel = Channel::find_or_fail(message.channel_id).await?;

        Ok(if WorkspaceMember::is_admin(channel.workspace_id, user.id).await? {
            Access::allow()
        } else {
            Access::deny("You can only delete your own messages.")
        })
    }
}
