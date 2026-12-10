#![allow(dead_code)]

use app::models::{Channel, ChannelMember, User, Workspace, WorkspaceMember};
use laravel::model::create;

pub async fn workspace() -> laravel::Result<Workspace> {
    let owner = User::factory().create().await?;

    create!(Workspace {
        name: "Acme",
        slug: format!("acme-{}", owner.id),
        created_by: owner.id,
    })
    .await
}

pub async fn member_of(workspace: &Workspace) -> laravel::Result<User> {
    let user = User::factory().create().await?;

    create!(WorkspaceMember {
        workspace_id: workspace.id,
        user_id: user.id,
    })
    .await?;

    Ok(user)
}

pub async fn channel(workspace: &Workspace, name: &str, is_private: bool, owner: &User) -> laravel::Result<Channel> {
    create!(Channel {
        workspace_id: workspace.id,
        name: name,
        topic: format!("topic of {name}"),
        is_private: is_private,
        created_by: owner.id,
    })
    .await
}

pub async fn join(channel: &Channel, user: &User) -> laravel::Result<()> {
    create!(ChannelMember {
        channel_id: channel.id,
        user_id: user.id,
    })
    .await?;

    Ok(())
}
