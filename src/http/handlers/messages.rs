use laravel::http::{Created, NoContent};
use laravel::model::{create, update};
use laravel::prelude::*;

use crate::models::{Channel, Message, MessagePolicy, MessageView, User};

#[laravel::input(fills = Message)]
#[validate(authenticated)]
pub struct MessageBody {
    #[validate(required, max_length(10000))]
    body: String,
}

#[laravel::query]
pub struct History {
    before: Option<u64>,
    #[default = 50]
    limit: u64,
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    channel: Channel,
    Query(history): Query<History>,
) -> laravel::Result<Json<Vec<MessageView>>> {
    user.authorize(crate::models::ChannelPolicy::view, &channel).await?;

    let messages = Message::page(channel.id, history.before, history.limit).await?;

    Ok(Json(
        messages.iter().map(|message| message.view(&message.user)).collect(),
    ))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    channel: Channel,
    Valid(input): Valid<MessageBody>,
) -> laravel::Result<Created<MessageView>> {
    user.authorize(MessagePolicy::create, &channel).await?;

    let message = create!(Message {
        channel_id: channel.id,
        user_id: user.id,
        ..input
    })
    .await?;

    Ok(Created(message.view(&user)))
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    mut message: Message,
    Valid(input): Valid<MessageBody>,
) -> laravel::Result<Json<MessageView>> {
    laravel::abort_if(message.deleted_at.is_some(), 404)?;
    user.authorize(MessagePolicy::update, &message).await?;

    update!(message {
        edited_at: laravel::now(),
        ..input
    })
    .await?;

    Ok(Json(message.view(&user)))
}

pub async fn destroy(Authenticated(user): Authenticated<User>, mut message: Message) -> laravel::Result<NoContent> {
    laravel::abort_if(message.deleted_at.is_some(), 404)?;
    user.authorize(MessagePolicy::delete, &message).await?;

    update!(message {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(NoContent)
}
