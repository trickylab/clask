use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::model::create;
use laravel::prelude::*;

use crate::models::{Channel, ChannelMember, ChannelPolicy, Message, MessageView, User, Workspace};

#[laravel::input(fills = Channel)]
#[validate(authenticated)]
pub struct NewChannel {
    #[transform(lowercase)]
    #[validate(required, regex(r"\A[a-z0-9-]{1,80}\z"), unique(Channel::name))]
    name: String,
    #[serde(default)]
    is_private: bool,
}

pub async fn show(Authenticated(user): Authenticated<User>, channel: Channel) -> laravel::Result<Page> {
    user.authorize(ChannelPolicy::view, &channel).await?;

    let is_member = channel.has_member(&user).await?;
    let messages: Vec<MessageView> = Message::page(channel.id, None, Message::PAGE_SIZE)
        .await?
        .iter()
        .map(|message| message.view(&message.user))
        .collect();

    Ok(inertia::render(
        "channels/Show",
        props! { channel => &channel, isMember => is_member, messages => messages },
    ))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<NewChannel>,
) -> laravel::Result<Redirect> {
    let workspace = Workspace::for_member(&user).await?.or_abort(403)?;

    let channel = db::transaction(async |_tx| {
        let channel = create!(Channel {
            workspace_id: workspace.id,
            created_by: user.id,
            ..input
        })
        .await?;

        create!(ChannelMember {
            channel_id: channel.id,
            user_id: user.id,
        })
        .await?;

        Ok(channel)
    })
    .await?;

    Ok(redirect!(show, &channel))
}
