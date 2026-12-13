use laravel::inertia::{self, Props, props};
use laravel::prelude::*;
use serde_json::json;

use crate::models::{Channel, Reaction, Unread, User, Workspace, WorkspaceMember};

pub struct HandleInertiaRequests;

impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        let user: Option<User> = request.user().await?;
        let (channels, workspace, dms, joined) = match &user {
            Some(user) => (
                Channel::visible_to(user).await?,
                Workspace::for_member(user).await?,
                Channel::dms_for(user).await?,
                Channel::joined_ids(user).await?,
            ),
            None => (Vec::new(), None, Vec::new(), Vec::new()),
        };
        let members = match &workspace {
            Some(workspace) => workspace.members().await?,
            None => Vec::new(),
        };
        let unread_for = user.clone();
        let is_admin = match (&workspace, &user) {
            (Some(workspace), Some(user)) => WorkspaceMember::is_admin(workspace.id, user.id).await?,
            _ => false,
        };

        Ok(props! {
            name => laravel::config().app.name.clone(),
            status => request.session().ok().and_then(|session| session.get::<String>("status")),
            user => user.map(|user| json!({ "id": user.id, "name": user.name })),
            workspace => workspace.as_ref().map(|workspace| workspace.name.clone()),
            isAdmin => is_admin,
            workspaceId => workspace.as_ref().map(|workspace| workspace.id),
            dms => dms,
            emoji => Reaction::ALLOWED,
            // Lazy: the channel being opened marks itself read in its handler, which runs after `share`.
            unread => inertia::lazy(async move || match &unread_for {
                Some(user) => Unread::for_user(user).await.unwrap_or_default(),
                None => Default::default(),
            }),
            members => members
                .iter()
                .map(|member| json!({ "id": member.user_id, "name": member.user.name, "role": member.role }))
                .collect::<Vec<_>>(),
            channels => channels
                .iter()
                .map(|channel| json!({
                    "id": channel.id,
                    "name": channel.name,
                    "isPrivate": channel.is_private,
                    "isMember": joined.contains(&channel.id),
                }))
                .collect::<Vec<_>>(),
        })
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }
}
