use laravel::db::seeder;
use laravel::model::create;
use laravel::prelude::*;

use crate::models::{Channel, Invite, User, Workspace, WorkspaceMember};

#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
    // Known demo credentials; production onboarding is `workspace:init`.
    laravel::abort_if(laravel::config().app.env.is_production(), 403)?;

    let admin = create!(User {
        name: "Admin",
        email: "admin@clask.test",
        password: "password",
        email_verified_at: laravel::now(),
    })
    .await?;

    let workspace = create!(Workspace {
        name: "Clask",
        slug: "clask",
        created_by: admin.id,
    })
    .await?;

    create!(WorkspaceMember {
        workspace_id: workspace.id,
        user_id: admin.id,
        role: "admin",
    })
    .await?;

    create!(Channel {
        workspace_id: workspace.id,
        name: "general",
        topic: "Company-wide announcements",
        created_by: admin.id,
    })
    .await?;

    create!(Invite {
        workspace_id: workspace.id,
        token: "demo-invite",
        email: "teammate@clask.test",
        expires_at: laravel::now().plus(30.days()),
        created_by: admin.id,
    })
    .await?;

    Ok(())
}
