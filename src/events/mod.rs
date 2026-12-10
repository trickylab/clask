use laravel::broadcast::{Broadcast, Channel};
use laravel::event::Event;
use serde_json::{Value, json};

use crate::models::MessageView;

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
        Ok(json!({ "id": self.id, "channelId": self.channel_id }))
    }
}
