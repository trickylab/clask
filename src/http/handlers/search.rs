use std::collections::HashMap;

use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde::Serialize;

use crate::models::{Channel, Message, MessageView, User};

#[laravel::query]
pub struct Search {
    q: Option<String>,
    channel: Option<String>,
    before: Option<u64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Hit {
    #[serde(flatten)]
    message: MessageView,
    channel_name: String,
    is_dm: bool,
}

const MAX_QUERY_CHARS: usize = 200;

pub async fn index(Authenticated(user): Authenticated<User>, Query(search): Query<Search>) -> laravel::Result<Page> {
    let text: String = search.q.unwrap_or_default().chars().take(MAX_QUERY_CHARS).collect();
    let channel = search.channel.filter(|name| !name.is_empty());

    let (messages, has_more) = Message::search(&user, &text, channel.as_deref(), search.before).await?;

    let channel_ids: Vec<u64> = messages.iter().map(|message| message.channel_id).collect();
    let channels: HashMap<u64, Channel> = if channel_ids.is_empty() {
        HashMap::new()
    } else {
        Channel::query()
            .filter(Channel::id.is_in(channel_ids))
            .get()
            .await?
            .into_iter()
            .map(|channel| (channel.id, channel))
            .collect()
    };

    let results: Vec<Hit> = Message::views(&messages)
        .await?
        .into_iter()
        .filter_map(|message| {
            let channel = channels.get(&message.channel_id)?;

            Some(Hit {
                channel_name: channel.name.clone(),
                is_dm: channel.is_dm,
                message,
            })
        })
        .collect();

    Ok(inertia::render(
        "search/Index",
        props! { query => text.trim(), channel => channel, results => results, hasMore => has_more },
    ))
}
