use laravel::prelude::*;
use laravel::validation::invalid;
use serde::Deserialize;

use crate::events::ReactionsChanged;
use crate::http::handlers::messages::publish;
use crate::models::{Channel, Message, MessagePolicy, Reaction, ReactionView, User};

#[laravel::input]
#[validate(authenticated)]
pub struct NewReaction {
    #[validate(required)]
    emoji: String,
}

#[derive(Deserialize)]
pub struct ReactionParams {
    emoji: String,
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    message: Message,
    Valid(input): Valid<NewReaction>,
) -> laravel::Result<Json<Vec<ReactionView>>> {
    if !Reaction::ALLOWED.contains(&input.emoji.as_str()) {
        invalid!(emoji => "That emoji is not available.");
    }
    let channel = reactable(&user, &message).await?;

    Reaction::add(message.id, user.id, &input.emoji).await?;

    changed(&message, &channel).await
}

pub async fn destroy(
    Authenticated(user): Authenticated<User>,
    message: Message,
    Params(params): Params<ReactionParams>,
) -> laravel::Result<Json<Vec<ReactionView>>> {
    let channel = reactable(&user, &message).await?;

    Reaction::remove(message.id, user.id, &params.emoji).await?;

    changed(&message, &channel).await
}

async fn reactable(user: &User, message: &Message) -> laravel::Result<Channel> {
    laravel::abort_if(message.deleted_at.is_some(), 404)?;
    let channel = Channel::find_or_fail(message.channel_id).await?;
    user.authorize(MessagePolicy::create, &channel).await?;

    Ok(channel)
}

async fn changed(message: &Message, channel: &Channel) -> laravel::Result<Json<Vec<ReactionView>>> {
    let reactions = Reaction::of(message.id).await?;
    publish(
        ReactionsChanged {
            message_id: message.id,
            channel_id: channel.id,
            reactions: reactions.clone(),
        }
        .dispatch(),
    )
    .await;

    Ok(Json(reactions))
}
