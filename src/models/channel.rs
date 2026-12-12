use laravel::auth::{Access, policy};
use laravel::model::model;
use laravel::time::Timestamp;

use crate::models::{ChannelMember, User, WorkspaceMember};

#[model]
pub struct Channel {
    pub id: u64,
    pub workspace_id: u64,
    pub name: String,
    pub topic: Option<String>,
    #[default]
    pub is_private: bool,
    pub created_by: u64,
    pub archived_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

impl Channel {
    pub async fn visible_to(user: &User) -> laravel::Result<Vec<Channel>> {
        let workspaces = WorkspaceMember::query()
            .filter(WorkspaceMember::user_id.eq(user.id))
            .select_column(WorkspaceMember::workspace_id);
        let joined = ChannelMember::query()
            .filter(ChannelMember::user_id.eq(user.id))
            .select_column(ChannelMember::channel_id);

        Channel::query()
            .filter(Channel::workspace_id.is_in(workspaces))
            .filter(Channel::archived_at.is_null())
            .filter(Channel::is_private.eq(false) | Channel::id.is_in(joined))
            .order_by(Channel::name)
            .get()
            .await
    }

    pub async fn browsable_by(user: &User) -> laravel::Result<Vec<Channel>> {
        let workspaces = WorkspaceMember::query()
            .filter(WorkspaceMember::user_id.eq(user.id))
            .select_column(WorkspaceMember::workspace_id);

        Channel::query()
            .filter(Channel::workspace_id.is_in(workspaces))
            .filter(Channel::archived_at.is_null() & Channel::is_private.eq(false))
            .order_by(Channel::name)
            .get()
            .await
    }

    pub async fn members(&self) -> laravel::Result<Vec<serde_json::Value>> {
        let rows = ChannelMember::query()
            .with(ChannelMember::user)
            .filter(ChannelMember::channel_id.eq(self.id))
            .order_by(ChannelMember::id)
            .get()
            .await?;

        Ok(rows
            .iter()
            .map(|row| serde_json::json!({ "id": row.user_id, "name": row.user.name }))
            .collect())
    }

    pub async fn member_count(&self) -> laravel::Result<u64> {
        ChannelMember::query()
            .filter(ChannelMember::channel_id.eq(self.id))
            .count()
            .await
    }

    pub async fn has_member(&self, user: &User) -> laravel::Result<bool> {
        ChannelMember::query()
            .filter(ChannelMember::channel_id.eq(self.id) & ChannelMember::user_id.eq(user.id))
            .exists()
            .await
    }
}

pub struct ChannelPolicy;

#[policy]
impl ChannelPolicy {
    pub async fn view(user: &User, channel: &Channel) -> laravel::Result<Access> {
        if !Self::in_workspace(user, channel).await? {
            return Ok(Access::deny("You do not have access to this channel."));
        }

        if channel.is_private && !channel.has_member(user).await? {
            return Ok(Access::deny("You do not have access to this channel."));
        }

        Ok(Access::allow())
    }

    pub async fn edit(user: &User, channel: &Channel) -> laravel::Result<Access> {
        if channel.has_member(user).await? || WorkspaceMember::is_admin(channel.workspace_id, user.id).await? {
            return Ok(Access::allow());
        }

        Ok(Access::deny("Join this channel to change it."))
    }

    pub async fn invite(user: &User, channel: &Channel) -> laravel::Result<Access> {
        if channel.has_member(user).await? {
            return Ok(Access::allow());
        }

        Ok(Access::deny("Join this channel to add people to it."))
    }

    pub async fn join(user: &User, channel: &Channel) -> laravel::Result<Access> {
        if channel.is_private {
            return Ok(Access::deny("You can only join public channels."));
        }

        Self::view(user, channel).await
    }
}

impl ChannelPolicy {
    async fn in_workspace(user: &User, channel: &Channel) -> laravel::Result<bool> {
        WorkspaceMember::query()
            .filter(WorkspaceMember::workspace_id.eq(channel.workspace_id) & WorkspaceMember::user_id.eq(user.id))
            .exists()
            .await
    }
}
