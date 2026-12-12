use laravel::db;
use laravel::model::create;
use laravel::prelude::*;
use laravel::validation::invalid;

use crate::events::ChannelsChanged;
use crate::http::handlers::{channels, messages::publish};
use crate::models::{Channel, ChannelMember, User, Workspace};

#[laravel::input]
#[validate(authenticated)]
pub struct NewDirectMessage {
    user_id: u64,
}

// Finds or creates the one DM channel for this pair, then opens it.
pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<NewDirectMessage>,
) -> laravel::Result<Redirect> {
    let workspace = Workspace::for_member(&user).await?.or_abort(403)?;
    if input.user_id == user.id || !workspace.has_member(input.user_id).await? {
        invalid!(user_id => "Choose someone else in this workspace.");
    }

    let name = Channel::dm_name(user.id, input.user_id);
    let find = async || {
        Channel::query()
            .filter(Channel::workspace_id.eq(workspace.id) & Channel::name.eq(&name))
            .first()
            .await
    };

    let channel = match find().await? {
        Some(channel) => channel,
        None => {
            let created = db::transaction(async |_tx| {
                let channel = create!(Channel {
                    workspace_id: workspace.id,
                    name: &name,
                    is_private: true,
                    is_dm: true,
                    created_by: user.id,
                })
                .await?;
                for member in [user.id, input.user_id] {
                    create!(ChannelMember {
                        channel_id: channel.id,
                        user_id: member,
                    })
                    .await?;
                }

                Ok(channel)
            })
            .await;

            match created {
                Ok(channel) => {
                    publish(ChannelsChanged { user_id: input.user_id }.dispatch()).await;
                    channel
                }
                // Both people opened it at once: the unique name let one insert win, so use that row.
                Err(error) => find().await?.ok_or(error)?,
            }
        }
    };

    Ok(redirect!(channels::show, &channel))
}
