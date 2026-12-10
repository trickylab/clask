use laravel::model::create;
use laravel::prelude::*;

use crate::http::handlers::channels;
use crate::models::{Channel, ChannelMember, ChannelPolicy, User};

pub async fn store(Authenticated(user): Authenticated<User>, channel: Channel) -> laravel::Result<Redirect> {
    user.authorize(ChannelPolicy::join, &channel).await?;

    if !channel.has_member(&user).await? {
        create!(ChannelMember {
            channel_id: channel.id,
            user_id: user.id,
        })
        .await?;
    }

    Ok(redirect!(channels::show, &channel))
}
