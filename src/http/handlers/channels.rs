use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;

use crate::models::{Channel, ChannelMember, ChannelPolicy, Message, MessageView, User, Workspace};
use serde_json::{Value, json};

#[laravel::input(fills = Channel)]
#[validate(authenticated)]
pub struct NewChannel {
    #[transform(lowercase)]
    #[validate(required, regex(r"\A[a-z0-9-]{1,80}\z"), unique(Channel::name))]
    name: String,
    #[serde(default)]
    is_private: bool,
}

#[laravel::input]
#[validate(authenticated)]
pub struct ChannelTopic {
    #[validate(max_length(250))]
    topic: Option<String>,
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let mut browse: Vec<Value> = Vec::new();
    for channel in Channel::browsable_by(&user).await? {
        browse.push(json!({
            "id": channel.id,
            "name": channel.name,
            "topic": channel.topic,
            "memberCount": channel.member_count().await?,
            "isMember": channel.has_member(&user).await?,
        }));
    }

    Ok(inertia::render("channels/Index", props! { browse }))
}

pub async fn show(Authenticated(user): Authenticated<User>, channel: Channel) -> laravel::Result<Page> {
    user.authorize(ChannelPolicy::view, &channel).await?;

    let is_member = channel.has_member(&user).await?;
    if is_member {
        ChannelMember::mark_read_to_newest(channel.id, user.id).await?;
    }
    let members = channel.members().await?;
    let messages: Vec<MessageView> = Message::page(channel.id, None, Message::PAGE_SIZE)
        .await?
        .iter()
        .map(|message| message.view(&message.user))
        .collect();

    Ok(inertia::render(
        "channels/Show",
        props! { channel => &channel, isMember => is_member, messages => messages, channelMembers => members },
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

pub async fn update(
    Authenticated(user): Authenticated<User>,
    mut channel: Channel,
    Valid(input): Valid<ChannelTopic>,
) -> laravel::Result<Json<Channel>> {
    user.authorize(ChannelPolicy::edit, &channel).await?;

    let topic = input
        .topic
        .map(|topic| topic.trim().to_string())
        .filter(|topic| !topic.is_empty());
    update!(channel { topic: topic }).await?;

    Ok(Json(channel))
}
