use laravel::console::{Console, command};
use laravel::db;
use laravel::model::create;
use laravel::prelude::*;

use crate::models::{Channel, ChannelMember, Invite, User, Workspace, WorkspaceMember};

/// Create the workspace, its first admin, and #general. Run once on a fresh database.
#[command("workspace:init")]
pub async fn init(
    /// The workspace name.
    name: String,
    /// The admin's display name.
    admin_name: String,
    /// The admin's email address.
    admin_email: String,
    console: &mut Console,
) -> laravel::Result<u8> {
    if Workspace::query().exists().await? {
        console.error("A workspace already exists; this instance holds one workspace.");
        return Ok(1);
    }

    // CLASK_ADMIN_PASSWORD lets automation skip the prompt; a CLI flag would leak into `ps`.
    let password = match std::env::var("CLASK_ADMIN_PASSWORD") {
        Ok(password) => password,
        Err(_) => {
            console
                .password("Admin password (min 8 characters)")
                .required(true)
                .await?
        }
    };
    if password.len() < 8 {
        console.error("Use at least eight characters.");
        return Ok(1);
    }

    db::transaction(async |_tx| {
        let admin = create!(User {
            name: &admin_name,
            email: admin_email.to_lowercase(),
            password: &password,
            email_verified_at: laravel::now(),
        })
        .await?;

        let workspace = create!(Workspace {
            name: &name,
            slug: name.slug(),
            created_by: admin.id,
        })
        .await?;

        create!(WorkspaceMember {
            workspace_id: workspace.id,
            user_id: admin.id,
            role: "admin",
        })
        .await?;

        let general = create!(Channel {
            workspace_id: workspace.id,
            name: "general",
            created_by: admin.id,
        })
        .await?;

        create!(ChannelMember {
            channel_id: general.id,
            user_id: admin.id,
        })
        .await?;

        Ok(())
    })
    .await?;

    console.success("Workspace created. Sign in with the admin email.");

    Ok(0)
}

/// Print a registration link for an email address, valid for 7 days.
#[command("invite:create")]
pub async fn invite(
    /// The invitee's email address.
    email: String,
    console: &mut Console,
) -> laravel::Result<u8> {
    let Some(workspace) = Workspace::query().order_by(Workspace::id).first().await? else {
        console.error("No workspace yet; run workspace:init first.");
        return Ok(1);
    };

    let invite = create!(Invite {
        workspace_id: workspace.id,
        token: laravel::str::random(40),
        email: email.to_lowercase(),
        expires_at: laravel::now().plus(7.days()),
        created_by: workspace.created_by,
    })
    .await?;

    console.line(laravel::url::to(&format!("/register?token={}", invite.token)));

    Ok(0)
}
