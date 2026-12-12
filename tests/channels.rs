mod support;

use app::models::{ChannelMember, User};
use laravel::testing::prelude::*;

#[laravel::test]
async fn private_channel_hidden_from_non_member(app: Application) -> laravel::Result<()> {
    let workspace = support::workspace().await?;
    let owner = support::member_of(&workspace).await?;
    let outsider_in_channel = support::member_of(&workspace).await?;
    let channel = support::channel(&workspace, "secret-plans", true, &owner).await?;
    support::join(&channel, &owner).await?;

    app.get("/channels/secret-plans")
        .acting_as(&outsider_in_channel)
        .await
        .assert_forbidden()
        .assert_dont_see("topic of secret-plans");

    Ok(())
}

#[laravel::test]
async fn private_channel_open_to_its_member(app: Application) -> laravel::Result<()> {
    let workspace = support::workspace().await?;
    let owner = support::member_of(&workspace).await?;
    let channel = support::channel(&workspace, "secret-plans", true, &owner).await?;
    support::join(&channel, &owner).await?;

    app.get("/channels/secret-plans")
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_inertia()
        .component("channels/Show")
        .equals("channel.name", "secret-plans");

    Ok(())
}

#[laravel::test]
async fn public_channel_open_to_workspace_member(app: Application) -> laravel::Result<()> {
    let workspace = support::workspace().await?;
    let owner = support::member_of(&workspace).await?;
    let reader = support::member_of(&workspace).await?;
    support::channel(&workspace, "general", false, &owner).await?;

    app.get("/channels/general")
        .acting_as(&reader)
        .await
        .assert_ok()
        .assert_inertia()
        .component("channels/Show")
        .equals("isMember", false);

    Ok(())
}

#[laravel::test]
async fn public_channel_closed_to_non_workspace_member(app: Application) -> laravel::Result<()> {
    let workspace = support::workspace().await?;
    let owner = support::member_of(&workspace).await?;
    support::channel(&workspace, "general", false, &owner).await?;
    let stranger = User::factory().create().await?;

    app.get("/channels/general")
        .acting_as(&stranger)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn guest_is_sent_to_login(app: Application) -> laravel::Result<()> {
    let workspace = support::workspace().await?;
    let owner = support::member_of(&workspace).await?;
    support::channel(&workspace, "general", false, &owner).await?;

    app.get("/channels/general").await.assert_redirect_to("/login");

    Ok(())
}

#[laravel::test]
async fn channel_name_is_validated(app: Application) -> laravel::Result<()> {
    let workspace = support::workspace().await?;
    let user = support::member_of(&workspace).await?;
    support::channel(&workspace, "taken", false, &user).await?;

    for bad in ["Bad Name!", "has_underscore", "", "taken", &"a".repeat(81)] {
        app.post("/channels")
            .acting_as(&user)
            .form([("name", bad)])
            .await
            .assert_invalid(&["name"]);
    }

    Ok(())
}

#[laravel::test]
async fn creating_a_channel_makes_the_creator_a_member(app: Application) -> laravel::Result<()> {
    let workspace = support::workspace().await?;
    let user = support::member_of(&workspace).await?;

    app.post("/channels")
        .acting_as(&user)
        .form([("name", "launch-team"), ("is_private", "true")])
        .await
        .assert_redirect_to("/channels/launch-team");

    app.assert_database_has(
        "channels",
        json!({ "name": "launch-team", "is_private": true, "workspace_id": workspace.id }),
    )
    .await;
    let member = ChannelMember::first_where(ChannelMember::user_id.eq(user.id)).await?;
    assert!(member.is_some());

    Ok(())
}

#[laravel::test]
async fn non_workspace_member_cannot_create_channels(app: Application) -> laravel::Result<()> {
    let stranger = User::factory().create().await?;

    app.post("/channels")
        .acting_as(&stranger)
        .form([("name", "nope")])
        .await
        .assert_forbidden();

    app.assert_database_missing("channels", json!({ "name": "nope" })).await;

    Ok(())
}

#[laravel::test]
async fn sidebar_lists_public_and_joined_private_channels(app: Application) -> laravel::Result<()> {
    let workspace = support::workspace().await?;
    let owner = support::member_of(&workspace).await?;
    let user = support::member_of(&workspace).await?;
    support::channel(&workspace, "general", false, &owner).await?;
    let mine = support::channel(&workspace, "mine", true, &owner).await?;
    support::channel(&workspace, "theirs", true, &owner).await?;
    support::join(&mine, &user).await?;

    app.get("/")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("channels.0.name", "general")
        .equals("channels.0.isMember", false)
        .equals("channels.1.name", "mine")
        .equals("channels.1.isMember", true)
        .missing("channels.2");

    Ok(())
}

#[laravel::test]
async fn joining_a_public_channel_is_idempotent(app: Application) -> laravel::Result<()> {
    let workspace = support::workspace().await?;
    let owner = support::member_of(&workspace).await?;
    let user = support::member_of(&workspace).await?;
    let channel = support::channel(&workspace, "general", false, &owner).await?;

    for _ in 0..2 {
        app.post("/channels/general/members")
            .acting_as(&user)
            .await
            .assert_redirect_to("/channels/general");
    }

    let rows = ChannelMember::query()
        .filter(ChannelMember::channel_id.eq(channel.id) & ChannelMember::user_id.eq(user.id))
        .count()
        .await?;
    assert_eq!(rows, 1);

    Ok(())
}

#[laravel::test]
async fn cannot_join_a_private_channel(app: Application) -> laravel::Result<()> {
    let workspace = support::workspace().await?;
    let owner = support::member_of(&workspace).await?;
    let user = support::member_of(&workspace).await?;
    support::channel(&workspace, "secret", true, &owner).await?;

    app.post("/channels/secret/members")
        .acting_as(&user)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn channel_name_is_lowercased(app: Application) -> laravel::Result<()> {
    let workspace = support::workspace().await?;
    let user = support::member_of(&workspace).await?;

    app.post("/channels")
        .acting_as(&user)
        .form([("name", "Launch")])
        .await
        .assert_redirect_to("/channels/launch");

    Ok(())
}
