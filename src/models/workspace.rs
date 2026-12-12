use laravel::model::model;
use laravel::time::Timestamp;

use crate::models::{User, WorkspaceMember};

#[model]
pub struct Workspace {
    pub id: u64,
    pub name: String,
    pub slug: String,
    pub created_by: u64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

impl Workspace {
    pub async fn for_member(user: &User) -> laravel::Result<Option<Workspace>> {
        let joined = WorkspaceMember::query()
            .filter(WorkspaceMember::user_id.eq(user.id))
            .select_column(WorkspaceMember::workspace_id);

        Workspace::query()
            .filter(Workspace::id.is_in(joined))
            .order_by(Workspace::id)
            .first()
            .await
    }
}

impl Workspace {
    pub async fn members(&self) -> laravel::Result<Vec<WorkspaceMember>> {
        WorkspaceMember::query()
            .with(WorkspaceMember::user)
            .filter(WorkspaceMember::workspace_id.eq(self.id))
            .order_by(WorkspaceMember::id)
            .get()
            .await
    }

    pub async fn has_member(&self, user_id: u64) -> laravel::Result<bool> {
        WorkspaceMember::query()
            .filter(WorkspaceMember::workspace_id.eq(self.id) & WorkspaceMember::user_id.eq(user_id))
            .exists()
            .await
    }
}
