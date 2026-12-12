mod support;

use app::models::{ChannelMember, Invite, Message, User};
use laravel::testing::prelude::*;

#[laravel::test]
async fn every_page_shares_the_workspace_members(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let other = support::member_of(&room.workspace).await?;
    let admin = support::admin_of(&room.workspace).await?;
    User::factory().create().await?;

    app.get("/")
        .acting_as(&other)
        .await
        .assert_inertia()
        .has_count("members", 3)
        .equals("isAdmin", false);

    app.get("/")
        .acting_as(&admin)
        .await
        .assert_inertia()
        .equals("isAdmin", true);

    Ok(())
}

#[laravel::test]
async fn browse_lists_public_channels_with_member_counts(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let reader = support::member_of(&room.workspace).await?;
    let secret = support::channel(&room.workspace, "secret", true, &room.member).await?;
    support::join(&secret, &room.member).await?;

    app.get("/channels")
        .acting_as(&reader)
        .await
        .assert_ok()
        .assert_inertia()
        .component("channels/Index")
        .has_count("browse", 1)
        .first("browse", |channel| {
            channel
                .equals("name", "general")
                .equals("memberCount", 1)
                .equals("isMember", false)
                .etc()
        });

    Ok(())
}

#[laravel::test]
async fn a_member_edits_the_topic(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;

    app.patch("/channels/general")
        .acting_as(&room.member)
        .json(json!({ "topic": "Ship it" }))
        .await
        .assert_ok();

    app.assert_database_has("channels", json!({ "id": room.channel.id, "topic": "Ship it" }))
        .await;

    Ok(())
}

#[laravel::test]
async fn a_non_member_cannot_edit_the_topic_but_an_admin_can(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let lurker = support::member_of(&room.workspace).await?;
    let admin = support::admin_of(&room.workspace).await?;

    app.patch("/channels/general")
        .acting_as(&lurker)
        .json(json!({ "topic": "hijack" }))
        .await
        .assert_forbidden();
    app.patch("/channels/general")
        .acting_as(&admin)
        .json(json!({ "topic": "by admin" }))
        .await
        .assert_ok();
    app.patch("/channels/general")
        .acting_as(&admin)
        .json(json!({ "topic": "x".repeat(251) }))
        .await
        .assert_unprocessable();

    Ok(())
}

#[laravel::test]
async fn a_member_adds_a_workspace_member_to_a_private_channel(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let secret = support::channel(&room.workspace, "secret", true, &room.member).await?;
    support::join(&secret, &room.member).await?;
    let friend = support::member_of(&room.workspace).await?;

    app.post("/channels/secret/invitations")
        .acting_as(&room.member)
        .json(json!({ "user_id": friend.id }))
        .await
        .assert_no_content();

    assert!(secret.has_member(&friend).await?);

    Ok(())
}

#[laravel::test]
async fn adding_people_is_limited_to_members_and_the_workspace(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let secret = support::channel(&room.workspace, "secret", true, &room.member).await?;
    support::join(&secret, &room.member).await?;
    let lurker = support::member_of(&room.workspace).await?;
    let outsider = User::factory().create().await?;

    app.post("/channels/secret/invitations")
        .acting_as(&lurker)
        .json(json!({ "user_id": lurker.id }))
        .await
        .assert_forbidden();
    app.post("/channels/secret/invitations")
        .acting_as(&room.member)
        .json(json!({ "user_id": outsider.id }))
        .await
        .assert_unprocessable();

    assert!(!secret.has_member(&outsider).await?);
    assert!(!secret.has_member(&lurker).await?);

    Ok(())
}

#[laravel::test]
async fn leaving_removes_the_membership(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;

    app.delete("/channels/general/members")
        .acting_as(&room.member)
        .await
        .assert_no_content();

    assert!(!room.channel.has_member(&room.member).await?);
    let again = ChannelMember::query()
        .filter(ChannelMember::channel_id.eq(room.channel.id))
        .count()
        .await?;
    assert_eq!(again, 0);

    Ok(())
}

#[laravel::test]
async fn the_members_page_shows_the_invite_form_to_admins_only(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let admin = support::admin_of(&room.workspace).await?;

    app.get("/members")
        .acting_as(&room.member)
        .await
        .assert_ok()
        .assert_inertia()
        .component("members/Index")
        .equals("isAdmin", false);
    app.get("/members")
        .acting_as(&admin)
        .await
        .assert_inertia()
        .equals("isAdmin", true);

    Ok(())
}

#[laravel::test]
async fn an_admin_creates_an_invite_link(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let admin = support::admin_of(&room.workspace).await?;

    let response = app
        .post("/invites")
        .acting_as(&admin)
        .json(json!({ "email": "New.Person@Example.com" }))
        .await;
    response.assert_created();

    let body = response.json();
    let url = body["url"].as_str().expect("url");
    let invite = Invite::first_where(Invite::email.eq("new.person@example.com"))
        .await?
        .expect("invite stored");
    assert!(url.ends_with(&format!("/register?token={}", invite.token)));
    assert_eq!(invite.workspace_id, room.workspace.id);
    assert_eq!(invite.created_by, admin.id);

    Ok(())
}

#[laravel::test]
async fn only_admins_create_invites_and_the_email_is_checked(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let admin = support::admin_of(&room.workspace).await?;

    app.post("/invites")
        .acting_as(&room.member)
        .json(json!({ "email": "a@example.com" }))
        .await
        .assert_forbidden();
    app.post("/invites")
        .acting_as(&admin)
        .json(json!({ "email": "not-an-email" }))
        .await
        .assert_unprocessable();
    app.post("/invites")
        .json(json!({ "email": "a@example.com" }))
        .await
        .assert_unauthorized();

    app.assert_database_count("invites", 0).await;

    Ok(())
}

#[laravel::test]
async fn a_user_changes_their_name(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;

    app.patch("/settings/profile")
        .from("/settings")
        .acting_as(&room.member)
        .form([("name", "Grace Hopper")])
        .await
        .assert_redirect_back();
    app.patch("/settings/profile")
        .from("/settings")
        .acting_as(&room.member)
        .form([("name", "")])
        .await
        .assert_invalid(&["name"]);

    app.assert_database_has("users", json!({ "id": room.member.id, "name": "Grace Hopper" }))
        .await;

    Ok(())
}

#[laravel::test]
async fn changing_the_password_needs_the_current_one(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;

    app.put("/settings/password")
        .from("/settings")
        .acting_as(&room.member)
        .form([
            ("current_password", "wrong-one"),
            ("password", "a-better-password-1"),
            ("password_confirmation", "a-better-password-1"),
        ])
        .await
        .assert_invalid(&["current_password"]);

    app.put("/settings/password")
        .from("/settings")
        .acting_as(&room.member)
        .form([
            ("current_password", "password"),
            ("password", "a-better-password-1"),
            ("password_confirmation", "a-better-password-1"),
        ])
        .await
        .assert_redirect_back_without_errors();

    Ok(())
}

#[laravel::test]
async fn leaving_tells_the_leavers_other_tabs_and_blocks_later_edits(app: Application) -> laravel::Result<()> {
    let room = support::room().await?;
    let teammate = support::member_of(&room.workspace).await?;
    let secret = support::channel(&room.workspace, "secret", true, &room.member).await?;
    support::join(&secret, &room.member).await?;
    support::join(&secret, &teammate).await?;
    let mine = support::message(&secret, &room.member, "written before leaving").await?;
    let broadcasts = laravel::broadcast::fake();

    app.delete("/channels/secret/members")
        .acting_as(&room.member)
        .await
        .assert_no_content();

    broadcasts.assert_broadcasted_where::<app::events::ChannelsChanged>(|event| {
        event.channels == [format!("private-user.{}", room.member.id)]
    });
    app.patch(format!("/messages/{}", mine.id))
        .acting_as(&room.member)
        .json(json!({ "body": "rewritten" }))
        .await
        .assert_forbidden();
    app.delete(format!("/messages/{}", mine.id))
        .acting_as(&room.member)
        .await
        .assert_forbidden();
    assert!(Message::find_or_fail(mine.id).await?.deleted_at.is_none());

    Ok(())
}

#[laravel::test]
async fn the_last_person_cannot_leave_a_private_channel_but_can_leave_a_public_one(
    app: Application,
) -> laravel::Result<()> {
    let room = support::room().await?;
    let secret = support::channel(&room.workspace, "secret", true, &room.member).await?;
    support::join(&secret, &room.member).await?;

    app.delete("/channels/secret/members")
        .acting_as(&room.member)
        .await
        .assert_forbidden();
    assert!(secret.has_member(&room.member).await?);
    app.delete("/channels/general/members")
        .acting_as(&room.member)
        .await
        .assert_no_content();

    Ok(())
}
