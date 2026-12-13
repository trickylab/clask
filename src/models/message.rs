use std::collections::HashMap;

use laravel::auth::{Access, policy};
use laravel::model::{BelongsTo, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::Serialize;

use crate::models::{
    Attachment, AttachmentView, Channel, ChannelPolicy, Reaction, ReactionView, User, WorkspaceMember,
};

#[model]
pub struct Message {
    pub id: u64,
    pub channel_id: u64,
    pub user_id: u64,
    pub parent_id: Option<u64>,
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
    pub parent_id: Option<u64>,
    pub reactions: Vec<ReactionView>,
    pub attachments: Vec<AttachmentView>,
    pub reply_count: u64,
    pub last_reply_at: Option<Timestamp>,
}

#[derive(Clone, Copy, Default)]
pub struct ReplyStats {
    pub count: u64,
    pub last_reply_at: Option<Timestamp>,
}

impl Message {
    pub const PAGE_SIZE: u64 = 50;
    pub const MAX_PAGE_SIZE: u64 = 100;
    pub const MAX_REPLIES: u64 = 500;

    pub async fn page(channel_id: u64, before: Option<u64>, limit: u64) -> laravel::Result<Vec<Message>> {
        let limit = limit.clamp(1, Self::MAX_PAGE_SIZE);
        let mut query = Message::query()
            .with(Message::user)
            .filter(Message::channel_id.eq(channel_id) & Message::deleted_at.is_null() & Message::parent_id.is_null());

        if let Some(before) = before {
            query = query.filter(Message::id.lt(before));
        }

        query.order_by(Message::id.desc()).limit(limit).get().await
    }

    pub const SEARCH_PAGE: u64 = 20;

    // Newest first, one page plus one row so the caller knows whether more exist. Only what `user` may see: channels in
    // their workspaces that are public or that they joined (a DM is a private channel of two), never deleted rows.
    pub async fn search(
        user: &User,
        text: &str,
        channel: Option<&str>,
        before: Option<u64>,
    ) -> laravel::Result<(Vec<Message>, bool)> {
        let text = text.trim();
        if text.is_empty() {
            return Ok((Vec::new(), false));
        }

        let user_id = user.id;
        let channel = channel.unwrap_or_default().to_owned();
        let before = before.map_or(i64::MAX, |id| id.min(i64::MAX as u64) as i64);
        let limit = (Self::SEARCH_PAGE + 1) as i64;
        let rows = laravel::db::query!(
            "SELECT m.id AS id FROM messages m \
             JOIN channels c ON c.id = m.channel_id \
             WHERE m.deleted_at IS NULL AND c.archived_at IS NULL \
               AND c.workspace_id IN (SELECT workspace_id FROM workspace_members WHERE user_id = {user_id}) \
               AND (NOT c.is_private OR c.id IN (SELECT channel_id FROM channel_members WHERE user_id = {user_id})) \
               AND ({channel} = '' OR c.name = {channel}) \
               AND m.id < {before} \
               AND to_tsvector('simple', regexp_replace(m.body, '<@[0-9]+>', ' ', 'g')) \
                   @@ websearch_to_tsquery('simple', {text}) \
             ORDER BY m.id DESC LIMIT {limit}"
        )
        .select()
        .await?;

        let mut ids = Vec::with_capacity(rows.len());
        for row in rows {
            ids.push(row.try_get::<i64>("id")? as u64);
        }
        let has_more = ids.len() as u64 > Self::SEARCH_PAGE;
        ids.truncate(Self::SEARCH_PAGE as usize);
        if ids.is_empty() {
            return Ok((Vec::new(), false));
        }

        let messages = Message::query()
            .with(Message::user)
            .filter(Message::id.is_in(ids))
            .order_by(Message::id.desc())
            .get()
            .await?;

        Ok((messages, has_more))
    }

    pub async fn newest_id(channel_id: u64) -> laravel::Result<Option<u64>> {
        Message::query()
            .filter(Message::channel_id.eq(channel_id) & Message::deleted_at.is_null())
            .order_by(Message::id.desc())
            .first()
            .await
            .map(|message| message.map(|message| message.id))
    }

    pub async fn replies(&self) -> laravel::Result<Vec<Message>> {
        Message::query()
            .with(Message::user)
            .filter(Message::parent_id.eq(self.id) & Message::deleted_at.is_null())
            .order_by(Message::id)
            .limit(Self::MAX_REPLIES)
            .get()
            .await
    }

    // Live replies per root. A root with none is absent from the map.
    pub async fn reply_stats(root_ids: &[u64]) -> laravel::Result<HashMap<u64, ReplyStats>> {
        let mut stats = HashMap::new();
        if root_ids.is_empty() {
            return Ok(stats);
        }

        let rows = laravel::db::query!(
            "SELECT parent_id, COUNT(*) AS replies, MAX(created_at) AS last_reply_at \
             FROM messages WHERE parent_id IN ({...root_ids}) AND deleted_at IS NULL GROUP BY parent_id"
        )
        .select()
        .await?;

        for row in rows {
            stats.insert(
                row.try_get::<i64>("parent_id")? as u64,
                ReplyStats {
                    count: row.try_get::<i64>("replies")? as u64,
                    last_reply_at: row.try_get("last_reply_at")?,
                },
            );
        }

        Ok(stats)
    }

    // Views with reactions and reply counts filled in; `view` alone is the bare row.
    pub async fn views(messages: &[Message]) -> laravel::Result<Vec<MessageView>> {
        Self::decorate(messages.iter().map(|message| message.view(&message.user)).collect()).await
    }

    pub async fn hydrated(&self, author: &User) -> laravel::Result<MessageView> {
        Ok(Self::decorate(vec![self.view(author)]).await?.remove(0))
    }

    async fn decorate(mut views: Vec<MessageView>) -> laravel::Result<Vec<MessageView>> {
        let ids: Vec<u64> = views.iter().map(|view| view.id).collect();
        let mut reactions = Reaction::grouped(&ids).await?;
        let mut attachments = Attachment::grouped(&ids).await?;
        let stats = Self::reply_stats(&ids).await?;

        for view in &mut views {
            view.reactions = reactions.remove(&view.id).unwrap_or_default();
            view.attachments = attachments.remove(&view.id).unwrap_or_default();
            let stat = stats.get(&view.id).copied().unwrap_or_default();
            view.reply_count = stat.count;
            view.last_reply_at = stat.last_reply_at;
        }

        Ok(views)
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
            parent_id: self.parent_id,
            reactions: Vec::new(),
            attachments: Vec::new(),
            reply_count: 0,
            last_reply_at: None,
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

    // Whoever left a private channel can no longer change what they wrote there.
    pub async fn update(user: &User, message: &Message) -> laravel::Result<Access> {
        let channel = Channel::find_or_fail(message.channel_id).await?;

        Ok(
            if user.id == message.user_id && user.can(ChannelPolicy::view, &channel).await? {
                Access::allow()
            } else {
                Access::deny("You can only edit your own messages.")
            },
        )
    }

    pub async fn delete(user: &User, message: &Message) -> laravel::Result<Access> {
        let channel = Channel::find_or_fail(message.channel_id).await?;
        // An admin moderates what they can see: not other people's DMs or private channels.
        if !user.can(ChannelPolicy::view, &channel).await? {
            return Ok(Access::deny("You can only delete your own messages."));
        }

        Ok(
            if user.id == message.user_id || WorkspaceMember::is_admin(channel.workspace_id, user.id).await? {
                Access::allow()
            } else {
                Access::deny("You can only delete your own messages.")
            },
        )
    }
}
