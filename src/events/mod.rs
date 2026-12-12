use laravel::broadcast::{Broadcast, Channel};
use laravel::event::Event;
use serde_json::{Value, json};

use laravel::time::Timestamp;

use crate::models::{MessageView, ReactionView};

#[derive(Event)]
#[event(broadcast(immediately))]
pub struct MessageCreated {
    pub message: MessageView,
}

#[derive(Event)]
#[event(broadcast(immediately))]
pub struct MessageUpdated {
    pub message: MessageView,
}

#[derive(Event)]
#[event(broadcast(immediately))]
pub struct MessageDeleted {
    pub id: u64,
    pub channel_id: u64,
    pub parent_id: Option<u64>,
}

// Carries the whole new state, so a repeated or reordered delivery cannot drift the client.
#[derive(Event)]
#[event(broadcast(immediately))]
pub struct ReactionsChanged {
    pub message_id: u64,
    pub channel_id: u64,
    pub reactions: Vec<ReactionView>,
}

#[derive(Event)]
#[event(broadcast(immediately))]
pub struct RepliesChanged {
    pub message_id: u64,
    pub channel_id: u64,
    pub reply_count: u64,
    pub last_reply_at: Option<Timestamp>,
}

// Tells one person to reload their sidebar: a DM started with them, or they were added to a private channel.
#[derive(Event)]
#[event(broadcast(immediately))]
pub struct ChannelsChanged {
    pub user_id: u64,
}

fn channel(channel_id: u64) -> laravel::Result<Vec<Channel>> {
    Ok(vec![Channel::private(format!("channel.{channel_id}"))?])
}

impl Broadcast for MessageCreated {
    fn broadcast_on(&self) -> laravel::Result<Vec<Channel>> {
        channel(self.message.channel_id)
    }

    fn broadcast_with(&self) -> laravel::Result<Value> {
        Ok(serde_json::to_value(&self.message)?)
    }
}

impl Broadcast for MessageUpdated {
    fn broadcast_on(&self) -> laravel::Result<Vec<Channel>> {
        channel(self.message.channel_id)
    }

    fn broadcast_with(&self) -> laravel::Result<Value> {
        Ok(serde_json::to_value(&self.message)?)
    }
}

impl Broadcast for MessageDeleted {
    fn broadcast_on(&self) -> laravel::Result<Vec<Channel>> {
        channel(self.channel_id)
    }

    fn broadcast_with(&self) -> laravel::Result<Value> {
        Ok(json!({ "id": self.id, "channelId": self.channel_id, "parentId": self.parent_id }))
    }
}

impl Broadcast for ReactionsChanged {
    fn broadcast_on(&self) -> laravel::Result<Vec<Channel>> {
        channel(self.channel_id)
    }

    fn broadcast_with(&self) -> laravel::Result<Value> {
        Ok(json!({ "messageId": self.message_id, "channelId": self.channel_id, "reactions": self.reactions }))
    }
}

impl Broadcast for RepliesChanged {
    fn broadcast_on(&self) -> laravel::Result<Vec<Channel>> {
        channel(self.channel_id)
    }

    fn broadcast_with(&self) -> laravel::Result<Value> {
        Ok(json!({
            "messageId": self.message_id,
            "channelId": self.channel_id,
            "replyCount": self.reply_count,
            "lastReplyAt": self.last_reply_at,
        }))
    }
}

impl Broadcast for ChannelsChanged {
    fn broadcast_on(&self) -> laravel::Result<Vec<Channel>> {
        Ok(vec![Channel::private(format!("user.{}", self.user_id))?])
    }

    fn broadcast_with(&self) -> laravel::Result<Value> {
        Ok(json!({}))
    }
}
