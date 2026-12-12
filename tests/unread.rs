mod support;

use app::models::ChannelMember;
use laravel::testing::prelude::*;

async fn last_read(channel_id: u64, user_id: u64) -> laravel::Result<Option<u64>> {
    Ok(ChannelMember::query()
        .filter(ChannelMember::channel_id.eq(channel_id) & ChannelMember::user_id.eq(user_id))
        .first()
        .await?
        .and_then(|member| member.last_read_message_id))
}

#[laravel::test]
async fn unread_counts_other_peoples_messages_after_last_read(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let reader = support::member_of(&room.workspace).await?;
    support::join(&room.channel, &reader).await?;
    let first = support::message(&room.channel, &room.member, "old").await?;
    app.post("/channels/general/read")
        .acting_as(&reader)
        .json(json!({ "message_id": first.id }))
        .await
        .assert_no_content();
    support::message(&room.channel, &room.member, "new one").await?;
    support::message(&room.channel, &room.member, "new two").await?;
    support::message(&room.channel, &reader, "my own").await?;

    app.get("/")
        .acting_as(&reader)
        .await
        .assert_inertia()
        .equals(&format!("unread.{}.count", room.channel.id), 2)
        .equals(&format!("unread.{}.mentions", room.channel.id), 0);

    Ok(())
}

#[laravel::test]
async fn deleted_messages_are_not_unread(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let reader = support::member_of(&room.workspace).await?;
    support::join(&room.channel, &reader).await?;
    let gone = support::message(&room.channel, &room.member, "oops").await?;
    app.delete(format!("/messages/{}", gone.id))
        .acting_as(&room.member)
        .await
        .assert_no_content();

    app.get("/")
        .acting_as(&reader)
        .await
        .assert_inertia()
        .missing(&format!("unread.{}", room.channel.id));

    Ok(())
}

#[laravel::test]
async fn a_mention_of_me_counts_as_a_mention(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let reader = support::member_of(&room.workspace).await?;
    support::join(&room.channel, &reader).await?;
    support::message(&room.channel, &room.member, &format!("hey <@{}> look", reader.id)).await?;
    support::message(&room.channel, &room.member, &format!("not <@{}0> you", reader.id)).await?;
    support::message(&room.channel, &room.member, "plain").await?;

    app.get("/")
        .acting_as(&reader)
        .await
        .assert_inertia()
        .equals(&format!("unread.{}.count", room.channel.id), 3)
        .equals(&format!("unread.{}.mentions", room.channel.id), 1);

    Ok(())
}

#[laravel::test]
async fn opening_a_channel_marks_it_read(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let reader = support::member_of(&room.workspace).await?;
    support::join(&room.channel, &reader).await?;
    let newest = support::message(&room.channel, &room.member, "hello").await?;

    app.get("/channels/general")
        .acting_as(&reader)
        .await
        .assert_inertia()
        .missing(&format!("unread.{}", room.channel.id));

    assert_eq!(last_read(room.channel.id, reader.id).await?, Some(newest.id));

    Ok(())
}

#[laravel::test]
async fn viewing_a_channel_you_have_not_joined_marks_nothing(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let visitor = support::member_of(&room.workspace).await?;
    support::message(&room.channel, &room.member, "hello").await?;

    app.get("/channels/general").acting_as(&visitor).await.assert_ok();

    assert_eq!(last_read(room.channel.id, visitor.id).await?, None);

    Ok(())
}

#[laravel::test]
async fn joining_starts_at_the_newest_message_so_history_is_not_unread(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let joiner = support::member_of(&room.workspace).await?;
    let newest = support::message(&room.channel, &room.member, "history").await?;

    app.post("/channels/general/members")
        .acting_as(&joiner)
        .await
        .assert_redirect();

    assert_eq!(last_read(room.channel.id, joiner.id).await?, Some(newest.id));

    Ok(())
}

#[laravel::test]
async fn read_only_moves_forward_and_only_for_members(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let lurker = support::member_of(&room.workspace).await?;
    let older = support::message(&room.channel, &room.member, "a").await?;
    let newer = support::message(&room.channel, &room.member, "b").await?;

    app.post("/channels/general/read")
        .acting_as(&room.member)
        .json(json!({ "message_id": newer.id }))
        .await
        .assert_no_content();
    app.post("/channels/general/read")
        .acting_as(&room.member)
        .json(json!({ "message_id": older.id }))
        .await
        .assert_no_content();
    app.post("/channels/general/read")
        .acting_as(&lurker)
        .json(json!({ "message_id": newer.id }))
        .await
        .assert_forbidden();
    app.post("/channels/general/read")
        .json(json!({ "message_id": newer.id }))
        .await
        .assert_unauthorized();

    assert_eq!(last_read(room.channel.id, room.member.id).await?, Some(newer.id));

    Ok(())
}

#[laravel::test]
async fn unread_ignores_channels_you_have_not_joined(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let visitor = support::member_of(&room.workspace).await?;
    support::message(&room.channel, &room.member, "hello").await?;

    app.get("/")
        .acting_as(&visitor)
        .await
        .assert_inertia()
        .missing(&format!("unread.{}", room.channel.id));

    Ok(())
}

#[laravel::test]
async fn a_made_up_message_id_cannot_hide_later_messages(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let seen = support::message(&room.channel, &room.member, "a").await?;

    app.post("/channels/general/read")
        .acting_as(&room.member)
        .json(json!({ "message_id": 9_000_000_000_000_000_i64 }))
        .await
        .assert_no_content();
    assert_eq!(last_read(room.channel.id, room.member.id).await?, Some(seen.id));

    let later = support::message(&room.channel, &room.member, "b").await?;
    app.post("/channels/general/read")
        .acting_as(&room.member)
        .json(json!({ "message_id": later.id }))
        .await
        .assert_no_content();
    assert_eq!(last_read(room.channel.id, room.member.id).await?, Some(later.id));

    Ok(())
}
