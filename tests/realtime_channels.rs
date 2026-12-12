mod support;

use app::events::ChannelsChanged;
use laravel::broadcast;
use laravel::testing::prelude::*;

async fn auth(app: &Application, user: &app::models::User, channel: String) -> laravel::testing::TestResponse {
    app.post("/broadcasting/auth")
        .acting_as(user)
        .json(json!({ "socket_id": "123.456", "channel_name": channel }))
        .await
}

#[laravel::test]
async fn a_user_channel_belongs_to_that_user_only(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let other = support::member_of(&room.workspace).await?;

    auth(&app, &room.member, format!("private-user.{}", room.member.id))
        .await
        .assert_ok();
    auth(&app, &room.member, format!("private-user.{}", other.id))
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn the_presence_channel_admits_workspace_members_and_names_them(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let stranger = app::models::User::factory().create().await?;
    let name = format!("presence-workspace.{}", room.workspace.id);

    let response = auth(&app, &room.member, name.clone()).await;
    response.assert_ok();
    let data = response.json()["channel_data"]
        .as_str()
        .map(str::to_owned)
        .expect("channel data");
    let data: serde_json::Value = serde_json::from_str(&data)?;
    assert_eq!(data["user_id"], room.member.id.to_string());
    assert_eq!(data["user_info"]["id"], room.member.id);
    assert_eq!(data["user_info"]["name"], room.member.name.as_str());

    auth(&app, &stranger, name).await.assert_forbidden();
    auth(&app, &room.member, "presence-workspace.999999".into())
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn being_added_to_a_private_channel_tells_that_person(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let invitee = support::member_of(&room.workspace).await?;
    let secret = support::channel(&room.workspace, "secret", true, &room.member).await?;
    support::join(&secret, &room.member).await?;
    let broadcasts = broadcast::fake();

    app.post("/channels/secret/invitations")
        .acting_as(&room.member)
        .json(json!({ "user_id": invitee.id }))
        .await
        .assert_no_content();

    broadcasts.assert_broadcasted_where::<ChannelsChanged>(|event| {
        event.channels == [format!("private-user.{}", invitee.id)]
    });

    Ok(())
}
