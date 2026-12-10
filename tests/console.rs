use app::models::{Channel, Invite, User, Workspace, WorkspaceMember};
use laravel::testing::prelude::*;

#[laravel::test]
async fn workspace_init_creates_admin_workspace_and_general(app: Application) -> laravel::Result<()> {
    app.command("workspace:init Acme Ada Ada@Example.com")
        .expects_password("Admin password (min 8 characters)", "correct-horse-battery")
        .await
        .assert_successful();

    let admin = User::first_where(User::email.eq("ada@example.com"))
        .await?
        .expect("admin");
    let workspace = Workspace::query().first().await?.expect("workspace");
    assert_eq!(workspace.slug, "acme");
    assert!(WorkspaceMember::is_admin(workspace.id, admin.id).await?);
    let general = Channel::query().first().await?.expect("general");
    assert_eq!(general.name, "general");
    assert!(general.has_member(&admin).await?);

    Ok(())
}

#[laravel::test]
async fn workspace_init_refuses_a_second_workspace(app: Application) -> laravel::Result<()> {
    app.command("workspace:init Acme Ada ada@example.com")
        .expects_password("Admin password (min 8 characters)", "correct-horse-battery")
        .await
        .assert_successful();

    app.command("workspace:init Other Bob bob@example.com")
        .await
        .assert_exit_code(1)
        .assert_error_output_contains("already exists");

    assert_eq!(Workspace::query().count().await?, 1);

    Ok(())
}

#[laravel::test]
async fn invite_create_prints_a_usable_link(app: Application) -> laravel::Result<()> {
    app.command("workspace:init Acme Ada ada@example.com")
        .expects_password("Admin password (min 8 characters)", "correct-horse-battery")
        .await
        .assert_successful();

    app.command("invite:create New@Example.com")
        .await
        .assert_successful()
        .assert_output_contains("/register?token=");

    let invite = Invite::first_where(Invite::email.eq("new@example.com"))
        .await?
        .expect("invite");
    app.get(format!("/register?token={}", invite.token)).await.assert_ok();

    Ok(())
}

#[laravel::test]
async fn invite_create_needs_a_workspace(app: Application) {
    app.command("invite:create a@example.com")
        .await
        .assert_exit_code(1)
        .assert_error_output_contains("workspace:init");
}

#[laravel::test]
async fn workspace_init_rejects_a_short_password(app: Application) -> laravel::Result<()> {
    app.command("workspace:init Acme Ada ada@example.com")
        .expects_password("Admin password (min 8 characters)", "short")
        .await
        .assert_exit_code(1)
        .assert_error_output_contains("eight characters");

    assert_eq!(User::query().count().await?, 0);

    Ok(())
}
