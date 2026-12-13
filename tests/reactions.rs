mod support;

use app::events::ReactionsChanged;
use laravel::broadcast;
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_member_reacts_and_the_channel_hears_the_whole_state(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let other = support::member_of(&room.workspace).await?;
    support::join(&room.channel, &other).await?;
    let message = support::message(&room.channel, &room.member, "ship it").await?;
    let broadcasts = broadcast::fake();

    for user in [&room.member, &other] {
        app.post(format!("/messages/{}/reactions", message.id))
            .acting_as(user)
            .json(json!({ "emoji": "👍" }))
            .await
            .assert_ok();
    }

    app.assert_database_has(
        "reactions",
        json!({ "message_id": message.id, "user_id": other.id, "emoji": "👍" }),
    )
    .await;
    broadcasts.assert_broadcasted_where::<ReactionsChanged>(|event| {
        event.channels == [format!("private-channel.{}", room.channel.id)]
            && event.payload["messageId"] == message.id
            && event.payload["channelId"] == room.channel.id
            && event.payload["reactions"][0]["emoji"] == "👍"
            && event.payload["reactions"][0]["userIds"] == json!([room.member.id, other.id])
    });

    Ok(())
}

#[laravel::test]
async fn reacting_twice_is_idempotent(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let message = support::message(&room.channel, &room.member, "hi").await?;

    for _ in 0..2 {
        app.post(format!("/messages/{}/reactions", message.id))
            .acting_as(&room.member)
            .json(json!({ "emoji": "🎉" }))
            .await
            .assert_ok()
            .assert_json_path("0.userIds", json!([room.member.id]));
    }

    app.assert_database_count("reactions", 1).await;

    Ok(())
}

#[laravel::test]
async fn only_known_emoji_are_accepted(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let message = support::message(&room.channel, &room.member, "hi").await?;

    for emoji in ["", "x", "<script>", "🦠🦠"] {
        app.post(format!("/messages/{}/reactions", message.id))
            .acting_as(&room.member)
            .json(json!({ "emoji": emoji }))
            .await
            .assert_unprocessable();
    }

    app.assert_database_count("reactions", 0).await;

    Ok(())
}

#[laravel::test]
async fn only_channel_members_react(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let lurker = support::member_of(&room.workspace).await?;
    let message = support::message(&room.channel, &room.member, "hi").await?;
    let broadcasts = broadcast::fake();

    app.post(format!("/messages/{}/reactions", message.id))
        .acting_as(&lurker)
        .json(json!({ "emoji": "👍" }))
        .await
        .assert_forbidden();
    app.post(format!("/messages/{}/reactions", message.id))
        .json(json!({ "emoji": "👍" }))
        .await
        .assert_unauthorized();

    app.assert_database_count("reactions", 0).await;
    broadcasts.assert_nothing_broadcasted();

    Ok(())
}

#[laravel::test]
async fn removing_only_removes_my_own_reaction(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let other = support::member_of(&room.workspace).await?;
    support::join(&room.channel, &other).await?;
    let message = support::message(&room.channel, &room.member, "hi").await?;
    for user in [&room.member, &other] {
        app.post(format!("/messages/{}/reactions", message.id))
            .acting_as(user)
            .json(json!({ "emoji": "👍" }))
            .await
            .assert_ok();
    }
    let broadcasts = broadcast::fake();

    app.delete(format!("/messages/{}/reactions/{}", message.id, "%F0%9F%91%8D"))
        .acting_as(&other)
        .await
        .assert_ok()
        .assert_json_path("0.userIds", json!([room.member.id]));

    app.assert_database_count("reactions", 1).await;
    broadcasts.assert_broadcasted_times::<ReactionsChanged>(1);

    Ok(())
}

#[laravel::test]
async fn deleted_messages_take_no_reactions(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let message = support::message(&room.channel, &room.member, "oops").await?;
    app.delete(format!("/messages/{}", message.id))
        .acting_as(&room.member)
        .await
        .assert_no_content();

    app.post(format!("/messages/{}/reactions", message.id))
        .acting_as(&room.member)
        .json(json!({ "emoji": "👍" }))
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn history_carries_reactions_grouped_by_emoji(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let other = support::member_of(&room.workspace).await?;
    support::join(&room.channel, &other).await?;
    let message = support::message(&room.channel, &room.member, "hi").await?;
    for (user, emoji) in [(&room.member, "👍"), (&other, "🎉"), (&other, "👍")] {
        app.post(format!("/messages/{}/reactions", message.id))
            .acting_as(user)
            .json(json!({ "emoji": emoji }))
            .await
            .assert_ok();
    }

    app.get("/channels/general/messages")
        .acting_as(&room.member)
        .json(json!({}))
        .await
        .assert_ok()
        .assert_json_path("0.reactions.0.emoji", "👍")
        .assert_json_path("0.reactions.0.userIds", json!([room.member.id, other.id]))
        .assert_json_path("0.reactions.1.emoji", "🎉");

    Ok(())
}

#[laravel::test]
async fn the_allowed_emoji_are_shared_with_the_client(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;

    app.get("/")
        .acting_as(&room.member)
        .await
        .assert_inertia()
        .equals("emoji.0", "👍");

    Ok(())
}
