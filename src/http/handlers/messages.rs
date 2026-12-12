use laravel::db;
use laravel::http::{Created, NoContent};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::invalid;

use crate::events::{MessageCreated, MessageDeleted, MessageUpdated};
use crate::models::{Attachment, Channel, ChannelPolicy, Message, MessagePolicy, MessageView, User};

#[laravel::input(fills = Message)]
#[validate(authenticated)]
pub struct MessageBody {
    #[validate(required, max_length(10000))]
    body: String,
}

// A message or a reply: text, files already uploaded to this channel, or both.
#[laravel::input]
#[validate(authenticated)]
pub struct NewMessage {
    #[validate(max_length(10000))]
    body: Option<String>,
    #[serde(default)]
    #[validate(max_items(10))]
    attachment_ids: Vec<u64>,
}

impl NewMessage {
    pub fn body(&self) -> String {
        self.body.clone().unwrap_or_default()
    }

    pub async fn files(&self, user: &User, channel: &Channel) -> laravel::Result<Vec<u64>> {
        if self.body().trim().is_empty() && self.attachment_ids.is_empty() {
            invalid!(body => "Write a message or attach a file.");
        }

        let mut ids = self.attachment_ids.clone();
        ids.sort_unstable();
        ids.dedup();
        Attachment::ensure_attachable(&ids, user.id, channel.id).await?;

        Ok(ids)
    }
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
    user.authorize(ChannelPolicy::view, &channel).await?;

    let messages = Message::page(channel.id, history.before, history.limit).await?;

    Ok(Json(Message::views(&messages).await?))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    channel: Channel,
    Valid(input): Valid<NewMessage>,
) -> laravel::Result<Created<MessageView>> {
    user.authorize(MessagePolicy::create, &channel).await?;
    let files = input.files(&user, &channel).await?;

    let message = db::transaction(async |_tx| {
        let message = create!(Message {
            channel_id: channel.id,
            user_id: user.id,
            body: input.body(),
        })
        .await?;
        Attachment::attach(&files, message.id).await?;

        Ok(message)
    })
    .await?;

    let view = message.hydrated(&user).await?;
    publish(MessageCreated { message: view.clone() }.dispatch()).await;

    Ok(Created(view))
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

    let view = message.hydrated(&user).await?;
    publish(MessageUpdated { message: view.clone() }.dispatch()).await;

    Ok(Json(view))
}

pub async fn destroy(Authenticated(user): Authenticated<User>, mut message: Message) -> laravel::Result<NoContent> {
    laravel::abort_if(message.deleted_at.is_some(), 404)?;
    user.authorize(MessagePolicy::delete, &message).await?;

    update!(message {
        deleted_at: laravel::now()
    })
    .await?;

    publish(
        MessageDeleted {
            id: message.id,
            channel_id: message.channel_id,
            parent_id: message.parent_id,
        }
        .dispatch(),
    )
    .await;
    if let Some(root_id) = message.parent_id {
        crate::http::handlers::replies::announce(root_id, message.channel_id).await;
    }

    Ok(NoContent)
}

// The row is already saved; failing the request would make the client resend and duplicate...
pub async fn publish(dispatch: impl Future<Output = laravel::Result<()>>) {
    if let Err(error) = dispatch.await {
        let cause = error.chain().map(ToString::to_string).collect::<Vec<_>>().join(": ");
        tracing::warn!(cause, "message broadcast failed");
    }
}
