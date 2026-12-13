use laravel::model::update;
use laravel::prelude::*;

use crate::models::User;

#[laravel::input]
#[validate(authenticated)]
pub struct Profile {
    #[validate(required, max_length(255))]
    name: String,
}

pub async fn update(
    Authenticated(mut user): Authenticated<User>,
    Valid(input): Valid<Profile>,
) -> laravel::Result<Redirect> {
    update!(user { name: input.name }).await?;

    Ok(Redirect::back().with("status", "Profile updated."))
}
