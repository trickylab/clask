use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::models::User;

pub async fn index(Authenticated(_user): Authenticated<User>) -> Page {
    inertia::render("members/Index", props! {})
}
