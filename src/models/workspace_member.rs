use laravel::model::{BelongsTo, model};
use laravel::time::Timestamp;

use crate::models::User;

#[model]
pub struct WorkspaceMember {
    pub id: u64,
    pub workspace_id: u64,
    pub user_id: u64,
    #[default]
    pub role: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub user: BelongsTo<User>,
}

impl WorkspaceMember {
    pub async fn is_admin(workspace_id: u64, user_id: u64) -> laravel::Result<bool> {
        WorkspaceMember::query()
            .filter(
                WorkspaceMember::workspace_id.eq(workspace_id)
                    & WorkspaceMember::user_id.eq(user_id)
                    & WorkspaceMember::role.eq("admin"),
            )
            .exists()
            .await
    }
}
