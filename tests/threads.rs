mod support;

use app::events::{MessageCreated, MessageDeleted, RepliesChanged};
use laravel::broadcast;
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_member_replies_in_a_thread(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let root = support::message(&room.channel, &room.member, "question?").await?;
    let broadcasts = broadcast::fake();

    app.post(format!("/messages/{}/replies", root.id))
        .acting_as(&room.member)
        .json(json!({ "body": "answer" }))
        .await
        .assert_created()
        .assert_json_path("parentId", root.id)
        .assert_json_path("channelId", room.channel.id);

    app.assert_database_has("messages", json!({ "parent_id": root.id, "body": "answer" }))
        .await;
    broadcasts.assert_broadcasted_where::<MessageCreated>(|event| event.payload["parentId"] == root.id);
    broadcasts.assert_broadcasted_where::<RepliesChanged>(|event| {
        event.channels == [format!("private-channel.{}", room.channel.id)]
            && event.payload["messageId"] == root.id
            && event.payload["replyCount"] == 1
            && event.payload["lastReplyAt"].is_string()
    });

    Ok(())
}

#[laravel::test]
async fn replying_needs_membership_a_root_and_a_live_message(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let lurker = support::member_of(&room.workspace).await?;
    let root = support::message(&room.channel, &room.member, "q").await?;
    let reply = support::reply(&room.channel, &room.member, &root, "a").await?;
    let gone = support::message(&room.channel, &room.member, "oops").await?;
    app.delete(format!("/messages/{}", gone.id))
        .acting_as(&room.member)
        .await
        .assert_no_content();

    let post = |id: u64, user: &app::models::User| {
        app.post(format!("/messages/{id}/replies"))
            .acting_as(user)
            .json(json!({ "body": "x" }))
    };
    post(root.id, &lurker).await.assert_forbidden();
    post(reply.id, &room.member).await.assert_unprocessable();
    post(gone.id, &room.member).await.assert_not_found();
    app.post(format!("/messages/{}/replies", root.id))
        .acting_as(&room.member)
        .json(json!({ "body": "  " }))
        .await
        .assert_unprocessable();
    app.post(format!("/messages/{}/replies", root.id))
        .json(json!({ "body": "x" }))
        .await
        .assert_unauthorized();

    app.assert_database_count("messages", 3).await;

    Ok(())
}

#[laravel::test]
async fn the_timeline_lists_roots_only_with_reply_counts(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let root = support::message(&room.channel, &room.member, "q").await?;
    support::reply(&room.channel, &room.member, &root, "a1").await?;
    let last = support::reply(&room.channel, &room.member, &root, "a2").await?;
    let deleted = support::reply(&room.channel, &room.member, &root, "a3").await?;
    app.delete(format!("/messages/{}", deleted.id))
        .acting_as(&room.member)
        .await
        .assert_no_content();
    support::message(&room.channel, &room.member, "later").await?;

    let listed = app
        .get("/channels/general/messages")
        .acting_as(&room.member)
        .json(json!({}))
        .await;
    listed
        .assert_ok()
        .assert_json_path("0.body", "later")
        .assert_json_path("0.replyCount", 0)
        .assert_json_path("1.id", root.id)
        .assert_json_path("1.replyCount", 2)
        .assert_json_path("1.parentId", serde_json::Value::Null);
    assert_eq!(
        listed.json().as_array().map(Vec::len),
        Some(2),
        "replies stay out of the timeline"
    );
    assert!(listed.json()[1]["lastReplyAt"].is_string());
    let _ = last;

    app.get("/channels/general")
        .acting_as(&room.member)
        .await
        .assert_inertia()
        .equals("messages.1.replyCount", 2);

    Ok(())
}

#[laravel::test]
async fn the_thread_lists_the_root_and_replies_oldest_first(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let root = support::message(&room.channel, &room.member, "q").await?;
    support::reply(&room.channel, &room.member, &root, "a1").await?;
    support::reply(&room.channel, &room.member, &root, "a2").await?;

    app.get(format!("/messages/{}/replies", root.id))
        .acting_as(&room.member)
        .json(json!({}))
        .await
        .assert_ok()
        .assert_json_path("root.body", "q")
        .assert_json_path("root.replyCount", 2)
        .assert_json_path("replies.0.body", "a1")
        .assert_json_path("replies.1.body", "a2")
        .assert_json_path("replies.0.parentId", root.id);

    Ok(())
}

#[laravel::test]
async fn threads_of_private_channels_stay_private(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let outsider = support::member_of(&room.workspace).await?;
    let secret = support::channel(&room.workspace, "secret", true, &room.member).await?;
    support::join(&secret, &room.member).await?;
    let root = support::message(&secret, &room.member, "hush").await?;

    app.get(format!("/messages/{}/replies", root.id))
        .acting_as(&outsider)
        .json(json!({}))
        .await
        .assert_forbidden();
    app.post(format!("/messages/{}/replies", root.id))
        .acting_as(&outsider)
        .json(json!({ "body": "x" }))
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn deleting_a_reply_updates_the_count_and_names_the_parent(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let root = support::message(&room.channel, &room.member, "q").await?;
    let reply = support::reply(&room.channel, &room.member, &root, "a").await?;
    let broadcasts = broadcast::fake();

    app.delete(format!("/messages/{}", reply.id))
        .acting_as(&room.member)
        .await
        .assert_no_content();

    broadcasts.assert_broadcasted_where::<MessageDeleted>(|event| {
        event.payload["id"] == reply.id && event.payload["parentId"] == root.id
    });
    broadcasts.assert_broadcasted_where::<RepliesChanged>(|event| {
        event.payload["messageId"] == root.id
            && event.payload["replyCount"] == 0
            && event.payload["lastReplyAt"].is_null()
    });

    Ok(())
}

#[laravel::test]
async fn replies_do_not_count_as_channel_unread_but_mentions_in_them_do(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let reader = support::member_of(&room.workspace).await?;
    support::join(&room.channel, &reader).await?;
    let root = support::message(&room.channel, &room.member, "q").await?;
    app.post("/channels/general/read")
        .acting_as(&reader)
        .json(json!({ "message_id": root.id }))
        .await
        .assert_no_content();
    support::reply(&room.channel, &room.member, &root, "plain reply").await?;

    app.get("/")
        .acting_as(&reader)
        .await
        .assert_inertia()
        .missing(&format!("unread.{}", room.channel.id));

    support::reply(&room.channel, &room.member, &root, &format!("cc <@{}>", reader.id)).await?;

    app.get("/")
        .acting_as(&reader)
        .await
        .assert_inertia()
        .equals(&format!("unread.{}.count", room.channel.id), 0)
        .equals(&format!("unread.{}.mentions", room.channel.id), 1);

    Ok(())
}
