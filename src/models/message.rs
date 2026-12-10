use laravel::model::model;
use laravel::time::Timestamp;

#[model]
pub struct Message {
    pub id: u64,
    pub channel_id: u64,
    pub user_id: u64,
    pub body: String,
    pub edited_at: Option<Timestamp>,
    pub deleted_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
