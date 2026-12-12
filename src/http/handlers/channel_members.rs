use laravel::http::NoContent;
use laravel::model::create;
use laravel::prelude::*;

use crate::http::handlers::channels;
use crate::models::{Channel, ChannelMember, ChannelPolicy, User};

pub async fn store(Authenticated(user): Authenticated<User>, channel: Channel) -> laravel::Result<Redirect> {
    user.authorize(ChannelPolicy::join, &channel).await?;
    add(&channel, user.id).await?;

    Ok(redirect!(channels::show, &channel))
}

pub async fn destroy(Authenticated(user): Authenticated<User>, channel: Channel) -> laravel::Result<NoContent> {
    ChannelMember::query()
        .filter(ChannelMember::channel_id.eq(channel.id) & ChannelMember::user_id.eq(user.id))
        .delete()
        .await?;

    Ok(NoContent)
}

pub async fn add(channel: &Channel, user_id: u64) -> laravel::Result<()> {
    let already = ChannelMember::query()
        .filter(ChannelMember::channel_id.eq(channel.id) & ChannelMember::user_id.eq(user_id))
        .exists()
        .await?;

    if !already {
        create!(ChannelMember {
            channel_id: channel.id,
            user_id: user_id,
        })
        .await?;
        ChannelMember::mark_read_to_newest(channel.id, user_id).await?;
    }

    Ok(())
}
