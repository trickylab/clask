use laravel::model::model;
use laravel::prelude::*;
use laravel::time::Timestamp;
use laravel::validation::invalid;

#[model]
pub struct Invite {
    pub id: u64,
    pub workspace_id: u64,
    pub token: String,
    pub email: String,
    #[default]
    pub role: String,
    pub expires_at: Timestamp,
    pub used_at: Option<Timestamp>,
    pub created_by: u64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

pub async fn validate_invite(token: &str) -> laravel::Result<Invite> {
    let invite = Invite::first_where(Invite::token.eq(token)).await?;

    match invite {
        Some(invite) if invite.used_at.is_none() && !invite.expires_at.is_past() => Ok(invite),
        _ => invalid!(token => "This invitation is invalid or has expired."),
    }
}
