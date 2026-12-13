use laravel::http::NoContent;
use laravel::prelude::*;
use laravel::validation::invalid;

use crate::http::handlers::channel_members;
use crate::models::{Channel, ChannelPolicy, User, Workspace};

#[laravel::input]
#[validate(authenticated)]
pub struct Invitation {
    user_id: u64,
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    channel: Channel,
    Valid(input): Valid<Invitation>,
) -> laravel::Result<NoContent> {
    user.authorize(ChannelPolicy::invite, &channel).await?;

    let workspace = Workspace::find_or_fail(channel.workspace_id).await?;
    if !workspace.has_member(input.user_id).await? {
        invalid!(user_id => "That person is not in this workspace.");
    }
    channel_members::add(&channel, input.user_id).await?;

    Ok(NoContent)
}
