use laravel::broadcast::Channels;
use laravel::prelude::*;

use crate::models::{Channel, ChannelPolicy, User};

pub fn routes(channel: &mut Channels) {
    channel.private("channel.{channel}", channel_messages);
}

async fn channel_messages(channel: Channel, Authenticated(user): Authenticated<User>) -> laravel::Result<bool> {
    user.can(ChannelPolicy::view, &channel).await
}
