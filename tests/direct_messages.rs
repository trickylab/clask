mod support;

use app::events::ChannelsChanged;
use app::models::{Channel, ChannelMember};
use laravel::broadcast;
use laravel::testing::prelude::*;

async fn dm_between(a: u64, b: u64) -> laravel::Result<Option<Channel>> {
    let (low, high) = (a.min(b), a.max(b));

    Channel::query()
        .filter(Channel::name.eq(format!("dm_{low}_{high}")))
        .first()
        .await
}

#[laravel::test]
async fn starting_a_dm_creates_a_private_two_person_channel_and_opens_it(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let friend = support::member_of(&room.workspace).await?;
    let broadcasts = broadcast::fake();

    app.post("/dms")
        .acting_as(&room.member)
        .json(json!({ "user_id": friend.id }))
        .await
        .assert_redirect();

    let dm = dm_between(room.member.id, friend.id).await?.expect("dm exists");
    assert!(dm.is_private && dm.is_dm);
    assert_eq!(dm.workspace_id, room.workspace.id);
    assert_eq!(
        ChannelMember::query()
            .filter(ChannelMember::channel_id.eq(dm.id))
            .count()
            .await?,
        2
    );
    broadcasts.assert_broadcasted_times::<ChannelsChanged>(1);
    broadcasts
        .assert_broadcasted_where::<ChannelsChanged>(|event| event.channels == [format!("private-user.{}", friend.id)]);

    Ok(())
}

#[laravel::test]
async fn starting_it_again_finds_the_same_channel(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let friend = support::member_of(&room.workspace).await?;

    for starter in [&room.member, &friend, &room.member] {
        let other = if starter.id == room.member.id {
            friend.id
        } else {
            room.member.id
        };
        app.post("/dms")
            .acting_as(starter)
            .json(json!({ "user_id": other }))
            .await
            .assert_redirect();
    }

    app.assert_database_count("channels", 2).await;

    Ok(())
}

#[laravel::test]
async fn a_dm_with_yourself_or_a_stranger_is_refused(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let outsider = app::models::User::factory().create().await?;

    for target in [room.member.id, outsider.id, 999_999] {
        app.post("/dms")
            .acting_as(&room.member)
            .json(json!({ "user_id": target }))
            .await
            .assert_unprocessable();
    }
    app.post("/dms")
        .json(json!({ "user_id": 1 }))
        .await
        .assert_unauthorized();

    app.assert_database_count("channels", 1).await;

    Ok(())
}

#[laravel::test]
async fn dms_are_only_visible_to_their_two_people(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let friend = support::member_of(&room.workspace).await?;
    let snoop = support::member_of(&room.workspace).await?;
    app.post("/dms")
        .acting_as(&room.member)
        .json(json!({ "user_id": friend.id }))
        .await
        .assert_redirect();
    let dm = dm_between(room.member.id, friend.id).await?.expect("dm");
    support::message(&dm, &room.member, "psst").await?;

    app.get(format!("/channels/{}", dm.name))
        .acting_as(&friend)
        .await
        .assert_ok();
    app.get(format!("/channels/{}", dm.name))
        .acting_as(&snoop)
        .await
        .assert_forbidden();
    app.get(format!("/channels/{}/messages", dm.name))
        .acting_as(&snoop)
        .json(json!({}))
        .await
        .assert_forbidden();
    app.post(format!("/channels/{}/members", dm.name))
        .acting_as(&snoop)
        .await
        .assert_forbidden();
    app.post(format!("/channels/{}/invitations", dm.name))
        .acting_as(&room.member)
        .json(json!({ "user_id": snoop.id }))
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn dms_are_listed_separately_from_channels_and_never_browsable(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let friend = support::member_of(&room.workspace).await?;
    app.post("/dms")
        .acting_as(&room.member)
        .json(json!({ "user_id": friend.id }))
        .await
        .assert_redirect();
    let dm = dm_between(room.member.id, friend.id).await?.expect("dm");

    app.get("/")
        .acting_as(&room.member)
        .await
        .assert_inertia()
        .has_count("channels", 1)
        .has_count("dms", 1)
        .equals("dms.0.id", dm.id)
        .equals("dms.0.userId", friend.id)
        .equals("dms.0.userName", friend.name.as_str());
    app.get("/")
        .acting_as(&friend)
        .await
        .assert_inertia()
        .equals("dms.0.userId", room.member.id);

    app.get("/channels")
        .acting_as(&friend)
        .await
        .assert_inertia()
        .has_count("browse", 1);

    Ok(())
}

#[laravel::test]
async fn a_dm_counts_as_unread_for_the_other_person(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let friend = support::member_of(&room.workspace).await?;
    app.post("/dms")
        .acting_as(&room.member)
        .json(json!({ "user_id": friend.id }))
        .await
        .assert_redirect();
    let dm = dm_between(room.member.id, friend.id).await?.expect("dm");
    support::message(&dm, &room.member, "hello").await?;

    app.get("/")
        .acting_as(&friend)
        .await
        .assert_inertia()
        .equals(&format!("unread.{}.count", dm.id), 1);

    Ok(())
}

#[laravel::test]
async fn the_dm_channel_authorizes_only_its_members_for_realtime(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let friend = support::member_of(&room.workspace).await?;
    let snoop = support::member_of(&room.workspace).await?;
    app.post("/dms")
        .acting_as(&room.member)
        .json(json!({ "user_id": friend.id }))
        .await
        .assert_redirect();
    let dm = dm_between(room.member.id, friend.id).await?.expect("dm");
    let auth = |user: &app::models::User| {
        app.post("/broadcasting/auth")
            .acting_as(user)
            .json(json!({ "socket_id": "123.456", "channel_name": format!("private-channel.{}", dm.id) }))
    };

    auth(&friend).await.assert_ok();
    auth(&snoop).await.assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn a_dm_has_no_topic_no_extra_people_and_cannot_be_left(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let friend = support::member_of(&room.workspace).await?;
    let third = support::member_of(&room.workspace).await?;
    app.post("/dms")
        .acting_as(&room.member)
        .json(json!({ "user_id": friend.id }))
        .await
        .assert_redirect();
    let dm = dm_between(room.member.id, friend.id).await?.expect("dm");

    app.post(format!("/channels/{}/invitations", dm.name))
        .acting_as(&room.member)
        .json(json!({ "user_id": third.id }))
        .await
        .assert_forbidden();
    app.patch(format!("/channels/{}", dm.name))
        .acting_as(&room.member)
        .json(json!({ "topic": "x" }))
        .await
        .assert_forbidden();
    app.delete(format!("/channels/{}/members", dm.name))
        .acting_as(&room.member)
        .await
        .assert_forbidden();

    assert_eq!(
        ChannelMember::query()
            .filter(ChannelMember::channel_id.eq(dm.id))
            .count()
            .await?,
        2
    );

    Ok(())
}

#[laravel::test]
async fn nobody_can_create_a_channel_named_like_a_dm(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;

    // Underscores are not allowed in channel names, which is what keeps `dm_{a}_{b}` unclaimable.
    for name in ["dm_1_2", "DM_1_2"] {
        app.post("/channels")
            .acting_as(&room.member)
            .json(json!({ "name": name }))
            .await
            .assert_unprocessable();
    }

    Ok(())
}

#[laravel::test]
async fn two_people_starting_the_same_dm_at_once_both_land_in_it(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let friend = support::member_of(&room.workspace).await?;

    let (a, b) = tokio::join!(
        app.post("/dms")
            .acting_as(&room.member)
            .json(json!({ "user_id": friend.id })),
        app.post("/dms")
            .acting_as(&friend)
            .json(json!({ "user_id": room.member.id })),
    );
    a.assert_redirect();
    b.assert_redirect();

    app.assert_database_count("channels", 2).await;
    let dm = dm_between(room.member.id, friend.id).await?.expect("dm");
    let members = ChannelMember::query()
        .filter(ChannelMember::channel_id.eq(dm.id))
        .count()
        .await?;
    assert_eq!(members, 2);

    Ok(())
}
