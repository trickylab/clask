use laravel::auth::Auth;
use laravel::db;
use laravel::hash::Password;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::invalid;

use crate::http::handlers::home;
use crate::models::{User, WorkspaceMember, validate_invite};

#[laravel::input]
#[validate(anyone)]
pub struct Register {
    #[validate(required)]
    token: String,
    #[validate(required, max_length(255))]
    name: String,
    #[transform(lowercase)]
    #[validate(required, email)]
    email: String,
    #[validate(required, password)]
    password: Password,
}

#[laravel::query]
pub struct RegisterLink {
    token: Option<String>,
}

pub async fn create(Query(link): Query<RegisterLink>) -> Page {
    inertia::render("auth/Register", props! { token => link.token })
}

pub async fn store(auth: Auth<User>, Valid(form): Valid<Register>) -> laravel::Result<Redirect> {
    let mut invite = validate_invite(&form.token).await?;

    if invite.email.to_lowercase() != form.email {
        invalid!(email => "This invitation was sent to a different email address.");
    }
    // After the token check, so a stranger cannot probe which emails have accounts.
    if User::first_where(User::email.eq(form.email.as_str())).await?.is_some() {
        invalid!(email => "The email has already been taken.");
    }

    let user = db::transaction(async |_tx| {
        update!(invite {
            used_at: laravel::now()
        })
        .await?;

        let user = create!(User {
            name: &form.name,
            email: &form.email,
            password: &form.password,
        })
        .await?;

        create!(WorkspaceMember {
            workspace_id: invite.workspace_id,
            user_id: user.id,
            role: &invite.role,
        })
        .await?;

        Ok(user)
    })
    .await?;

    auth.login(&user).await?;

    Ok(Redirect::intended(home::show, ()))
}
