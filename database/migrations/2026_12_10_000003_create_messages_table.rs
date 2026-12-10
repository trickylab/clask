use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("messages", |table| {
            table.id();
            table.foreign_id("channel_id").constrained().cascade_on_delete();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.text("body");
            table.timestamp("edited_at").nullable();
            table.timestamp("deleted_at").nullable();
            table.timestamps();

            table.index(["channel_id", "id"]);
        })
        .await
}
