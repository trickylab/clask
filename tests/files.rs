mod support;

use laravel::http::client::Attachment as Fake;
use laravel::storage;
use laravel::testing::TestResponse;
use laravel::testing::prelude::*;

fn id(response: &TestResponse) -> u64 {
    response.json()["id"].as_u64().expect("id")
}

async fn upload(app: &Application, user: &app::models::User, channel: &str, file: Fake) -> TestResponse {
    app.post(format!("/channels/{channel}/files"))
        .acting_as(user)
        .attach("file", file)
        .await
}

#[laravel::test]
async fn members_upload_an_image_and_get_its_description(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("local")?;
    let room = support::room().await?;

    let response = upload(&app, &room.member, "general", Fake::fake_image("pic.png", 20, 10)).await;
    response
        .assert_created()
        .assert_json_path("name", "pic.png")
        .assert_json_path("contentType", "image/png")
        .assert_json_path("isImage", true);

    app.assert_database_count("attachments", 1).await;
    app.assert_database_has(
        "attachments",
        json!({ "user_id": room.member.id, "channel_id": room.channel.id }),
    )
    .await;
    let _ = disk;

    Ok(())
}

#[laravel::test]
async fn only_channel_members_can_upload_and_size_is_capped(app: Application) -> laravel::Result<()> {
    storage::fake("local")?;
    let room = support::room().await?;
    let lurker = support::member_of(&room.workspace).await?;
    let secret = support::channel(&room.workspace, "secret", true, &room.member).await?;
    support::join(&secret, &room.member).await?;

    upload(&app, &lurker, "general", Fake::fake_image("a.png", 2, 2))
        .await
        .assert_forbidden();
    upload(&app, &lurker, "secret", Fake::fake_image("a.png", 2, 2))
        .await
        .assert_forbidden();
    app.post("/channels/general/files")
        .attach("file", Fake::fake_image("a.png", 2, 2))
        .await
        .assert_redirect_to("/login");
    upload(&app, &room.member, "general", Fake::fake("big.bin", 11_000))
        .await
        .assert_invalid(&["file"]);
    app.post("/channels/general/files")
        .acting_as(&room.member)
        .await
        .assert_invalid(&["file"]);
    app.assert_database_count("attachments", 0).await;

    Ok(())
}

#[laravel::test]
async fn a_file_that_is_not_an_image_by_content_is_never_served_inline(app: Application) -> laravel::Result<()> {
    storage::fake("local")?;
    let room = support::room().await?;

    let disguised = upload(
        &app,
        &room.member,
        "general",
        Fake::from_data(b"<script>alert(1)</script>".to_vec(), "cat.png"),
    )
    .await;
    disguised.assert_created().assert_json_path("isImage", false);

    app.get(format!("/files/{}", id(&disguised)))
        .acting_as(&room.member)
        .await
        .assert_ok()
        .assert_header_contains("content-disposition", "attachment")
        .assert_header("content-type", "application/octet-stream")
        .assert_header("x-content-type-options", "nosniff");

    let real = upload(&app, &room.member, "general", Fake::fake_image("real.png", 4, 4)).await;
    app.get(format!("/files/{}", id(&real)))
        .acting_as(&room.member)
        .await
        .assert_ok()
        .assert_header_contains("content-disposition", "inline")
        .assert_header("content-type", "image/png");

    Ok(())
}

#[laravel::test]
async fn messages_carry_their_attachments_and_a_file_alone_is_enough(app: Application) -> laravel::Result<()> {
    storage::fake("local")?;
    let room = support::room().await?;
    let file = id(&upload(
        &app,
        &room.member,
        "general",
        Fake::from_data(b"notes".to_vec(), "notes.txt"),
    )
    .await);

    let sent = app
        .post("/channels/general/messages")
        .acting_as(&room.member)
        .json(json!({ "body": "", "attachment_ids": [file] }))
        .await;
    sent.assert_created()
        .assert_json_path("attachments.0.id", file)
        .assert_json_path("attachments.0.name", "notes.txt")
        .assert_json_path("attachments.0.size", 5)
        .assert_json_path("body", "");

    app.get("/channels/general/messages")
        .acting_as(&room.member)
        .await
        .assert_ok()
        .assert_json_path("0.attachments.0.id", file);

    app.post("/channels/general/messages")
        .acting_as(&room.member)
        .json(json!({ "body": "" }))
        .await
        .assert_unprocessable();
    app.post("/channels/general/messages")
        .acting_as(&room.member)
        .json(json!({ "body": "  ", "attachment_ids": [] }))
        .await
        .assert_unprocessable();

    Ok(())
}

#[laravel::test]
async fn attachment_ids_must_be_yours_unattached_and_for_this_channel(app: Application) -> laravel::Result<()> {
    storage::fake("local")?;
    let room = support::room().await?;
    let other = support::member_of(&room.workspace).await?;
    support::join(&room.channel, &other).await?;
    let random = support::channel(&room.workspace, "random", false, &room.member).await?;
    support::join(&random, &room.member).await?;

    let mine = id(&upload(&app, &room.member, "general", Fake::from_data(b"a".to_vec(), "a.txt")).await);
    let theirs = id(&upload(&app, &other, "general", Fake::from_data(b"b".to_vec(), "b.txt")).await);
    let elsewhere = id(&upload(&app, &room.member, "random", Fake::from_data(b"c".to_vec(), "c.txt")).await);
    let post = |ids: Vec<u64>| {
        app.post("/channels/general/messages")
            .acting_as(&room.member)
            .json(json!({ "body": "see", "attachment_ids": ids }))
    };

    post(vec![theirs]).await.assert_invalid(&["attachment_ids"]);
    post(vec![elsewhere]).await.assert_invalid(&["attachment_ids"]);
    post(vec![mine, 999_999]).await.assert_invalid(&["attachment_ids"]);
    app.assert_database_count("messages", 0).await;

    post(vec![mine, mine]).await.assert_created();
    post(vec![mine]).await.assert_invalid(&["attachment_ids"]);
    app.assert_database_count("messages", 1).await;

    let eleven: Vec<u64> = (0..11).collect();
    post(eleven).await.assert_invalid(&["attachment_ids"]);

    Ok(())
}

#[laravel::test]
async fn replies_can_carry_files_too(app: Application) -> laravel::Result<()> {
    storage::fake("local")?;
    let room = support::room().await?;
    let root = support::message(&room.channel, &room.member, "root").await?;
    let file = id(&upload(&app, &room.member, "general", Fake::from_data(b"a".to_vec(), "a.txt")).await);

    app.post(format!("/messages/{}/replies", root.id))
        .acting_as(&room.member)
        .json(json!({ "body": "", "attachment_ids": [file] }))
        .await
        .assert_created()
        .assert_json_path("attachments.0.id", file);

    app.get(format!("/messages/{}/replies", root.id))
        .acting_as(&room.member)
        .await
        .assert_ok()
        .assert_json_path("replies.0.attachments.0.name", "a.txt");

    Ok(())
}

#[laravel::test]
async fn files_are_served_only_to_people_who_can_read_the_message(app: Application) -> laravel::Result<()> {
    storage::fake("local")?;
    let room = support::room().await?;
    let teammate = support::member_of(&room.workspace).await?;
    let outsider = support::room().await?.member;
    let secret = support::channel(&room.workspace, "secret", true, &room.member).await?;
    support::join(&secret, &room.member).await?;

    let public = id(&upload(&app, &room.member, "general", Fake::from_data(b"p".to_vec(), "p.txt")).await);
    let hidden = id(&upload(&app, &room.member, "secret", Fake::from_data(b"s".to_vec(), "s.txt")).await);
    let waiting = id(&upload(&app, &room.member, "general", Fake::from_data(b"w".to_vec(), "w.txt")).await);
    for (file, channel) in [(public, "general"), (hidden, "secret")] {
        app.post(format!("/channels/{channel}/messages"))
            .acting_as(&room.member)
            .json(json!({ "body": "x", "attachment_ids": [file] }))
            .await
            .assert_created();
    }

    let get = |file: u64, user: &app::models::User| app.get(format!("/files/{file}")).acting_as(user);
    get(public, &room.member).await.assert_ok();
    get(public, &teammate).await.assert_ok();
    get(public, &outsider).await.assert_forbidden();
    get(hidden, &room.member).await.assert_ok();
    get(hidden, &teammate).await.assert_forbidden();
    get(waiting, &room.member).await.assert_ok();
    get(waiting, &teammate).await.assert_not_found();
    get(999_999, &room.member).await.assert_not_found();
    app.get(format!("/files/{public}")).await.assert_redirect_to("/login");

    Ok(())
}

#[laravel::test]
async fn a_deleted_message_takes_its_files_offline(app: Application) -> laravel::Result<()> {
    storage::fake("local")?;
    let room = support::room().await?;
    let file = id(&upload(&app, &room.member, "general", Fake::from_data(b"p".to_vec(), "p.txt")).await);
    let message = app
        .post("/channels/general/messages")
        .acting_as(&room.member)
        .json(json!({ "body": "x", "attachment_ids": [file] }))
        .await;
    let message_id = id(&message);

    app.delete(format!("/messages/{message_id}"))
        .acting_as(&room.member)
        .await
        .assert_no_content();
    app.get(format!("/files/{file}"))
        .acting_as(&room.member)
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn unsent_uploads_are_capped_and_stale_ones_are_purged(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("local")?;
    let room = support::room().await?;

    for n in 0..20 {
        upload(
            &app,
            &room.member,
            "general",
            Fake::from_data(vec![b'a'], format!("{n}.txt")),
        )
        .await
        .assert_created();
    }
    upload(&app, &room.member, "general", Fake::from_data(vec![b'a'], "21.txt"))
        .await
        .assert_invalid(&["file"]);
    app.assert_database_count("attachments", 20).await;

    let stale = app::models::Attachment::query().first().await?.expect("row");
    let stale_id = stale.id;
    laravel::db::query!("UPDATE attachments SET created_at = NOW() - INTERVAL '2 days' WHERE id = {stale_id}")
        .statement()
        .await?;
    upload(&app, &room.member, "general", Fake::from_data(vec![b'a'], "22.txt"))
        .await
        .assert_created();
    app.assert_database_count("attachments", 20).await;
    disk.assert_missing(&stale.path).await;

    Ok(())
}

#[laravel::test]
async fn a_file_name_cannot_disguise_its_extension(app: Application) -> laravel::Result<()> {
    storage::fake("local")?;
    let room = support::room().await?;

    upload(
        &app,
        &room.member,
        "general",
        Fake::from_data(b"x".to_vec(), "invoice\u{202E}fdp.exe"),
    )
    .await
    .assert_created()
    .assert_json_path("name", "invoicefdp.exe");

    Ok(())
}

#[laravel::test]
async fn a_lost_race_for_one_file_posts_nothing(app: Application) -> laravel::Result<()> {
    storage::fake("local")?;
    let room = support::room().await?;
    let file = id(&upload(&app, &room.member, "general", Fake::from_data(b"a".to_vec(), "a.txt")).await);
    laravel::db::query!("UPDATE attachments SET message_id = NULL WHERE id = {file}")
        .statement()
        .await?;

    // Another send takes the file between this request's check and its attach.
    let other = support::message(&room.channel, &room.member, "first").await?;
    let mid = other.id;
    laravel::db::query!("UPDATE attachments SET message_id = {mid} WHERE id = {file}")
        .statement()
        .await?;
    let before = app::models::Message::query().count().await?;
    app.post("/channels/general/messages")
        .acting_as(&room.member)
        .json(json!({ "body": "second", "attachment_ids": [file] }))
        .await
        .assert_invalid(&["attachment_ids"]);
    assert_eq!(app::models::Message::query().count().await?, before);

    Ok(())
}
