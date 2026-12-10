use app::models::{Channel, Message, User, Workspace};
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn schema_roundtrip(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let workspace = create!(Workspace {
        name: "Acme",
        slug: "acme",
        created_by: user.id,
    })
    .await?;
    let channel = create!(Channel {
        workspace_id: workspace.id,
        name: "general",
        is_private: false,
        created_by: user.id,
    })
    .await?;
    let message = create!(Message {
        channel_id: channel.id,
        user_id: user.id,
        body: "hello",
    })
    .await?;

    assert_eq!(message.channel_id, channel.id);
    assert!(message.deleted_at.is_none());

    channel.delete().await?;

    app.assert_database_missing("messages", json!({ "id": message.id }))
        .await;

    Ok(())
}

#[laravel::test]
async fn channel_names_are_unique_per_workspace(_app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let workspace = create!(Workspace {
        name: "Acme",
        slug: "acme-unique",
        created_by: user.id,
    })
    .await?;
    let new_channel = || {
        create!(Channel {
            workspace_id: workspace.id,
            name: "random",
            is_private: false,
            created_by: user.id,
        })
    };

    new_channel().await?;

    assert!(new_channel().await.is_err());

    Ok(())
}
