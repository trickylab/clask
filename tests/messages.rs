mod support;

use app::models::{Message, User};
use laravel::testing::prelude::*;

fn ids(response: &laravel::testing::TestResponse) -> Vec<u64> {
    response
        .json()
        .as_array()
        .expect("json array")
        .iter()
        .map(|message| message["id"].as_u64().expect("id"))
        .collect()
}

#[laravel::test]
async fn posting_requires_channel_membership(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let lurker = support::member_of(&room.workspace).await?;
    let stranger = User::factory().create().await?;
    let secret = support::channel(&room.workspace, "secret", true, &room.member).await?;
    support::join(&secret, &room.member).await?;

    for (user, channel) in [(&lurker, "general"), (&stranger, "general"), (&lurker, "secret")] {
        app.post(format!("/channels/{channel}/messages"))
            .acting_as(user)
            .json(json!({ "body": "hi" }))
            .await
            .assert_forbidden();
    }

    app.assert_database_count("messages", 0).await;

    Ok(())
}

#[laravel::test]
async fn guests_cannot_post(app: Application) -> laravel::Result<()> {
    support::room().await?;

    app.post("/channels/general/messages")
        .json(json!({ "body": "hi" }))
        .await
        .assert_unauthorized();

    Ok(())
}

#[laravel::test]
async fn member_posts_a_message(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;

    app.post("/channels/general/messages")
        .acting_as(&room.member)
        .json(json!({ "body": "hello team" }))
        .await
        .assert_created()
        .assert_json_path("body", "hello team")
        .assert_json_path("userName", room.member.name.as_str())
        .assert_json_path("channelId", room.channel.id);

    app.assert_database_has(
        "messages",
        json!({ "channel_id": room.channel.id, "user_id": room.member.id, "body": "hello team" }),
    )
    .await;

    Ok(())
}

#[laravel::test]
async fn body_length_is_validated(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let post = |body: String| {
        app.post("/channels/general/messages")
            .acting_as(&room.member)
            .json(json!({ "body": body }))
    };

    post(String::new()).await.assert_unprocessable();
    post("   \n  ".into()).await.assert_unprocessable();
    post("a".repeat(10_001)).await.assert_unprocessable();
    post("a".repeat(10_000)).await.assert_created();
    app.assert_database_count("messages", 1).await;

    Ok(())
}

#[laravel::test]
async fn html_in_a_body_is_stored_verbatim_and_never_emitted_raw(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let xss = "<script>alert(1)</script>";
    support::message(&room.channel, &room.member, xss).await?;

    let listed = app
        .get("/channels/general/messages")
        .acting_as(&room.member)
        .json(json!({}))
        .await;
    listed.assert_ok().assert_json_path("0.body", xss);

    app.get("/channels/general")
        .acting_as(&room.member)
        .await
        .assert_ok()
        .assert_dont_see(xss)
        .assert_see(r"\u003cscript\u003ealert(1)\u003c\/script\u003e");

    Ok(())
}

#[laravel::test]
async fn history_pages_50_newest_first_before_a_cursor(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    for n in 0..120 {
        support::message(&room.channel, &room.member, &format!("m{n}")).await?;
    }
    let get = |query: &str| {
        app.get(format!("/channels/general/messages{query}"))
            .acting_as(&room.member)
            .json(json!({}))
    };

    let first = get("").await;
    first.assert_ok();
    let first_ids = ids(&first);
    assert_eq!(first_ids.len(), 50);
    assert!(first_ids.windows(2).all(|pair| pair[0] > pair[1]), "newest first");
    first.assert_json_path("0.body", "m119");

    let cursor = first_ids[49];
    let second = get(&format!("?before={cursor}")).await;
    second.assert_ok();
    let second_ids = ids(&second);
    assert_eq!(second_ids.len(), 50);
    assert!(second_ids.iter().all(|id| *id < cursor));

    let rest = get(&format!("?before={}", second_ids[49])).await;
    rest.assert_ok();
    assert_eq!(ids(&rest).len(), 20);

    assert_eq!(ids(&get("?limit=500").await).len(), 100);
    assert_eq!(ids(&get("?limit=7").await).len(), 7);
    assert_eq!(ids(&get("?limit=abc").await).len(), 50);

    Ok(())
}

#[laravel::test]
async fn history_requires_channel_access(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let secret = support::channel(&room.workspace, "secret", true, &room.member).await?;
    support::message(&secret, &room.member, "classified").await?;
    let lurker = support::member_of(&room.workspace).await?;

    app.get("/channels/secret/messages")
        .acting_as(&lurker)
        .json(json!({}))
        .await
        .assert_forbidden()
        .assert_dont_see("classified");

    app.get("/channels/general/messages")
        .acting_as(&lurker)
        .json(json!({}))
        .await
        .assert_ok();

    Ok(())
}

#[laravel::test]
async fn author_edits_a_message(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let message = support::message(&room.channel, &room.member, "before").await?;

    app.patch(format!("/messages/{}", message.id))
        .acting_as(&room.member)
        .json(json!({ "body": "after" }))
        .await
        .assert_ok()
        .assert_json_path("body", "after");

    let message = Message::find_or_fail(message.id).await?;
    assert_eq!(message.body, "after");
    assert!(message.edited_at.is_some());

    Ok(())
}

#[laravel::test]
async fn edit_forbidden_for_non_author(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let admin = support::admin_of(&room.workspace).await?;
    let message = support::message(&room.channel, &room.member, "mine").await?;

    app.patch(format!("/messages/{}", message.id))
        .acting_as(&admin)
        .json(json!({ "body": "hijack" }))
        .await
        .assert_forbidden();

    assert_eq!(Message::find_or_fail(message.id).await?.body, "mine");

    Ok(())
}

#[laravel::test]
async fn edit_rejects_an_invalid_body(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let message = support::message(&room.channel, &room.member, "mine").await?;

    app.patch(format!("/messages/{}", message.id))
        .acting_as(&room.member)
        .json(json!({ "body": "" }))
        .await
        .assert_unprocessable();

    Ok(())
}

#[laravel::test]
async fn delete_soft_deletes(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let message = support::message(&room.channel, &room.member, "oops").await?;

    app.delete(format!("/messages/{}", message.id))
        .acting_as(&room.member)
        .await
        .assert_no_content();

    let row = Message::find_or_fail(message.id).await?;
    assert!(row.deleted_at.is_some());

    let listed = app
        .get("/channels/general/messages")
        .acting_as(&room.member)
        .json(json!({}))
        .await;
    listed.assert_ok();
    assert!(ids(&listed).is_empty());

    app.patch(format!("/messages/{}", message.id))
        .acting_as(&room.member)
        .json(json!({ "body": "zombie" }))
        .await
        .assert_not_found();

    app.delete(format!("/messages/{}", message.id))
        .acting_as(&room.member)
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn only_author_or_workspace_admin_may_delete(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let colleague = support::member_of(&room.workspace).await?;
    let admin = support::admin_of(&room.workspace).await?;
    let message = support::message(&room.channel, &room.member, "keep me").await?;
    let url = format!("/messages/{}", message.id);

    app.delete(&url).acting_as(&colleague).await.assert_forbidden();
    assert!(Message::find_or_fail(message.id).await?.deleted_at.is_none());

    app.delete(&url).acting_as(&admin).await.assert_no_content();
    assert!(Message::find_or_fail(message.id).await?.deleted_at.is_some());

    Ok(())
}

#[laravel::test]
async fn leading_whitespace_in_a_body_survives(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let body = "    indented()\n  code";

    let response = app
        .post("/channels/general/messages")
        .acting_as(&room.member)
        .json(json!({ "body": body }))
        .await;

    response.assert_created();
    let json = response.json();
    assert_eq!(json["body"], body);

    Ok(())
}

#[laravel::test]
async fn an_admin_cannot_moderate_what_they_cannot_see(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let admin = support::admin_of(&room.workspace).await?;
    let secret = support::channel(&room.workspace, "secret", true, &room.member).await?;
    support::join(&secret, &room.member).await?;
    let hidden = support::message(&secret, &room.member, "private words").await?;

    app.delete(format!("/messages/{}", hidden.id))
        .acting_as(&admin)
        .await
        .assert_forbidden();
    app.patch("/channels/secret")
        .from("/channels/secret")
        .acting_as(&admin)
        .json(json!({ "topic": "hijack" }))
        .await
        .assert_forbidden();
    assert!(Message::find_or_fail(hidden.id).await?.deleted_at.is_none());

    Ok(())
}
