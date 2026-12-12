use app::models::{Invite, User, Workspace, WorkspaceMember, validate_invite};
use laravel::model::create;
use laravel::testing::prelude::*;

async fn workspace_with_admin() -> laravel::Result<(Workspace, User)> {
    let admin = User::factory().create().await?;
    let workspace = create!(Workspace {
        name: "Acme",
        slug: format!("acme-{}", admin.id),
        created_by: admin.id,
    })
    .await?;

    Ok((workspace, admin))
}

async fn invite_for(
    workspace: &Workspace,
    admin: &User,
    email: &str,
    expires_in_hours: i64,
    used: bool,
) -> laravel::Result<Invite> {
    create!(Invite {
        workspace_id: workspace.id,
        token: laravel::str::random(40),
        email: email,
        expires_at: laravel::now().plus(expires_in_hours.hours()),
        used_at: used.then(laravel::now),
        created_by: admin.id,
    })
    .await
}

#[laravel::test]
async fn login_rejects_bad_password(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    app.post("/login")
        .form([("email", user.email.as_str()), ("password", "wrong-password")])
        .await
        .assert_invalid(&["email"])
        .assert_guest();

    Ok(())
}

#[laravel::test]
async fn login_signs_the_user_in(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    app.post("/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await
        .assert_redirect_to("/")
        .assert_authenticated_as(&user);

    Ok(())
}

#[laravel::test]
async fn guest_redirected_to_login(app: Application) {
    app.get("/").await.assert_redirect_to("/login");
}

#[laravel::test]
async fn signed_in_user_sees_home(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    app.get("/").acting_as(&user).await.assert_ok();

    Ok(())
}

#[laravel::test]
async fn logout_signs_the_user_out(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    app.post("/logout")
        .acting_as(&user)
        .await
        .assert_redirect_to("/login")
        .assert_guest();

    Ok(())
}

#[laravel::test]
async fn validate_invite_rejects_used_and_expired(_app: Application) -> laravel::Result<()> {
    let (workspace, admin) = workspace_with_admin().await?;
    let used = invite_for(&workspace, &admin, "a@example.com", 24, true).await?;
    let expired = invite_for(&workspace, &admin, "b@example.com", -1, false).await?;
    let fresh = invite_for(&workspace, &admin, "c@example.com", 24, false).await?;

    assert!(validate_invite(&used.token).await.is_err());
    assert!(validate_invite(&expired.token).await.is_err());
    assert!(validate_invite("no-such-token").await.is_err());
    assert_eq!(validate_invite(&fresh.token).await?.id, fresh.id);

    Ok(())
}

#[laravel::test]
async fn register_rejects_used_invite(app: Application) -> laravel::Result<()> {
    let (workspace, admin) = workspace_with_admin().await?;
    let invite = invite_for(&workspace, &admin, "new@example.com", 24, true).await?;

    app.post("/register")
        .form([
            ("token", invite.token.as_str()),
            ("name", "New Person"),
            ("email", "new@example.com"),
            ("password", "correct-horse-battery"),
        ])
        .await
        .assert_invalid(&["token"])
        .assert_guest();

    app.assert_database_missing("users", json!({ "email": "new@example.com" }))
        .await;

    Ok(())
}

#[laravel::test]
async fn register_rejects_email_that_does_not_match_invite(app: Application) -> laravel::Result<()> {
    let (workspace, admin) = workspace_with_admin().await?;
    let invite = invite_for(&workspace, &admin, "new@example.com", 24, false).await?;

    app.post("/register")
        .form([
            ("token", invite.token.as_str()),
            ("name", "Intruder"),
            ("email", "intruder@example.com"),
            ("password", "correct-horse-battery"),
        ])
        .await
        .assert_invalid(&["email"])
        .assert_guest();

    Ok(())
}

#[laravel::test]
async fn register_creates_user_and_membership(app: Application) -> laravel::Result<()> {
    let (workspace, admin) = workspace_with_admin().await?;
    let invite = invite_for(&workspace, &admin, "new@example.com", 24, false).await?;

    app.post("/register")
        .form([
            ("token", invite.token.as_str()),
            ("name", "New Person"),
            ("email", "New@Example.com"),
            ("password", "correct-horse-battery"),
        ])
        .await
        .assert_redirect_to("/")
        .assert_authenticated();

    let user = User::first_where(User::email.eq("new@example.com"))
        .await?
        .expect("user created");
    let membership = WorkspaceMember::first_where(WorkspaceMember::user_id.eq(user.id))
        .await?
        .expect("membership created");
    assert_eq!(membership.workspace_id, workspace.id);
    assert_eq!(membership.role, "member");
    assert!(Invite::find_or_fail(invite.id).await?.used_at.is_some());

    Ok(())
}

#[laravel::test]
async fn second_registration_with_same_invite_is_rejected(app: Application) -> laravel::Result<()> {
    let (workspace, admin) = workspace_with_admin().await?;
    let invite = invite_for(&workspace, &admin, "new@example.com", 24, false).await?;
    let register = |email: &'static str| {
        [
            ("token", invite.token.clone()),
            ("name", "New Person".to_owned()),
            ("email", email.to_owned()),
            ("password", "correct-horse-battery".to_owned()),
        ]
    };

    app.post("/register")
        .form(register("new@example.com"))
        .await
        .assert_redirect_to("/");
    // A different email isolates the token check from the unique-email rule.
    app.post("/register")
        .form(register("other@example.com"))
        .await
        .assert_invalid(&["token"]);

    app.assert_database_count("users", 2).await;

    Ok(())
}

#[laravel::test]
async fn registration_does_not_reveal_which_emails_have_accounts(app: Application) -> laravel::Result<()> {
    let (workspace, admin) = workspace_with_admin().await?;
    let invite = invite_for(&workspace, &admin, "new@example.com", 24, false).await?;
    let attempt = |token: String, email: &'static str| {
        app.post("/register").form([
            ("token", token),
            ("name", "Someone".to_owned()),
            ("email", email.to_owned()),
            ("password", "correct-horse-battery".to_owned()),
        ])
    };

    // A stranger with a bad token gets the same answer for a taken and a free email.
    let taken = attempt("wrong".into(), admin.email.clone().leak()).await;
    let free = attempt("wrong".into(), "nobody@example.com").await;
    taken.assert_invalid(&["token"]);
    free.assert_invalid(&["token"]);

    // With a real token, a taken address is still reported to its invitee.
    attempt(invite.token.clone(), admin.email.clone().leak())
        .await
        .assert_invalid(&["email"]);

    Ok(())
}
