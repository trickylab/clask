use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("channels", |table| {
            table.id();
            table.foreign_id("workspace_id").constrained().cascade_on_delete();
            table.string("name").length(80);
            table.string("topic").nullable();
            table.boolean("is_private").default(false);
            table.foreign_id("created_by").references("users").cascade_on_delete();
            table.timestamp("archived_at").nullable();
            table.timestamps();

            table.unique(["workspace_id", "name"]);
        })
        .await?;

    tx.schema()
        .create("channel_members", |table| {
            table.id();
            table.foreign_id("channel_id").constrained().cascade_on_delete();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.timestamps();

            table.unique(["channel_id", "user_id"]);
        })
        .await
}
