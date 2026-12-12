use laravel::db;
use laravel::http::Created;
use laravel::model::create;
use laravel::prelude::*;
use laravel::validation::invalid;
use serde_json::{Value, json};

use crate::events::{MessageCreated, RepliesChanged};
use crate::http::handlers::messages::{NewMessage, publish};
use crate::models::{Attachment, Channel, ChannelPolicy, Message, MessagePolicy, MessageView, User};

pub async fn index(Authenticated(user): Authenticated<User>, root: Message) -> laravel::Result<Json<Value>> {
    laravel::abort_if(root.deleted_at.is_some() || root.parent_id.is_some(), 404)?;
    let channel = Channel::find_or_fail(root.channel_id).await?;
    user.authorize(ChannelPolicy::view, &channel).await?;

    let root = Message::query()
        .with(Message::user)
        .filter(Message::id.eq(root.id))
        .first()
        .await?
        .or_abort(404)?;
    let replies = root.replies().await?;

    Ok(Json(json!({
        "root": Message::views(std::slice::from_ref(&root)).await?.remove(0),
        "replies": Message::views(&replies).await?,
    })))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    root: Message,
    Valid(input): Valid<NewMessage>,
) -> laravel::Result<Created<MessageView>> {
    laravel::abort_if(root.deleted_at.is_some(), 404)?;
    let channel = Channel::find_or_fail(root.channel_id).await?;
    user.authorize(MessagePolicy::create, &channel).await?;
    if root.parent_id.is_some() {
        invalid!(body => "Replies cannot be nested.");
    }
    let files = input.files(&user, &channel).await?;

    let reply = db::transaction(async |_tx| {
        let reply = create!(Message {
            channel_id: root.channel_id,
            user_id: user.id,
            parent_id: root.id,
            body: input.body(),
        })
        .await?;
        Attachment::attach(&files, reply.id).await?;

        Ok(reply)
    })
    .await?;

    let view = reply.hydrated(&user).await?;
    publish(MessageCreated { message: view.clone() }.dispatch()).await;
    announce(root.id, root.channel_id).await;

    Ok(Created(view))
}

// The count after a reply was added or removed. Whole state, so the client never has to guess.
pub async fn announce(root_id: u64, channel_id: u64) {
    let stats = match Message::reply_stats(&[root_id]).await {
        Ok(mut stats) => stats.remove(&root_id).unwrap_or_default(),
        Err(error) => return tracing::warn!(%error, "reply count lookup failed"),
    };

    publish(
        RepliesChanged {
            message_id: root_id,
            channel_id,
            reply_count: stats.count,
            last_reply_at: stats.last_reply_at,
        }
        .dispatch(),
    )
    .await;
}
