use laravel::inertia::{self, Props, props};
use laravel::prelude::*;
use serde_json::json;

use crate::models::{Channel, User, Workspace, WorkspaceMember};

pub struct HandleInertiaRequests;

impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        let user: Option<User> = request.user().await?;
        let (channels, workspace) = match &user {
            Some(user) => (Channel::visible_to(user).await?, Workspace::for_member(user).await?),
            None => (Vec::new(), None),
        };
        let members = match &workspace {
            Some(workspace) => workspace.members().await?,
            None => Vec::new(),
        };
        let is_admin = match (&workspace, &user) {
            (Some(workspace), Some(user)) => WorkspaceMember::is_admin(workspace.id, user.id).await?,
            _ => false,
        };

        Ok(props! {
            name => laravel::config().app.name.clone(),
            status => request.session().ok().and_then(|session| session.get::<String>("status")),
            user => user.map(|user| json!({ "id": user.id, "name": user.name })),
            workspace => workspace.map(|workspace| workspace.name),
            isAdmin => is_admin,
            members => members
                .iter()
                .map(|member| json!({ "id": member.user_id, "name": member.user.name, "role": member.role }))
                .collect::<Vec<_>>(),
            channels => channels
                .iter()
                .map(|channel| json!({ "id": channel.id, "name": channel.name, "isPrivate": channel.is_private }))
                .collect::<Vec<_>>(),
        })
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }
}
