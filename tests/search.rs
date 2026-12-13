mod support;

use laravel::testing::prelude::*;

#[laravel::test]
async fn search_finds_words_in_channels_the_user_can_see_newest_first(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let older = support::message(&room.channel, &room.member, "the Launch plan is ready").await?;
    support::message(&room.channel, &room.member, "lunch is at noon").await?;
    let newer = support::message(&room.channel, &room.member, "launch day tomorrow").await?;

    app.get("/search?q=launch")
        .acting_as(&room.member)
        .await
        .assert_inertia()
        .component("search/Index")
        .equals("query", "launch")
        .has_count("results", 2)
        .equals("results.0.id", newer.id)
        .equals("results.1.id", older.id)
        .equals("results.0.channelId", room.channel.id)
        .equals("hasMore", false);

    Ok(())
}

#[laravel::test]
async fn search_never_leaks_private_other_workspace_dm_or_deleted_messages(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let outsider_room = support::room().await?;
    let secret = support::channel(&room.workspace, "secret", true, &room.member).await?;
    let teammate = support::member_of(&room.workspace).await?;
    let hidden = support::message(&secret, &room.member, "secret budget").await?;
    support::join(&secret, &room.member).await?;
    support::message(&outsider_room.channel, &outsider_room.member, "budget elsewhere").await?;
    let mut gone = support::message(&room.channel, &room.member, "budget deleted").await?;
    laravel::model::update!(gone {
        deleted_at: laravel::now()
    })
    .await?;
    let visible = support::message(&room.channel, &room.member, "budget public").await?;

    app.get("/search?q=budget")
        .acting_as(&teammate)
        .await
        .assert_inertia()
        .has_count("results", 1)
        .equals("results.0.id", visible.id);

    app.get("/search?q=budget")
        .acting_as(&room.member)
        .await
        .assert_inertia()
        .has_count("results", 2)
        .equals("results.0.id", visible.id)
        .equals("results.1.id", hidden.id);

    Ok(())
}

#[laravel::test]
async fn search_covers_thread_replies_and_can_be_limited_to_one_channel(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let other = support::channel(&room.workspace, "random", false, &room.member).await?;
    let root = support::message(&room.channel, &room.member, "kickoff").await?;
    let reply = support::reply(&room.channel, &room.member, &root, "kickoff notes in thread").await?;
    support::message(&other, &room.member, "kickoff elsewhere").await?;

    app.get("/search?q=kickoff")
        .acting_as(&room.member)
        .await
        .assert_inertia()
        .has_count("results", 3);

    let scoped = app
        .get("/search?q=kickoff&channel=general")
        .acting_as(&room.member)
        .await;
    scoped
        .assert_inertia()
        .equals("channel", "general")
        .has_count("results", 2)
        .equals("results.0.id", reply.id)
        .equals("results.0.parentId", root.id);

    Ok(())
}

#[laravel::test]
async fn search_pages_twenty_at_a_time_with_before(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let mut ids = Vec::new();
    for n in 0..25 {
        ids.push(
            support::message(&room.channel, &room.member, &format!("status update {n}"))
                .await?
                .id,
        );
    }

    app.get("/search?q=status")
        .acting_as(&room.member)
        .await
        .assert_inertia()
        .has_count("results", 20)
        .equals("hasMore", true)
        .equals("results.0.id", ids[24]);

    app.get(format!("/search?q=status&before={}", ids[5]))
        .acting_as(&room.member)
        .await
        .assert_inertia()
        .has_count("results", 5)
        .equals("hasMore", false);

    Ok(())
}

#[laravel::test]
async fn blank_odd_or_huge_queries_are_harmless(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    support::message(&room.channel, &room.member, "plain words").await?;
    let long = "x".repeat(500);

    for q in [
        "",
        "   ",
        "\"",
        "-",
        "a & | ! (",
        "'; DROP TABLE messages; --",
        long.as_str(),
    ] {
        app.get(format!(
            "/search?q={}",
            q.replace(' ', "%20").replace('"', "%22").replace('&', "%26")
        ))
        .acting_as(&room.member)
        .await
        .assert_ok();
    }
    app.get("/search?q=")
        .acting_as(&room.member)
        .await
        .assert_inertia()
        .has_count("results", 0);
    app.get("/search").acting_as(&room.member).await.assert_ok();
    app.get("/search?q=plain").await.assert_redirect_to("/login");

    Ok(())
}

#[laravel::test]
async fn a_mention_token_is_not_searchable_text(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let other = support::member_of(&room.workspace).await?;
    support::message(&room.channel, &room.member, &format!("hey <@{}> look", other.id)).await?;

    app.get(format!("/search?q={}", other.id))
        .acting_as(&room.member)
        .await
        .assert_inertia()
        .has_count("results", 0);
    app.get("/search?q=look")
        .acting_as(&room.member)
        .await
        .assert_inertia()
        .has_count("results", 1);

    Ok(())
}

#[laravel::test]
async fn dm_messages_are_searchable_only_by_their_two_people(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let friend = support::member_of(&room.workspace).await?;
    let snoop = support::member_of(&room.workspace).await?;
    app.post("/dms")
        .acting_as(&room.member)
        .json(json!({ "user_id": friend.id }))
        .await
        .assert_redirect();
    let dm = app::models::Channel::query()
        .filter(app::models::Channel::is_dm.eq(true))
        .first()
        .await?
        .expect("dm");
    support::message(&dm, &room.member, "private gossip").await?;

    app.get("/search?q=gossip")
        .acting_as(&friend)
        .await
        .assert_inertia()
        .has_count("results", 1);
    app.get("/search?q=gossip")
        .acting_as(&snoop)
        .await
        .assert_inertia()
        .has_count("results", 0);

    Ok(())
}
