mod support;

use app::events::{MessageCreated, MessageDeleted, MessageUpdated};
use laravel::broadcast;
use laravel::testing::prelude::*;

#[laravel::test]
async fn posting_broadcasts_the_message_to_the_channel(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let broadcasts = broadcast::fake();

    app.post("/channels/general/messages")
        .acting_as(&room.member)
        .json(json!({ "body": "live!" }))
        .await
        .assert_created();

    broadcasts.assert_broadcasted_times::<MessageCreated>(1);
    broadcasts.assert_broadcasted_where::<MessageCreated>(|event| {
        event.channels == [format!("private-channel.{}", room.channel.id)]
            && event.payload["body"] == "live!"
            && event.payload["userName"] == room.member.name.as_str()
            && event.payload["channelId"] == room.channel.id
    });

    Ok(())
}

#[laravel::test]
async fn a_rejected_post_broadcasts_nothing(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let lurker = support::member_of(&room.workspace).await?;
    let broadcasts = broadcast::fake();

    app.post("/channels/general/messages")
        .acting_as(&lurker)
        .json(json!({ "body": "nope" }))
        .await
        .assert_forbidden();
    app.post("/channels/general/messages")
        .acting_as(&room.member)
        .json(json!({ "body": "" }))
        .await
        .assert_unprocessable();

    broadcasts.assert_nothing_broadcasted();

    Ok(())
}

#[laravel::test]
async fn editing_and_deleting_broadcast_to_the_channel(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let message = support::message(&room.channel, &room.member, "v1").await?;
    let broadcasts = broadcast::fake();

    app.patch(format!("/messages/{}", message.id))
        .acting_as(&room.member)
        .json(json!({ "body": "v2" }))
        .await
        .assert_ok();
    app.delete(format!("/messages/{}", message.id))
        .acting_as(&room.member)
        .await
        .assert_no_content();

    broadcasts.assert_broadcasted_where::<MessageUpdated>(|event| {
        event.payload["id"] == message.id && event.payload["body"] == "v2" && event.payload["editedAt"].is_string()
    });
    broadcasts.assert_broadcasted_where::<MessageDeleted>(|event| {
        event.channels == [format!("private-channel.{}", room.channel.id)]
            && event.payload["id"] == message.id
            && event.payload["channelId"] == room.channel.id
    });

    Ok(())
}

#[laravel::test]
async fn forbidden_edit_and_delete_broadcast_nothing(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let colleague = support::member_of(&room.workspace).await?;
    let message = support::message(&room.channel, &room.member, "mine").await?;
    let broadcasts = broadcast::fake();

    app.patch(format!("/messages/{}", message.id))
        .acting_as(&colleague)
        .json(json!({ "body": "x" }))
        .await
        .assert_forbidden();
    app.delete(format!("/messages/{}", message.id))
        .acting_as(&colleague)
        .await
        .assert_forbidden();

    broadcasts.assert_nothing_broadcasted();

    Ok(())
}
