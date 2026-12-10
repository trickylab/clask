use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("invites", |table| {
            table.id();
            table.foreign_id("workspace_id").constrained().cascade_on_delete();
            table.string("token").unique();
            table.string("email");
            table.string("role").default("member");
            table.timestamp("expires_at");
            table.timestamp("used_at").nullable();
            table.foreign_id("created_by").references("users").cascade_on_delete();
            table.timestamps();
        })
        .await
}
