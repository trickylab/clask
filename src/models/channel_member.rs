use laravel::model::model;
use laravel::time::Timestamp;

#[model]
pub struct ChannelMember {
    pub id: u64,
    pub channel_id: u64,
    pub user_id: u64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
