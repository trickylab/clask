use laravel::model::model;
use laravel::time::Timestamp;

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
