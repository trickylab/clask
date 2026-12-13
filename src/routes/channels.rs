use laravel::broadcast::{Channels, Member};
use laravel::prelude::*;

use crate::models::{Channel, ChannelPolicy, User, Workspace};

pub fn routes(channel: &mut Channels) {
    channel.private("channel.{channel}", channel_messages);
    channel.private("user.{id}", own_user);
    channel.presence("workspace.{workspace}", online);
}

async fn channel_messages(channel: Channel, Authenticated(user): Authenticated<User>) -> laravel::Result<bool> {
    user.can(ChannelPolicy::view, &channel).await
}

async fn own_user(Params(id): Params<u64>, Authenticated(user): Authenticated<User>) -> bool {
    user.id == id
}

// Who is online. Only workspace members join, and every subscriber sees the same `{id, name}`.
async fn online(workspace: Workspace, Authenticated(user): Authenticated<User>) -> laravel::Result<Option<Member>> {
    if !workspace.has_member(user.id).await? {
        return Ok(None);
    }

    Ok(Some(Member::new(
        user.id.to_string(),
        serde_json::json!({ "id": user.id, "name": user.name }),
    )?))
}
