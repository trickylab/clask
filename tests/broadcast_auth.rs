mod support;

use laravel::testing::prelude::*;

async fn authorize(app: &Application, user: &app::models::User, channel: u64) -> laravel::testing::TestResponse {
    app.post("/broadcasting/auth")
        .acting_as(user)
        .json(json!({ "socket_id": "123.456", "channel_name": format!("private-channel.{channel}") }))
        .await
}

#[laravel::test]
async fn subscribe_allowed_for_member(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;

    let response = authorize(&app, &room.member, room.channel.id).await;

    response.assert_ok();
    assert!(response.json()["auth"].as_str().is_some_and(|auth| auth.contains(':')));

    Ok(())
}

#[laravel::test]
async fn subscribe_allowed_for_workspace_member_on_public_channel(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let lurker = support::member_of(&room.workspace).await?;

    authorize(&app, &lurker, room.channel.id).await.assert_ok();

    Ok(())
}

#[laravel::test]
async fn subscribe_requires_membership_on_private_channel(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let secret = support::channel(&room.workspace, "secret", true, &room.member).await?;
    support::join(&secret, &room.member).await?;
    let lurker = support::member_of(&room.workspace).await?;

    authorize(&app, &room.member, secret.id).await.assert_ok();
    authorize(&app, &lurker, secret.id).await.assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn subscribe_denied_outside_the_workspace(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let stranger = app::models::User::factory().create().await?;

    authorize(&app, &stranger, room.channel.id).await.assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn subscribe_denied_for_guests_and_unknown_channels(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;

    app.post("/broadcasting/auth")
        .json(json!({ "socket_id": "123.456", "channel_name": format!("private-channel.{}", room.channel.id) }))
        .await
        .assert_forbidden();

    authorize(&app, &room.member, 999_999_999).await.assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn presence_and_unregistered_channels_are_not_subscribable(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;

    for channel in ["private-example-channel", "private-users.1", "presence-channel.1"] {
        app.post("/broadcasting/auth")
            .acting_as(&room.member)
            .json(json!({ "socket_id": "123.456", "channel_name": channel }))
            .await
            .assert_forbidden();
    }

    Ok(())
}

#[laravel::test]
async fn pages_carry_the_reverb_key_for_echo(app: Application) {
    app.get("/login")
        .await
        .assert_see(r#"name="reverb-key" content="test-key""#);
}
