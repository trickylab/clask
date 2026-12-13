use laravel::http::NoContent;
use laravel::prelude::*;

use crate::models::{Channel, ChannelMember, ChannelPolicy, Message, User};

#[laravel::input]
#[validate(authenticated)]
pub struct Read {
    message_id: u64,
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    channel: Channel,
    Valid(input): Valid<Read>,
) -> laravel::Result<NoContent> {
    user.authorize(ChannelPolicy::view, &channel).await?;
    laravel::abort_unless(channel.has_member(&user).await?, 403)?;

    // Never past this channel's newest message: a made-up id would otherwise hide everything posted later.
    if let Some(newest) = Message::newest_id(channel.id).await? {
        ChannelMember::mark_read(channel.id, user.id, input.message_id.min(newest)).await?;
    }

    Ok(NoContent)
}
