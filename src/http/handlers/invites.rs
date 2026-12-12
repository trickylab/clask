use laravel::http::Created;
use laravel::model::create;
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::models::{Invite, User, Workspace, WorkspaceMember};

#[laravel::input]
#[validate(authenticated)]
pub struct NewInvite {
    #[transform(lowercase)]
    #[validate(required, email, max_length(255))]
    email: String,
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<NewInvite>,
) -> laravel::Result<Created<Value>> {
    let workspace = Workspace::for_member(&user).await?.or_abort(403)?;
    laravel::abort_unless(WorkspaceMember::is_admin(workspace.id, user.id).await?, 403)?;

    let invite = create!(Invite {
        workspace_id: workspace.id,
        token: laravel::str::random(40),
        email: input.email,
        expires_at: laravel::now().plus(7.days()),
        created_by: user.id,
    })
    .await?;

    Ok(Created(
        json!({ "url": laravel::url::to(&format!("/register?token={}", invite.token)) }),
    ))
}
